import { isDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';
import { mixSeed, Rng } from '@game-kit/core';
import { createCalibrationAdapter } from '../packages/fun-calibration/src/games/spire/adapter';
import { evaluateState } from '../packages/fun-calibration/src/games/spire/bots';
import { applyAction, createInitialState, listLegalActions, resampleHidden, validateState } from '../packages/fun-calibration/src/games/spire/rules';
import { ACT, cardEffect, enemyDef, intentAt } from '../packages/fun-calibration/src/games/spire/content';
import type { CardId, SpireState } from '../packages/fun-calibration/src/games/spire/types';
import { CALIBRATION_VARIANTS, type CalibrationVariant } from '../packages/fun-calibration/src/variants';

type Effect = [number, number, number];

const adapter = createCalibrationAdapter();
const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);

function policyIndex(id: string): number {
  return adapter.policies.findIndex((p) => p.id === id);
}

function runEpisode(variant: CalibrationVariant, policyId: string, seed: number): SpireState[] {
  const policy = adapter.policies[policyIndex(policyId)]!;
  const params = { variant };
  const rng = new Rng(mixSeed(seed, policyIndex(policyId)));
  const states = [adapter.scenarios[0]!.createInitialState(seed, params, undefined as never)];
  for (let step = 0; !adapter.isTerminal!(states[states.length - 1]!); step += 1) {
    const action = policy.decideAction(states[states.length - 1]!, step, rng);
    if (!action) break;
    states.push(adapter.applyAction(states[states.length - 1]!, action, params).state);
  }
  return states;
}

function winRate(variant: CalibrationVariant, policyId: string): number {
  return SEEDS.filter((seed) => runEpisode(variant, policyId, seed).at(-1)!.phase === 'won').length / SEEDS.length;
}

/** Combat states visited by random-bot runs, for rule-level sampling. */
function sampleCombatStates(variant: CalibrationVariant, seeds: readonly number[]): SpireState[] {
  return seeds.flatMap((seed) => runEpisode(variant, 'random-bot', seed).filter((s) => s.phase === 'combat'));
}

describe('cal-spire adapter', () => {
  it('declares the contract policies in order and primary metric first', () => {
    expect(adapter.policies.map((p) => p.id)).toEqual(['naive-bot', 'random-bot', 'softmax-human', 'heuristic-bot']);
    expect(adapter.metrics.slice(0, 2).map((m) => m.id)).toEqual(['score', 'won']);
  });

  it('is deterministic for a fixed seed and policy', () => {
    for (const variant of CALIBRATION_VARIANTS) {
      expect(runEpisode(variant, 'softmax-human', 7)).toEqual(runEpisode(variant, 'softmax-human', 7));
    }
  });

  it('keeps every random-bot state valid and every run within 200 actions', () => {
    for (const variant of CALIBRATION_VARIANTS) {
      for (const seed of SEEDS.slice(0, 8)) {
        const states = runEpisode(variant, 'random-bot', seed);
        expect(states.length - 1).toBeLessThanOrEqual(200);
        for (const state of states) expect(validateState(state)).toBe(state);
      }
    }
  });

  it('finishes every policy run within 200 actions', () => {
    for (const variant of CALIBRATION_VARIANTS) {
      for (const policy of adapter.policies) {
        const states = runEpisode(variant, policy.id, 3);
        expect(adapter.isTerminal!(states.at(-1)!)).toBe(true);
        expect(states.length - 1).toBeLessThanOrEqual(200);
      }
    }
  });
});

