/**
 * Spire calibration mini: run flow (act of fights, rewards, win / loss), legal actions, scoring
 * and state validation. Combat arithmetic lives in `combat.ts`.
 * ZERO DOM / ZERO Node I/O.
 */
import { mixSeed, Rng } from '@game-kit/core';
import type { CalibrationVariant } from '../../variants';
import { endTurn, openingCombat, playCard } from './combat';
import {
  ACT, cardEffect, enemyDef, HEAL_AFTER_FIGHT, intentAt, MAX_STEPS, OFFER_SIZE,
  PLAYER_MAX_HP, REWARD_POOL, STARTER_DECK,
} from './content';
import { shuffle, withRng } from './deck';
import { isBlessedRun } from './fate';
import { CARD_IDS } from './types';
import type { CardId, EnemyState, Intent, SpireAction, SpireEvent, SpireState, StepReport } from './types';

const QUIET: StepReport = { damage: 0, block: 0, hpLost: 0, synergy: false, drought: false };

/** Score: 100 per fight won, up to 60 for progress on the current enemy, plus HP left on a win. */
export function computeScore(state: SpireState): number {
  const inFight = state.phase === 'combat' || state.phase === 'lost';
  const progress = inFight ? Math.floor(60 * (1 - state.enemy.hp / state.enemy.maxHp)) : 0;
  return 100 * state.fightsWon + progress + (state.phase === 'won' ? state.hp : 0);
}

/** Starts fight `state.fight` with `deck`: rolls the enemy and deals the opening hand. */
function startFight(state: SpireState): SpireState {
  const def = enemyDef(state.variant, ACT[state.fight]!, state.seed);
  const [offset, rng] = withRng(state.rng, (r) => r.int(def.cycle.length));
  const enemy: EnemyState = {
    id: def.id, hp: def.maxHp, maxHp: def.maxHp, block: 0, strength: 0, weak: 0, vulnerable: 0, enrage: 0,
    moveCount: 0, cycleOffset: offset, intent: intentAt(def, 0, offset),
  };
  const opened = openingCombat({ ...state, rng }, state.deck);
  return {
    ...state,
    phase: 'combat',
    rng: opened.rng,
    combat: opened.combat,
    enemy,
    offer: [],
    turn: 1,
    last: { ...state.last, drought: opened.drought },
  };
}

export function createInitialState(seed: number, variant: CalibrationVariant): SpireState {
  const base: SpireState = {
    variant,
    seed,
    rng: mixSeed(seed, 0x5f1e),
    phase: 'combat',
    fight: 0,
    fightsWon: 0,
    turn: 1,
    steps: 0,
    hp: PLAYER_MAX_HP,
    maxHp: PLAYER_MAX_HP,
    deck: STARTER_DECK,
    picked: [],
    offer: [],
    combat: {
      draw: [], hand: [], discard: [], exhausted: [],
      energy: 0, block: 0, strength: 0, strengthPerTurn: 0, weak: 0, vulnerable: 0,
    },
    enemy: {
      id: ACT[0]!, hp: 1, maxHp: 1, block: 0, strength: 0, weak: 0, vulnerable: 0, enrage: 0,
      moveCount: 0, cycleOffset: 0, intent: intentAt(enemyDef(variant, ACT[0]!, seed), 0, 0),
    },
    score: 0,
    last: QUIET,
  };
  const started = startFight(base);
  return { ...started, score: computeScore(started) };
}

/** After a combat step: settles a dead player, a dead enemy (reward or run win) or nothing. */
function settle(state: SpireState, events: SpireEvent[]): SpireState {
  if (state.hp <= 0) {
    events.push({ type: 'run_lost', detail: `fell to ${state.enemy.id}` });
    return { ...state, hp: 0, phase: 'lost' };
  }
  if (state.enemy.hp > 0) return state;
  const fightsWon = state.fightsWon + 1;
  events.push({ type: 'fight_won', detail: state.enemy.id });
  if (state.fight === ACT.length - 1) {
    events.push({ type: 'run_won', detail: `hp ${state.hp}` });
    return { ...state, fightsWon, phase: 'won' };
  }
  const [offer, rng] = withRng(state.rng, (r) => shuffle(REWARD_POOL, r).slice(0, OFFER_SIZE));
  events.push({ type: 'reward', detail: offer.join(',') });
  return {
    ...state,
    fightsWon,
    rng,
    offer,
    phase: 'reward',
    hp: Math.min(state.maxHp, state.hp + HEAL_AFTER_FIGHT),
    combat: { ...state.combat, draw: [], hand: [], discard: [], exhausted: [], block: 0 },
  };
}

export function isPlayable(state: SpireState, id: CardId): boolean {
  return state.combat.hand.includes(id) && cardEffect(state.variant, id).cost <= state.combat.energy;
}

export function listLegalActions(state: SpireState): SpireAction[] {
  if (state.phase === 'reward') {
    return [...state.offer.map((itemId): SpireAction => ({ kind: 'pick', itemId })), { kind: 'skip' }];
  }
  if (state.phase !== 'combat') return [];
  const actions: SpireAction[] = [];
  for (const id of new Set(state.combat.hand)) {
    if (isPlayable(state, id)) actions.push({ kind: 'play', itemId: id });
  }
  actions.push({ kind: 'end_turn' });
  return actions;
}

export function isLegal(state: SpireState, action: SpireAction): boolean {
  switch (action.kind) {
    case 'play':
      return state.phase === 'combat' && isPlayable(state, action.itemId);
    case 'end_turn':
      return state.phase === 'combat';
    case 'pick':
      return state.phase === 'reward' && state.offer.includes(action.itemId);
    case 'skip':
      return state.phase === 'reward';
  }
}

