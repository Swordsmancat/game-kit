/**
 * Mini-Balatro rules: run setup, legal actions and the pure state transition.
 * ZERO DOM / ZERO Node I/O.
 */
import { Rng, mixSeed } from '@game-kit/core';
import type { CalibrationVariant } from '../../variants';
import {
  BASE_REROLL_COST,
  DECK_SIZE,
  DISCARDS_PER_BLIND,
  HANDS_PER_BLIND,
  HAND_SIZE,
  JOKERS,
  JOKER_IDS_BY_RARITY,
  JOKER_SLOTS,
  LUCK_ROLL_SHARES,
  LUCK_SKILL_SHARE,
  MAX_PLAY,
  RARITY_ROLL,
  SHOP_SIZE,
  START_MONEY,
  TOTAL_BLINDS,
  blindReward,
  blindTarget,
  interest,
  isBossBlind,
} from './content';
import { classifyHand, discardPlan, handFlags } from './hands';
import { bestPlayScore, rankPlays, scorePlay, type ScoringContext } from './scoring';
import {
  DISCARD_PLANS,
  type BalatroAction,
  type BalatroEvent,
  type BalatroState,
  type CardId,
  type JokerId,
} from './types';

export interface BalatroStep {
  readonly state: BalatroState;
  readonly events: readonly BalatroEvent[];
}

/** One RNG stream per draw: the state only carries the seed and a counter. */
function nextRng(state: BalatroState): { readonly rng: Rng; readonly rngCounter: number } {
  return { rng: new Rng(mixSeed(state.seed, state.rngCounter)), rngCounter: state.rngCounter + 1 };
}

export function scoringContext(state: BalatroState): ScoringContext {
  return {
    variant: state.variant,
    jokers: state.jokers,
    discardsLeft: state.discardsLeft,
    debuffedSuit: state.debuffedSuit,
    hand: state.hand,
  };
}

function startBlind(state: BalatroState, blindIndex: number): BalatroStep {
  const { rng, rngCounter } = nextRng(state);
  const deck = Array.from({ length: DECK_SIZE }, (_, card) => card);
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = rng.int(i + 1);
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  const debuffedSuit = isBossBlind(blindIndex) ? rng.int(4) : -1;
  const target = blindTarget(state.variant, blindIndex);
  return {
    state: {
      ...state,
      rngCounter,
      phase: 'blind',
      blindIndex,
      target,
      debuffedSuit,
      roundScore: 0,
      handsLeft: HANDS_PER_BLIND,
      discardsLeft: DISCARDS_PER_BLIND,
      hand: deck.slice(0, HAND_SIZE),
      drawPile: deck.slice(HAND_SIZE),
      shop: [],
      rerollCost: BASE_REROLL_COST,
    },
    events: [{ type: 'blind-started', blindIndex, target, debuffedSuit }],
  };
}

/**
 * Redraws what the player cannot see: the order of the face-down draw pile (its contents stay, the
 * player can count them) and the run seed behind every future draw (next blinds' decks, boss
 * debuffs, shop offers and rerolls, luck rolls). Everything shown — hand, debuffed suit, shop,
 * money, jokers, score — is kept, so the legal actions are unchanged.
 */
export function resampleHidden(state: BalatroState, seed: number): BalatroState {
  const rng = new Rng(mixSeed(seed, 0x68696464));
  // Identical remaining cards and sampling seed must give the same view for any real deck order.
  const drawPile = [...state.drawPile].sort((a, b) => a - b);
  for (let i = drawPile.length - 1; i > 0; i -= 1) {
    const j = rng.int(i + 1);
    [drawPile[i], drawPile[j]] = [drawPile[j]!, drawPile[i]!];
  }
  return { ...state, seed: rng.nextU32(), drawPile };
}

export function createInitialState(seed: number, variant: CalibrationVariant): BalatroState {
  const blank: BalatroState = {
    variant,
    seed: seed >>> 0,
    rngCounter: 0,
    phase: 'blind',
    blindIndex: 0,
    target: 0,
    debuffedSuit: -1,
    roundScore: 0,
    handsLeft: 0,
    discardsLeft: 0,
    hand: [],
    drawPile: [],
    money: START_MONEY,
    jokers: [],
    shop: [],
    rerollCost: BASE_REROLL_COST,
    blindsCleared: 0,
    totalChips: 0,
    handsPlayed: 0,
    lastPlay: null,
    lastGain: 0,
    lastDrought: false,
  };
  return startBlind(blank, 0).state;
}

