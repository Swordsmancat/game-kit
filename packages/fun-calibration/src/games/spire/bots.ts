/**
 * Spire calibration mini: policies. Every bot plays every variant with the same code; the
 * heuristic only reads what a player sees (cards' printed effects, the telegraphed intent).
 * ZERO DOM / ZERO Node I/O.
 */
import type { PolicyDefinition } from '@game-kit/plugin-dev-console/pure';
import { createHumanizedPolicy } from '@game-kit/sim-tools';
import { incomingDamage } from './combat';
import { cardEffect } from './content';
import { applyAction, listLegalActions } from './rules';
import type { CardId, SpireAction, SpireState } from './types';

const FIGHT_VALUE = 1000;
/** Damage a plain hand deals per turn, before strength. */
const BASE_OUTPUT = 12;
/** HP a plain enemy turn costs, before enemy strength. */
const BASE_THREAT = 9;
/** Attacks landed per turn, for strength's worth. */
const ATTACKS_PER_TURN = 1.5;

/**
 * Static position value in HP-equivalents: HP after the telegraphed hit minus the HP the rest of
 * the fight will cost (turns to kill the enemy at the expected output × its expected threat).
 * Strength and vulnerable shorten the fight; weak and enemy strength change what each turn costs.
 */
export function evaluateState(state: SpireState): number {
  if (state.phase === 'won') return FIGHT_VALUE * (state.fightsWon + 1) + state.hp * 2;
  if (state.phase === 'lost') return -FIGHT_VALUE + state.score;
  const progress = FIGHT_VALUE * state.fightsWon;
  if (state.phase === 'reward') return progress + state.hp;
  const { combat, enemy } = state;
  const hpAfter = state.hp - Math.max(0, incomingDamage(state) - combat.block);
  if (hpAfter <= 0) return progress - FIGHT_VALUE / 2 - enemy.hp;
  const output = BASE_OUTPUT + ATTACKS_PER_TURN * (combat.strength + 2 * combat.strengthPerTurn);
  const threat = BASE_THREAT + enemy.strength + enemy.enrage;
  const turnsLeft = enemy.hp / output;
  const vulnerableBonus = Math.min(Math.max(0, enemy.vulnerable - 1), turnsLeft) * 0.5 * output;
  const weakSaved = Math.min(Math.max(0, enemy.weak - 1), turnsLeft) * 0.25 * threat;
  const fightCost = (Math.max(0, enemy.hp - vulnerableBonus) / output) * threat;
  const selfDebuff = combat.weak * 2 + combat.vulnerable * 3;
  return progress + hpAfter - fightCost + weakSaved - selfDebuff;
}

/** Value of the turn after `state` if the rest of it is played greedily (plays only, never ends the turn). */
function greedyFinish(state: SpireState): number {
  let current = state;
  let value = evaluateState(current);
  for (;;) {
    if (current.phase !== 'combat') return value;
    let best: SpireState | null = null;
    let bestValue = value;
    for (const action of listLegalActions(current)) {
      if (action.kind !== 'play') continue;
      const next = applyAction(current, action).state;
      const v = evaluateState(next);
      if (v > bestValue) {
        bestValue = v;
        best = next;
      }
    }
    if (!best) return value;
    current = best;
    value = bestValue;
  }
}

/** Printed worth of one card per energy, given the deck it would join (strength scaling counts sources). */
function cardRating(state: SpireState, id: CardId, strengthSources: number): number {
  const e = cardEffect(state.variant, id);
  const damage = (e.damageFromBlock ? 6 : e.damage) * e.hits + (e.strengthMult - 1) * 2 * strengthSources;
  const worth =
    damage + e.block * 0.9 + e.draw * 4 + e.energyGain * 5 - e.hpCost + e.strength * 6 + e.strengthPerTurn * 10
    + e.strengthIfEnemyAttacks * 4 + e.vulnerable * 4 + e.weak * 3;
  return worth / Math.max(1, e.cost);
}

/** Mean per-energy worth of a deck: higher means stronger hands on average (dilution lowers it). */
export function deckValue(state: SpireState, deck: readonly CardId[]): number {
  let sources = 0;
  for (const id of deck) {
    const e = cardEffect(state.variant, id);
    sources += e.strength + e.strengthPerTurn * 2 + e.strengthIfEnemyAttacks;
  }
  let total = 0;
  for (const id of deck) total += cardRating(state, id, sources);
  return total / deck.length;
}

/** Scores every legal action on one scale (HP-equivalents); the heuristic takes the max. */
export function scoreActions(state: SpireState): { action: SpireAction; score: number }[] {
  const legal = listLegalActions(state);
  if (state.phase === 'reward') {
    return legal.map((action) => ({
      action,
      score: 10 * deckValue(state, action.kind === 'pick' ? [...state.deck, action.itemId] : state.deck),
    }));
  }
  return legal.map((action) => ({
    action,
    score: action.kind === 'end_turn' ? evaluateState(state) : greedyFinish(applyAction(state, action).state),
  }));
}

export const heuristicPolicy: PolicyDefinition<SpireState, SpireAction> = {
  id: 'heuristic-bot',
  description: 'Plays the card whose greedy finish of the turn scores best (HP after intent vs enemy HP and status worth); picks rewards that raise mean deck worth, else skips.',
  decideAction(state) {
    let best: SpireAction | null = null;
    let bestScore = -Infinity;
    for (const { action, score } of scoreActions(state)) {
      if (score > bestScore) {
        bestScore = score;
        best = action;
      }
    }
    return best;
  },
};

export const naivePolicy: PolicyDefinition<SpireState, SpireAction> = {
  id: 'naive-bot',
  description: 'Never evaluates: ends every turn without playing and skips every reward.',
  decideAction: (state) => (state.phase === 'combat' ? { kind: 'end_turn' } : state.phase === 'reward' ? { kind: 'skip' } : null),
};

export const randomPolicy: PolicyDefinition<SpireState, SpireAction> = {
  id: 'random-bot',
  description: 'Uniform over legal actions.',
  decideAction: (state, _step, rng) => {
    const legal = listLegalActions(state);
    return legal.length > 0 ? rng.pick(legal) : null;
  },
};

export const softmaxHumanPolicy: PolicyDefinition<SpireState, SpireAction> = {
  ...createHumanizedPolicy(heuristicPolicy, {
    id: 'softmax-human',
    scoreActions: (state) => scoreActions(state),
    softmaxTemperature: 2,
    evalNoiseStdDev: 1.5,
  }),
  description: 'Heuristic scores sampled through a softmax with evaluation noise.',
};

export const SPIRE_POLICIES: readonly PolicyDefinition<SpireState, SpireAction>[] = [
  naivePolicy,
  randomPolicy,
  softmaxHumanPolicy,
  heuristicPolicy,
];
