import { Rng, mixSeed } from '@game-kit/core';
import { describe, expect, it } from 'vitest';
import { createCalibrationAdapter } from '../packages/fun-calibration/src/games/merge/adapter';
import { flatJuicePoints, VARIANT_RULES, WIN_BONUS } from '../packages/fun-calibration/src/games/merge/content';
import { applyDrop, createInitialState, previewDrop, resampleHidden } from '../packages/fun-calibration/src/games/merge/rules';
import type { MergeAction, MergeState } from '../packages/fun-calibration/src/games/merge/types';
import { CALIBRATION_VARIANTS, type CalibrationVariant } from '../packages/fun-calibration/src/variants';

const adapter = createCalibrationAdapter();
const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
type PolicyId = 'naive-bot' | 'random-bot' | 'softmax-human' | 'heuristic-bot';

function policy(id: PolicyId) {
  const found = adapter.policies.find((p) => p.id === id);
  if (!found) throw new Error(`missing policy ${id}`);
  return found;
}

function play(
  variant: CalibrationVariant,
  seed: number,
  decide: (state: MergeState, step: number) => MergeAction | null,
): MergeState[] {
  const states = [createInitialState(seed, variant)];
  for (let step = 0; step < 200; step++) {
    const state = states[step]!;
    if (adapter.isTerminal!(state)) break;
    const action = decide(state, step);
    if (!action) break;
    states.push(applyDrop(state, action).state);
  }
  return states;
}

function runPolicy(variant: CalibrationVariant, id: PolicyId, seed: number, rngSalt = 0): MergeState[] {
  const p = policy(id);
  const rng = new Rng(mixSeed(seed, rngSalt, 0x5eed));
  return play(variant, seed, (state, step) => p.decideAction(state, step, rng));
}

function winRate(variant: CalibrationVariant, id: PolicyId): number {
  return SEEDS.filter((seed) => runPolicy(variant, id, seed).at(-1)!.phase === 'won').length / SEEDS.length;
}

function stdDev(values: readonly number[]): number {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length);
}

describe('resampleHidden', () => {
  it('redraws only the RNG behind future pieces and fate rolls', () => {
    const params = {};
    let futureDiffers = false;
    for (const variant of CALIBRATION_VARIANTS) {
      for (const seed of [1, 2, 3]) {
        for (const state of runPolicy(variant, 'heuristic-bot', seed)) {
          const before = structuredClone(state);
          const a = resampleHidden(state, 11);
          expect(adapter.resampleHidden!({ ...state, seed: 99, rngState: 42 }, 11)).toEqual(a);
          expect(state).toEqual(before);
          expect(adapter.listAvailableActions!(a, params)).toEqual(adapter.listAvailableActions!(state, params));
          const { seed: _s, rngState: _r, ...visible } = state;
          const { seed: _t, rngState: _a, ...visibleA } = a;
          expect(visibleA).toEqual(visible);
          expect(adapter.validateState!(a)).toBe(a);
          if (state.phase !== 'play') continue;
          const action: MergeAction = { kind: 'drop', decision: 0 };
          const outA = applyDrop(a, action).state;
          const outB = applyDrop(resampleHidden(state, 12), action).state;
          const { seed: _i, rngState: _x, ...shownA } = outA;
          const { seed: _j, rngState: _y, ...shownB } = outB;
          if (JSON.stringify(shownA) !== JSON.stringify(shownB)) futureDiffers = true;
        }
      }
    }
    expect(futureDiffers).toBe(true);
  });
});