function rollShop(rng: Rng, owned: readonly JokerId[]): JokerId[] {
  const offers: JokerId[] = [];
  for (let i = 0; i < SHOP_SIZE; i += 1) {
    const roll = rng.int(100);
    const rarity = RARITY_ROLL.find((entry) => roll < entry.upTo)!.rarity;
    const fresh = (id: JokerId): boolean => !owned.includes(id) && !offers.includes(id);
    let pool = JOKER_IDS_BY_RARITY[rarity].filter(fresh);
    if (pool.length === 0) pool = Object.values(JOKER_IDS_BY_RARITY).flat().filter(fresh);
    if (pool.length === 0) break;
    offers.push(rng.pick(pool));
  }
  return offers;
}

function nothingAffordable(offers: readonly JokerId[], money: number): boolean {
  return offers.every((id) => JOKERS[id].price > money);
}

export function listActions(state: BalatroState): BalatroAction[] {
  if (state.phase === 'blind') {
    const actions: BalatroAction[] = rankPlays(scoringContext(state)).map((play) => ({
      kind: 'play',
      decision: play.handType,
      cards: play.cards,
    }));
    if (state.discardsLeft > 0) {
      for (const plan of DISCARD_PLANS) {
        const cards = discardPlan(state.hand, plan);
        if (cards.length > 0) actions.push({ kind: 'discard', decision: plan, cards });
      }
    }
    return actions;
  }
  if (state.phase === 'shop') {
    const actions: BalatroAction[] = [];
    if (state.jokers.length < JOKER_SLOTS) {
      for (const id of state.shop) if (JOKERS[id].price <= state.money) actions.push({ kind: 'buy', itemId: id });
    }
    if (state.money >= state.rerollCost) actions.push({ kind: 'reroll' });
    actions.push({ kind: 'leave' });
    return actions;
  }
  return [];
}

function drawUp(hand: readonly CardId[], drawPile: readonly CardId[]): { hand: CardId[]; drawPile: CardId[] } {
  const take = Math.max(0, Math.min(HAND_SIZE - hand.length, drawPile.length));
  return { hand: [...hand, ...drawPile.slice(0, take)], drawPile: drawPile.slice(take) };
}

function assertCardsInHand(state: BalatroState, cards: readonly CardId[]): void {
  if (cards.length < 1 || cards.length > MAX_PLAY || new Set(cards).size !== cards.length) {
    throw new RangeError(`Must select 1-${MAX_PLAY} distinct cards`);
  }
  for (const card of cards) if (!state.hand.includes(card)) throw new RangeError(`Card ${card} is not in hand`);
}

function clearBlind(state: BalatroState, events: BalatroEvent[]): BalatroStep {
  const golden = state.jokers.reduce((sum, slot) => sum + (JOKERS[slot.id].payout ?? 0), 0);
  const payout = blindReward(state.blindIndex) + state.handsLeft + interest(state.money) + golden;
  const money = state.money + payout;
  events.push({ type: 'blind-cleared', blindIndex: state.blindIndex, payout });
  const blindsCleared = state.blindsCleared + 1;
  if (blindsCleared >= TOTAL_BLINDS) {
    events.push({ type: 'run-won' });
    return { state: { ...state, money, blindsCleared, phase: 'won' }, events };
  }
  const { rng, rngCounter } = nextRng(state);
  const shop = rollShop(rng, state.jokers.map((slot) => slot.id));
  return {
    state: {
      ...state,
      rngCounter,
      money,
      blindsCleared,
      phase: 'shop',
      shop,
      rerollCost: BASE_REROLL_COST,
      hand: [],
      drawPile: [],
      lastDrought: nothingAffordable(shop, money),
    },
    events,
  };
}

