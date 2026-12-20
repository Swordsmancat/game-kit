/**
 * Mini-Balatro policies. The heuristic scores every legal action with the pure scoring rules:
 * plays by their exact score, discards by Monte-Carlo redraws from the (shuffled, unseen) draw
 * pile, jokers by their score lift over sampled hands. It never reads the variant.
 * ZERO DOM / ZERO Node I/O.
 */
import type { Rng } from '@game-kit/core';
import type { PolicyDefinition } from '@game-kit/plugin-dev-console/pure';
import { DECK_SIZE, HAND_SIZE, JOKERS, TOTAL_BLINDS } from './content';
import { discardPlan } from './hands';
import { listActions, scoringContext } from './rules';
import { bestPlayScore, rankPlays, type ScoringContext } from './scoring';
import { DISCARD_PLANS, type BalatroAction, type BalatroState, type CardId } from './types';

export interface ScoredAction {
  readonly action: BalatroAction;
  readonly score: number;
}

const DISCARD_SAMPLES = 8;
const SHOP_SAMPLE_HANDS = 20;
/** A discard spends a limited resource: its redraw must beat the play by this factor. */
const DISCARD_KEEP = 0.85;
const CLEAR_VALUE = 1000;

function sampleCards(pool: readonly CardId[], count: number, rng: Rng): CardId[] {
  const copy = [...pool];
  const take = Math.min(count, copy.length);
  for (let i = 0; i < take; i += 1) {
    const j = i + rng.int(copy.length - i);
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy.slice(0, take);
}

function scoreBlindActions(state: BalatroState, rng: Rng): ScoredAction[] {
  const ctx = scoringContext(state);
  const need = state.target - state.roundScore;
  const lastHand = state.handsLeft === 1;
  const scored: ScoredAction[] = rankPlays(ctx).map((play) => {
    const action: BalatroAction = { kind: 'play', decision: play.handType, cards: play.cards };
    const relative = (100 * play.score) / state.target;
    if (play.score >= need) return { action, score: CLEAR_VALUE + relative / 100 };
    return { action, score: lastHand ? relative - CLEAR_VALUE : relative };
  });
  if (state.discardsLeft === 0) return scored;
  for (const plan of DISCARD_PLANS) {
    const cards = discardPlan(state.hand, plan);
    if (cards.length === 0) continue;
    const kept = state.hand.filter((card) => !cards.includes(card));
    const after: ScoringContext = { ...ctx, discardsLeft: state.discardsLeft - 1, hand: kept };
    let total = 0;
    let reached = 0;
    for (let i = 0; i < DISCARD_SAMPLES; i += 1) {
      const best = bestPlayScore({ ...after, hand: [...kept, ...sampleCards(state.drawPile, cards.length, rng)] });
      total += best;
      if (best >= need) reached += 1;
    }
    const relative = (100 * total) / DISCARD_SAMPLES / state.target;
    const score = lastHand
      ? (2 * CLEAR_VALUE * reached) / DISCARD_SAMPLES - CLEAR_VALUE + relative / 100
      : relative * DISCARD_KEEP;
    scored.push({ action: { kind: 'discard', decision: plan, cards }, score });
  }
  return scored;
}

function meanBestScore(ctx: ScoringContext, hands: readonly (readonly CardId[])[]): number {
  let total = 0;
  for (const hand of hands) total += bestPlayScore({ ...ctx, hand });
  return total / hands.length;
}

function scoreShopActions(state: BalatroState, rng: Rng): ScoredAction[] {
  const deck = Array.from({ length: DECK_SIZE }, (_, card) => card);
  const hands = Array.from({ length: SHOP_SAMPLE_HANDS }, () => sampleCards(deck, HAND_SIZE, rng));
  const ctx: ScoringContext = { ...scoringContext(state), discardsLeft: 2, debuffedSuit: -1 };
  const baseline = Math.max(1, meanBestScore(ctx, hands));
  const blindsLeft = TOTAL_BLINDS - state.blindsCleared;
  const scored: ScoredAction[] = [];
  let bestBuy = -Infinity;
  for (const action of listActions(state)) {
    if (action.kind !== 'buy') continue;
    const def = JOKERS[action.itemId];
    const lifted = meanBestScore({ ...ctx, jokers: [...state.jokers, { id: def.id, counter: 0 }] }, hands);
    const lift = (100 * (lifted - baseline)) / baseline;
    const score = lift + 1.5 * (def.payout ?? 0) * blindsLeft - 2 * def.price;
    bestBuy = Math.max(bestBuy, score);
    scored.push({ action, score });
  }
  if (state.money >= state.rerollCost) {
    const canStillBuy = state.money - state.rerollCost >= 6;
    scored.push({ action: { kind: 'reroll' }, score: bestBuy < 5 && canStillBuy ? 10 : -20 });
  }
  scored.push({ action: { kind: 'leave' }, score: 0 });
  return scored;
}

/** Heuristic action values (shared by `heuristic-bot` argmax and `softmax-human` sampling). */
export function scoreBalatroActions(state: BalatroState, rng: Rng): ScoredAction[] {
  if (state.phase === 'blind') return scoreBlindActions(state, rng);
  if (state.phase === 'shop') return scoreShopActions(state, rng);
  return [];
}

export const heuristicPolicy: PolicyDefinition<BalatroState, BalatroAction> = {
  id: 'heuristic-bot',
  description: 'Greedy evaluator: exact play scores, Monte-Carlo discard redraws, joker lift over sampled hands.',
  decideAction(state, _step, rng) {
    let best: ScoredAction | null = null;
    for (const entry of scoreBalatroActions(state, rng)) if (!best || entry.score > best.score) best = entry;
    return best?.action ?? null;
  },
};

export const naivePolicy: PolicyDefinition<BalatroState, BalatroAction> = {
  id: 'naive-bot',
  description: 'Never evaluates: plays the first listed hand (high card) and skips every shop.',
  decideAction(state) {
    if (state.phase === 'shop') return { kind: 'leave' };
    return listActions(state)[0] ?? null;
  },
};

export const randomPolicy: PolicyDefinition<BalatroState, BalatroAction> = {
  id: 'random-bot',
  description: 'Uniform over legal actions.',
  decideAction(state, _step, rng) {
    const legal = listActions(state);
    return legal.length > 0 ? rng.pick(legal) : null;
  },
};