describe('merge calibration mini', () => {
  it('is deterministic for a fixed seed and policy', () => {
    for (const variant of CALIBRATION_VARIANTS) {
      const a = runPolicy(variant, 'softmax-human', 7).at(-1);
      const b = runPolicy(variant, 'softmax-human', 7).at(-1);
      expect(b).toEqual(a);
    }
  });

  it('keeps every random-bot state valid and every run within 200 actions', () => {
    for (const variant of CALIBRATION_VARIANTS) {
      for (const seed of SEEDS.slice(0, 8)) {
        const states = runPolicy(variant, 'random-bot', seed);
        expect(adapter.isTerminal!(states.at(-1)!)).toBe(true);
        for (const state of states) expect(adapter.validateState!(state)).toBe(state);
      }
    }
  });

  it('original: heuristic wins most seeds, random-bot far fewer', () => {
    const heuristic = winRate('original', 'heuristic-bot');
    const random = winRate('original', 'random-bot');
    expect(heuristic).toBeGreaterThanOrEqual(0.5);
    expect(heuristic).toBeLessThanOrEqual(0.95);
    expect(heuristic).toBeGreaterThan(random);
  });

  it('trivial: random-bot nearly always wins', () => {
    expect(winRate('trivial', 'random-bot')).toBeGreaterThanOrEqual(0.9);
  });

  it('hopeless: heuristic almost never wins', () => {
    expect(winRate('hopeless', 'heuristic-bot')).toBeLessThanOrEqual(0.1);
  });

  it('luck: fate rolls end runs at a seed-fixed drop whatever the choices', () => {
    for (const seed of SEEDS) {
      const runs = (['naive-bot', 'random-bot', 'heuristic-bot'] as const).map((id) => runPolicy('luck', id, seed).at(-1)!);
      const fated = runs.filter((s) => s.endReason === 'sky-melon' || s.endReason === 'quake');
      for (const s of fated) {
        expect(s.dropsUsed).toBe(fated[0]!.dropsUsed);
        expect(s.endReason).toBe(fated[0]!.endReason);
      }
      // A choice-made ending (overflow/target) can only precede the seed's fate drop.
      for (const s of runs.filter((r) => !fated.includes(r))) {
        if (fated.length > 0) expect(s.dropsUsed).toBeLessThanOrEqual(fated[0]!.dropsUsed);
      }
    }
  });

  it('luck: seed spreads the score far more than sensible choices do', () => {
    const cyclic = (state: MergeState): MergeAction => ({ kind: 'drop', decision: state.dropsUsed % 6 });
    const acrossSeeds = stdDev(SEEDS.map((seed) => play('luck', seed, cyclic).at(-1)!.score));
    const withinSeed =
      SEEDS.map((seed) =>
        stdDev([0, 1, 2, 3].map((salt) => runPolicy('luck', 'softmax-human', seed, salt).at(-1)!.score)),
      ).reduce((a, b) => a + b, 0) / SEEDS.length;
    expect(acrossSeeds).toBeGreaterThan(2 * withinSeed);
  });

  it('dominant: the golden column is never worse than any other drop', () => {
    const golden = VARIANT_RULES.dominant.goldenColumn!;
    const value = (state: MergeState, column: number): number => {
      const placed = previewDrop(state, column);
      if (placed.topCreated >= VARIANT_RULES.dominant.targetTier) return placed.points + WIN_BONUS;
      return placed.overflow ? -Infinity : placed.points;
    };
    let sampled = 0;
    for (const seed of SEEDS) {
      for (const state of runPolicy('dominant', 'random-bot', seed)) {
        if (state.phase !== 'play') continue;
        sampled++;
        const best = value(state, golden);
        for (let c = 0; c < 6; c++) expect(best).toBeGreaterThanOrEqual(value(state, c));
      }
    }
    expect(sampled).toBeGreaterThan(200);
  });

  it('flat: a run scores exactly the sum of its independent drop values', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      const states = runPolicy('flat', 'random-bot', seed);
      let sum = 0;
      for (let i = 1; i < states.length; i++) {
        const before = states[i - 1]!;
        const column = states[i]!.last!.chosen;
        const value = flatJuicePoints(column, before.current);
        // Same value whatever the jar or history holds.
        expect(previewDrop(before, column).points).toBe(value);
        expect(previewDrop(createInitialState(seed + 99, 'flat'), column).points).toBe(flatJuicePoints(column, 1));
        sum += value;
      }
      const final = states.at(-1)!;
      expect(final.score).toBe(sum + (final.phase === 'won' ? WIN_BONUS : 0));
      expect(final.jar.every((col) => col.length === 0)).toBe(true);
    }
  });

  it('original: dropping on an equal fruit cascades through a ladder', () => {
    const base = createInitialState(1, 'original');
    const state: MergeState = { ...base, jar: [[4, 3, 2], [1, 5], [], [], [], []], current: 2, maxTier: 5 };
    expect(adapter.validateState!(state)).toBe(state);
    const placed = previewDrop(state, 0);
    expect(placed.merges).toBe(3);
    expect(placed.jar[0]).toEqual([5]);
    expect(placed.jar[1]).toEqual([1, 5]);
    expect(placed.points).toBe(3 + 4 + 5);
  });

  it('original: a fruit perched two cells above a neighbour rolls off', () => {
    const base = createInitialState(1, 'original');
    const state: MergeState = { ...base, jar: [[5, 4], [], [], [], [], []], current: 1, maxTier: 5 };
    expect(previewDrop(state, 0).landed).toBe(1);
  });
});