function play(state: BalatroState, action: Extract<BalatroAction, { kind: 'play' }>): BalatroStep {
  assertCardsInHand(state, action.cards);
  if (state.handsLeft <= 0) throw new RangeError('No hands left');
  if (classifyHand(action.cards) !== action.decision) throw new RangeError(`Cards do not form ${action.decision}`);
  const scored = scorePlay(scoringContext(state), action.cards);
  let gained = scored.score;
  let rngCounter = state.rngCounter;
  if (state.variant === 'luck') {
    const draw = nextRng(state);
    rngCounter = draw.rngCounter;
    gained = Math.floor(gained * LUCK_SKILL_SHARE + state.target * draw.rng.pick(LUCK_ROLL_SHARES));
  }
  const flags = handFlags(scored.handType);
  const jokers = state.jokers.map((slot) => {
    const onPlay = JOKERS[slot.id].onPlay;
    return onPlay ? { id: slot.id, counter: onPlay(slot.counter, flags) } : slot;
  });
  const refill = drawUp(
    state.hand.filter((card) => !action.cards.includes(card)),
    state.drawPile,
  );
  const next: BalatroState = {
    ...state,
    rngCounter,
    jokers,
    ...refill,
    handsLeft: state.handsLeft - 1,
    roundScore: state.roundScore + gained,
    totalChips: state.totalChips + gained,
    handsPlayed: state.handsPlayed + 1,
    lastPlay: { handType: scored.handType, chips: scored.chips, mult: scored.mult, gained, synergy: scored.synergy },
    lastGain: gained,
    lastDrought: false,
  };
  const events: BalatroEvent[] = [
    { type: 'played', handType: scored.handType, chips: scored.chips, mult: scored.mult, gained },
  ];
  if (next.roundScore >= next.target) return clearBlind(next, events);
  if (next.handsLeft === 0 || next.hand.length === 0) {
    events.push({ type: 'run-lost', blindIndex: next.blindIndex });
    return { state: { ...next, phase: 'lost' }, events };
  }
  return { state: next, events };
}

function discard(state: BalatroState, action: Extract<BalatroAction, { kind: 'discard' }>): BalatroStep {
  assertCardsInHand(state, action.cards);
  if (state.discardsLeft <= 0) throw new RangeError('No discards left');
  const planned = discardPlan(state.hand, action.decision);
  if (planned.length !== action.cards.length || planned.some((card) => !action.cards.includes(card))) {
    throw new RangeError(`Cards do not match discard plan ${action.decision}`);
  }
  const before = bestPlayScore(scoringContext(state));
  const jokers = state.jokers.map((slot) => {
    const onDiscard = JOKERS[slot.id].onDiscard;
    return onDiscard ? { id: slot.id, counter: onDiscard(slot.counter) } : slot;
  });
  const next: BalatroState = {
    ...state,
    jokers,
    ...drawUp(
      state.hand.filter((card) => !action.cards.includes(card)),
      state.drawPile,
    ),
    discardsLeft: state.discardsLeft - 1,
    lastPlay: null,
    lastGain: 0,
  };
  return {
    state: { ...next, lastDrought: bestPlayScore(scoringContext(next)) <= before },
    events: [{ type: 'discarded', count: action.cards.length }],
  };
}

function shopAction(state: BalatroState, action: Exclude<BalatroAction, { kind: 'play' | 'discard' }>): BalatroStep {
  const quiet = { lastPlay: null, lastGain: 0 } as const;
  if (action.kind === 'leave') {
    return startBlind({ ...state, ...quiet, lastDrought: false }, state.blindIndex + 1);
  }
  if (action.kind === 'reroll') {
    if (state.money < state.rerollCost) throw new RangeError('Cannot afford reroll');
    const { rng, rngCounter } = nextRng(state);
    const money = state.money - state.rerollCost;
    const shop = rollShop(rng, state.jokers.map((slot) => slot.id));
    return {
      state: { ...state, ...quiet, rngCounter, money, shop, rerollCost: state.rerollCost + 1, lastDrought: nothingAffordable(shop, money) },
      events: [{ type: 'rerolled', cost: state.rerollCost }],
    };
  }
  if (!state.shop.includes(action.itemId)) throw new RangeError(`${action.itemId} is not offered`);
  const price = JOKERS[action.itemId].price;
  if (price > state.money) throw new RangeError(`Cannot afford ${action.itemId}`);
  if (state.jokers.length >= JOKER_SLOTS) throw new RangeError('Joker slots are full');
  return {
    state: {
      ...state,
      ...quiet,
      money: state.money - price,
      jokers: [...state.jokers, { id: action.itemId, counter: 0 }],
      shop: state.shop.filter((id) => id !== action.itemId),
      lastDrought: false,
    },
    events: [{ type: 'bought', jokerId: action.itemId, price }],
  };
}

export function applyAction(state: BalatroState, action: BalatroAction): BalatroStep {
  if (action.kind === 'play' || action.kind === 'discard') {
    if (state.phase !== 'blind') throw new RangeError(`Cannot ${action.kind} outside a blind`);
    return action.kind === 'play' ? play(state, action) : discard(state, action);
  }
  if (state.phase !== 'shop') throw new RangeError(`Cannot ${action.kind} outside the shop`);
  return shopAction(state, action);
}