export function applyAction(state: SpireState, action: SpireAction): { state: SpireState; events: SpireEvent[] } {
  if (!isLegal(state, action)) throw new RangeError(`Illegal spire action ${JSON.stringify(action)} in phase ${state.phase}`);
  const events: SpireEvent[] = [];
  let next: SpireState;
  if (action.kind === 'play' || action.kind === 'end_turn') {
    const step = action.kind === 'play' ? playCard(state, action.itemId) : endTurn(state);
    events.push(...step.events);
    next = settle(step.state, events);
  } else {
    const deck = action.kind === 'pick' ? [...state.deck, action.itemId] : state.deck;
    const picked = action.kind === 'pick' ? [...state.picked, action.itemId] : state.picked;
    next = startFight({ ...state, deck, picked, fight: state.fight + 1, last: QUIET });
  }
  next = { ...next, steps: state.steps + 1 };
  if (next.steps >= MAX_STEPS && (next.phase === 'combat' || next.phase === 'reward')) {
    events.push({ type: 'run_lost', detail: 'out of time' });
    next = { ...next, phase: 'lost' };
  }
  return { state: { ...next, score: computeScore(next) }, events };
}

export function isTerminal(state: SpireState): boolean {
  return state.phase === 'won' || state.phase === 'lost';
}

const RESAMPLE_SALT = 0x68696464;

function sameIntent(a: Intent, b: Intent): boolean {
  return a.damage === b.damage && a.hits === b.hits && a.block === b.block && a.strength === b.strength
    && a.weak === b.weak && a.vulnerable === b.vulnerable && a.enrage === b.enrage;
}

/** Cycle offsets under which every intent shown this fight (moves `0..moveCount`) reads the same. */
function consistentCycleOffsets(state: SpireState): number[] {
  const def = enemyDef(state.variant, state.enemy.id, state.seed);
  const { moveCount, cycleOffset } = state.enemy;
  const offsets: number[] = [];
  for (let offset = 0; offset < def.cycle.length; offset += 1) {
    let consistent = true;
    for (let k = def.opening.length; k <= moveCount && consistent; k += 1) {
      consistent = sameIntent(intentAt(def, k, offset), intentAt(def, k, cycleOffset));
    }
    if (consistent) offsets.push(offset);
  }
  return offsets;
}

/**
 * Redraws what the player cannot see: the order of the face-down draw pile (its contents stay,
 * they are deck minus hand, discard and exhausted), the enemy's place in its move cycle beyond
 * what the intents shown this fight pin down, the run rng (future shuffles, enemy cycle offsets,
 * reward offers) and the run seed behind the `luck` rubble / spring rolls. The `luck` fate coin is
 * kept: the current enemy's HP and intent already reveal it. Everything shown is unchanged.
 */
export function resampleHidden(state: SpireState, seed: number): SpireState {
  const rng = new Rng(mixSeed(seed, RESAMPLE_SALT));
  let runSeed = rng.nextU32();
  if (state.variant === 'luck') {
    const blessed = isBlessedRun(state.seed);
    while (isBlessedRun(runSeed) !== blessed) runSeed = rng.nextU32();
  }
  const draw = shuffle([...state.combat.draw].sort(), rng);
  const cycleOffset = rng.pick(consistentCycleOffsets(state));
  return {
    ...state,
    seed: runSeed,
    rng: rng.nextU32(),
    combat: { ...state.combat, draw },
    enemy: { ...state.enemy, cycleOffset },
  };
}

const CARD_SET: ReadonlySet<string> = new Set(CARD_IDS);

function cardsValid(cards: unknown): boolean {
  return Array.isArray(cards) && cards.every((c) => CARD_SET.has(c as string));
}

function nonNegativeInts(...values: unknown[]): boolean {
  return values.every((v) => Number.isInteger(v) && (v as number) >= 0);
}

/** Structural and invariant checks; returns the state when valid, `null` otherwise. */
export function validateState(value: unknown): SpireState | null {
  if (typeof value !== 'object' || value === null) return null;
  const s = value as SpireState;
  if (!['combat', 'reward', 'won', 'lost'].includes(s.phase)) return null;
  if (!cardsValid(s.deck) || !cardsValid(s.picked) || !cardsValid(s.offer)) return null;
  const c = s.combat;
  if (!c || !cardsValid(c.draw) || !cardsValid(c.hand) || !cardsValid(c.discard) || !cardsValid(c.exhausted)) return null;
  if (!nonNegativeInts(s.hp, s.maxHp, s.fight, s.fightsWon, s.steps, s.turn, s.score, s.rng)) return null;
  if (!nonNegativeInts(c.energy, c.block, c.strength, c.strengthPerTurn, c.weak, c.vulnerable)) return null;
  const e = s.enemy;
  if (!e || !nonNegativeInts(e.hp, e.maxHp, e.block, e.strength, e.weak, e.vulnerable, e.enrage, e.moveCount)) return null;
  if (s.hp > s.maxHp || e.hp > e.maxHp || s.fight >= ACT.length || s.steps > MAX_STEPS) return null;
  if (s.fightsWon !== s.fight + (s.phase === 'reward' || s.phase === 'won' ? 1 : 0)) return null;
  if (s.deck.length !== STARTER_DECK.length + s.picked.length) return null;
  if (s.phase === 'combat') {
    const inPlay = c.draw.length + c.hand.length + c.discard.length + c.exhausted.length;
    if (inPlay !== s.deck.length || e.hp <= 0 || s.hp <= 0) return null;
  }
  if (s.phase === 'reward' && s.offer.length !== OFFER_SIZE) return null;
  if (s.score !== computeScore(s)) return null;
  return s;
}