describe('cal-spire variants', () => {
  it('original: heuristic wins most seeds, clearly more than random', () => {
    const heuristic = winRate('original', 'heuristic-bot');
    expect(heuristic).toBeGreaterThanOrEqual(0.5);
    expect(heuristic).toBeLessThanOrEqual(0.95);
    expect(heuristic).toBeGreaterThan(winRate('original', 'random-bot'));
  });

  it('trivial: even random play nearly always wins', () => {
    expect(winRate('trivial', 'random-bot')).toBeGreaterThanOrEqual(0.9);
  });

  it('hopeless: even the heuristic almost never wins', () => {
    expect(winRate('hopeless', 'heuristic-bot')).toBeLessThanOrEqual(0.1);
  });

  it('luck: seed fate spreads the score far more than choosing well vs choosing noisily', () => {
    const spreadToChoiceRatio = (variant: CalibrationVariant): number => {
      const heuristic = SEEDS.map((seed) => runEpisode(variant, 'heuristic-bot', seed).at(-1)!.score);
      const human = SEEDS.map((seed) => runEpisode(variant, 'softmax-human', seed).at(-1)!.score);
      const mean = heuristic.reduce((a, b) => a + b, 0) / heuristic.length;
      const spread = Math.sqrt(heuristic.reduce((a, b) => a + (b - mean) ** 2, 0) / heuristic.length);
      const choiceGap = heuristic.reduce((a, b, k) => a + Math.abs(b - human[k]!), 0) / heuristic.length;
      return spread / choiceGap;
    };
    const luck = spreadToChoiceRatio('luck');
    expect(luck).toBeGreaterThan(1.5);
    expect(luck).toBeGreaterThan(1.5 * spreadToChoiceRatio('original'));
  });

  it('luck: fate rolls depend on the seed, not on the player\'s choices', () => {
    // Shield the player so only the fate swing moves HP across the enemy turn.
    const hpSwing = (s: SpireState): number =>
      s.hp - applyAction({ ...s, combat: { ...s.combat, block: 999 } }, { kind: 'end_turn' }).state.hp;
    for (const seed of SEEDS) {
      const start = createInitialState(seed, 'luck');
      const played = listLegalActions(start).find((a) => a.kind === 'play')!;
      expect(hpSwing(applyAction(start, played).state)).toBe(hpSwing(start));
    }
    // The run's fate coin alone sets the enemies: both feeble and overwhelming acts occur.
    const enemyHps = new Set(SEEDS.map((seed) => createInitialState(seed, 'luck').enemy.maxHp));
    expect(enemyHps.size).toBe(2);
  });

  it('luck: whether the run is won depends on fate, not on skill (40 seeds)', () => {
    const seeds = Array.from({ length: 40 }, (_, i) => i + 1);
    const rate = (policyId: string): number =>
      seeds.filter((seed) => runEpisode('luck', policyId, seed).at(-1)!.phase === 'won').length / seeds.length;
    const heuristic = rate('heuristic-bot');
    const random = rate('random-bot');
    for (const value of [heuristic, random]) {
      expect(value).toBeGreaterThanOrEqual(0.1);
      expect(value).toBeLessThanOrEqual(0.9);
    }
    expect(Math.abs(heuristic - random)).toBeLessThanOrEqual(0.2);
  });

  /**
   * Best value reachable this turn by an exhaustive search over play sequences, scored by the bot's
   * evaluation. `slash`: 'must' = the sequence plays slash at least once, 'never' = it plays none,
   * 'free' = no constraint.
   */
  function bestTurnValue(state: SpireState, slash: 'must' | 'never' | 'free'): number {
    let best = slash === 'must' ? -Infinity : evaluateState(state);
    if (state.phase !== 'combat') return best;
    for (const action of listLegalActions(state)) {
      if (action.kind !== 'play') continue;
      const isSlash = action.itemId === 'slash';
      if (isSlash && slash === 'never') continue;
      best = Math.max(best, bestTurnValue(applyAction(state, action).state, isSlash ? 'free' : slash));
    }
    return best;
  }

  /** Share of sampled states (slash playable) where the best turn using slash beats every turn without it. */
  function slashBestShare(variant: CalibrationVariant): number {
    let checked = 0;
    let best = 0;
    for (const state of sampleCombatStates(variant, [1, 2, 3, 4, 5, 6, 7, 8])) {
      if (!listLegalActions(state).some((a) => a.kind === 'play' && a.itemId === 'slash')) continue;
      checked += 1;
      if (bestTurnValue(state, 'must') >= bestTurnValue(state, 'never')) best += 1;
    }
    expect(checked).toBeGreaterThan(100);
    return best / checked;
  }

  it('dominant: a turn that plays the starter attack always beats any turn without it; not so in original', () => {
    expect(slashBestShare('dominant')).toBe(1);
    expect(slashBestShare('original')).toBeLessThanOrEqual(0.9);
  });

  it('dominant: the starter attack is playable on almost every turn', () => {
    const turnStarts = sampleCombatStates('dominant', [1, 2, 3, 4, 5, 6]).filter((s) => s.combat.energy === 3 && s.combat.hand.length >= 5);
    const withSlash = turnStarts.filter((s) => s.combat.hand.includes('slash')).length;
    expect(withSlash / turnStarts.length).toBeGreaterThan(0.9);
  });

  /**
   * Effect of playing `cards` in order: enemy (hp + block) removed, player block gained, HP spent.
   * `null` when the fight ends on the way (a kill or self-kill would cap the numbers).
   */
  function effectOf(state: SpireState, cards: readonly CardId[]): Effect | null {
    let s = state;
    for (const itemId of cards) {
      s = applyAction(s, { kind: 'play', itemId }).state;
      if (s.phase !== 'combat') return null;
    }
    return [state.enemy.hp + state.enemy.block - s.enemy.hp - s.enemy.block, s.combat.block - state.combat.block, state.hp - s.hp];
  }

  function pairs(state: SpireState): [CardId, CardId][] {
    const hand = state.combat.hand;
    const out: [CardId, CardId][] = [];
    for (let i = 0; i < hand.length; i += 1) {
      for (let j = 0; j < hand.length; j += 1) {
        const a = hand[i]!;
        const b = hand[j]!;
        if (i === j) continue;
        const cost = cardEffect(state.variant, a).cost + cardEffect(state.variant, b).cost;
        if (cost <= state.combat.energy) out.push([a, b]);
      }
    }
    return out;
  }

  /** Pair effects where nothing ends the fight: `[both, aAlone, bAlone]`. */
  function pairEffects(state: SpireState): [Effect, Effect, Effect][] {
    const out: [Effect, Effect, Effect][] = [];
    for (const [a, b] of pairs(state)) {
      const both = effectOf(state, [a, b]);
      const aAlone = effectOf(state, [a]);
      const bAlone = effectOf(state, [b]);
      if (both && aAlone && bAlone) out.push([both, aAlone, bAlone]);
    }
    return out;
  }

  it('flat: any two cards played together do exactly the sum of each alone', () => {
    let checked = 0;
    for (const state of sampleCombatStates('flat', [1, 2, 3, 4, 5, 6])) {
      for (const [both, a, b] of pairEffects(state)) {
        expect(both).toEqual([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it('original (contrast): some card pairs are worth more together than apart', () => {
    let synergistic = 0;
    for (const state of sampleCombatStates('original', [1, 2, 3, 4, 5, 6])) {
      for (const [both, a, b] of pairEffects(state)) if (both[0] > a[0] + b[0]) synergistic += 1;
    }
    expect(synergistic).toBeGreaterThan(0);
  });
});

describe('resampleHidden', () => {
  const visible = (s: SpireState) => {
    const { seed: _seed, rng: _rng, combat, enemy, ...rest } = s;
    const { draw: _draw, ...shownCombat } = combat;
    const { cycleOffset: _offset, ...shownEnemy } = enemy;
    return { ...rest, combat: shownCombat, enemy: shownEnemy };
  };
  /** Every intent shown this fight, plus the act's enemy stats (which reveal the `luck` fate coin). */
  const shownIntents = (s: SpireState) => {
    const def = enemyDef(s.variant, s.enemy.id, s.seed);
    return {
      intents: Array.from({ length: s.enemy.moveCount + 1 }, (_, k) => intentAt(def, k, s.enemy.cycleOffset)),
      act: ACT.map((id) => enemyDef(s.variant, id, s.seed)),
    };
  };

  it('redraws only draw-pile order, unrevealed enemy moves and future randomness', () => {
    const policy = adapter.policies[policyIndex('heuristic-bot')]!;
    const listAvailableActions = adapter.listAvailableActions!;
    let redrawn = 0;
    let offsetRedrawn = 0;
    for (const variant of CALIBRATION_VARIANTS) {
      const params = { variant };
      for (const seed of [1, 2, 3]) {
        const rng = new Rng(mixSeed(seed, 0x5eed));
        let state = createInitialState(seed, variant);
        for (let step = 0; !adapter.isTerminal!(state); step += 1) {
          const snapshot = structuredClone(state);
          const a = resampleHidden(state, 11);
          const combat = { ...state.combat, draw: [...state.combat.draw].reverse() };
          expect(adapter.resampleHidden!({ ...state, combat }, 11)).toEqual(a);
          expect(state).toEqual(snapshot);
          expect(visible(a)).toEqual(visible(state));
          expect([...a.combat.draw].sort()).toEqual([...state.combat.draw].sort());
          expect(shownIntents(a)).toEqual(shownIntents(state));
          expect(listAvailableActions(a, params)).toEqual(listAvailableActions(state, params));
          expect(validateState(a)).not.toBeNull();
          const b = resampleHidden(state, 12);
          if (a.enemy.cycleOffset !== b.enemy.cycleOffset) offsetRedrawn += 1;
          const action = policy.decideAction(state, step, rng);
          if (!action) break;
          if (!isDeepStrictEqual(visible(applyAction(a, action).state), visible(applyAction(b, action).state))) redrawn += 1;
          state = applyAction(state, action).state;
        }
      }
    }
    expect(redrawn).toBeGreaterThan(0);
    expect(offsetRedrawn).toBeGreaterThan(0);
  });
});
