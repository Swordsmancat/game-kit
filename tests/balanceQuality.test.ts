import { describe, expect, it } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters, type DispatchRequest } from '@game-kit/game-cli';
import {
  analyzeDeadStat, analyzeDominantStrategy, analyzeEconomyFlow, analyzeSensitivity,
  runConstrainedSearch, runPairedComparison,
  type BalanceExperimentOptions, type BalanceParamValue,
} from '@game-kit/sim-tools';

const simple: BalanceExperimentOptions<number, number> = {
  gameVersion: '1', contentVersion: '1', maxStepsPerRun: 1, seeds: [1, 2, 3], candidates: [],
  policies: [{ id: 'advance', decideAction: () => 1 }],
  createInitialState: (seed) => seed,
  applyAction: (state, delta) => state + delta,
  isTerminal: () => true,
  metrics: [{ id: 'time', higherIsBetter: false, extract: (value) => value }],
};

describe('Balance Lab paired evidence', () => {
  it('uses the same seeds for every policy and rejects dominance if any matched seed reverses it', () => {
    const compare = (first: number[], second: number[]) => {
      const report = runPairedComparison<number, number>({
        ...simple,
        policies: [
          { id: 'first', decideAction: (seed: number) => first[seed - 1]! },
          { id: 'second', decideAction: (seed: number) => second[seed - 1]! },
        ],
        isTerminal: (value) => value <= 0,
        applyAction: (_, action) => -action,
        metrics: [{ id: 'time', higherIsBetter: false, extract: (value: number) => value === 0 ? null : -value }],
      });
      return analyzeDominantStrategy(report, { metric: 'time' });
    };
    expect(compare([1, 1, 100], [2, 2, 0])).toMatchObject({
      dominantPolicy: 'first', pairedCount: 2, higherIsBetter: false, policyMeans: { first: 1, second: 2 },
    });
    expect(compare([0, 0, 3], [1, 1, 0])).toMatchObject({
      status: 'uncovered', pairedCount: 0, policyMeans: { first: null, second: null },
    });
    expect(compare([1, 1, 2], [50, 2, 1])).toMatchObject({ dominantPolicy: null, lossesByPolicy: { first: 1 } });
  });

  it('checks the initial and last state, stops on invalid states and excludes both sides of invalid pairs', () => {
    const report = runPairedComparison<number, number>({
      ...simple, seeds: [1, 2, 3, 4, 5],
      candidates: [{ id: 'shift', overrides: { amount: 1 } }],
      policies: [{ id: 'advance', decideAction: (state) => state === 2 ? null : 10 }],
      isTerminal: (value) => value === 1 || value >= 14,
      detectAnomaly: (value) => value === 1 || value === 14 ? 'broken' : null,
      applyAction: (state, delta, params) => state + delta + Number(params.amount ?? 0),
      metrics: [simple.metrics[0]!, { id: 'final', requireCompleted: true, extract: (value) => value }],
    });
    expect(report.base.byPolicy.advance).toMatchObject({
      runs: 5, completedRuns: 1, timedOutRuns: 1, earlyStoppedRuns: 1, invalidStateCount: 2,
      firstAnomaly: { stepIndex: 0, seed: 1, inputs: [] },
      metrics: { final: { applicableRuns: 1, stats: { mean: 15 } } },
    });
    expect(report.candidates[0]!.pairedDeltasByPolicy.advance).toMatchObject([
      { pairedCount: 2, baseMean: 8.5, candidateMean: 9, regressedCount: 1 },
      { pairedCount: 1, baseMean: 15, candidateMean: 16 },
    ]);
  });

  it('does not convert a constant outcome, a timeout or an invalid episode to zero correlation', () => {
    const options = { ...simple, field: 'hull', extractField: (x: number) => x, extractOutcome: () => 0.1 };
    expect(analyzeDeadStat(options)).toMatchObject({ status: 'uncovered', samples: 3, correlationWithOutcome: null });
    expect(analyzeDeadStat({ ...options, isTerminal: () => false })).toMatchObject({ samples: 0, fieldStats: { mean: null } });
    expect(analyzeDeadStat({ ...options, detectAnomaly: () => 'broken' })).toMatchObject({ samples: 0 });
  });

  it('perturbs the effective base from initialization, pairing only comparable outcomes with identical policy randomness', () => {
    const result = analyzeSensitivity<number, number>({
      ...simple, param: 'cost', values: [5, 7, 9], baseValue: 3, baseOverrides: { cost: 7, bonus: 11 }, metric: 'time',
      createInitialState: (seed, params) => seed + Number(params.cost) + Number(params.bonus),
      policies: [{ id: 'random', decideAction: (_, _step, rng) => rng.int(1000) + 100 }],
      isTerminal: (value) => value >= 100,
      detectAnomaly: (value) => value < 18 || (value > 21 && value < 100) ? 'invalid' : null,
    });
    expect(result.baseValue).toBe(7);
    expect(result.points).toMatchObject([
      { pairedCount: 2, meanDelta: -2, deltaPerUnit: 1, improvedCount: 2 },
      { pairedCount: 3, meanDelta: 0, deltaPerUnit: null },
      { pairedCount: 1, meanDelta: 2, deltaPerUnit: 1, regressedCount: 1 },
    ]);
  });

  it('tracks spend from opening funds and income per step and policy, excluding incomplete trajectories', () => {
    const options = {
      ...simple, resource: 'gold', seeds: [1], maxStepsPerRun: 2,
      createInitialState: () => 120,
      isTerminal: (gold: number) => gold === 125 || gold === 115,
      policies: [
        { id: 'earn', decideAction: (_: number, step: number) => step ? -5 : 10 },
        { id: 'spend', decideAction: () => -5 },
        { id: 'timeout', decideAction: () => 1 },
        { id: 'stop', decideAction: () => null },
      ],
      extractResource: (gold: number) => gold,
    };
    const result = analyzeEconomyFlow(options);
    expect(result).toMatchObject({
      status: 'pass', runs: 2, totalRuns: 4, income: 10, spend: 10, net: 0, spendRatio: 10 / 250,
      finalStats: { mean: 120 }, minObserved: 115, maxObserved: 130,
      byStep: [{ runs: 2, income: 10, spend: 5, net: 5 }, { runs: 1, spend: 5, net: -5 }],
      byPolicy: {
        earn: { spendToIncomeRatio: 0.5, spendRatio: 5 / 130 },
        spend: { spendToIncomeRatio: null, spendRatio: 5 / 120 },
        timeout: { status: 'uncovered', runs: 0, spendRatio: null, finalStats: { mean: null } },
        stop: { status: 'uncovered', runs: 0, net: null },
      },
    });
    expect(analyzeEconomyFlow({ ...options, extractResource: (x) => x === 130 ? null : x }))
      .toMatchObject({ runs: 1, income: 0, spend: 5, byPolicy: { earn: { status: 'uncovered' } } });
    expect(analyzeEconomyFlow({ ...options, extractResource: () => 0 }))
      .toMatchObject({ status: 'uncovered', spendRatio: null, remainingRatio: null });
  });

  it('draws the full budget without replacement from a grid larger than a safe integer', () => {
    const space = Array.from({ length: 55 }, (_, i) => ({ param: `bit${i}`, values: [0, 1] }));
    const options = { ...simple, space, seeds: [1], objectives: [], budget: 7, searchSeed: 100 };
    const sampled = runConstrainedSearch(options).feasible.map((c) => c.overrides);
    expect(new Set(sampled.map((params) => JSON.stringify(params))).size).toBe(7);
    expect(runConstrainedSearch(options).feasible.map((c) => c.overrides)).toEqual(sampled);
    for (const params of sampled) {
      expect(Object.keys(params)).toHaveLength(space.length);
      expect(space.every((dimension) => dimension.values.includes(Number(params[dimension.param])))).toBe(true);
    }
  });

  it('enumerates large affordable grids in order and ranks sub-0.0001 improvements without rounding', () => {
    const search = {
      ...simple, seeds: [1], objectives: [{ metric: 'time', direction: 'min' as const }],
      createInitialState: (_: number, p: Readonly<Record<string, BalanceParamValue>>) => Number(p.x ?? 1),
    };
    const grid = runConstrainedSearch({
      ...search, budget: 100_000, space: [{ param: 'x', values: Array.from({ length: 4097 }, (_, i) => i) }],
      validateOverrides: (p) => p.x === 4096 ? [] : ['excluded'],
    });
    expect(grid.feasible[0]).toMatchObject({ id: 'cand-4097', overrides: { x: 4096 } });
    expect(grid.rejectedInvalid[0]?.overrides.x).toBe(0);
    const close = runConstrainedSearch({ ...search, budget: 2, space: [{ param: 'x', values: [1.00002, 1.00001] }] });
    expect(close.paretoFront.map((c) => c.overrides.x)).toEqual([1.00001]);
  });
});

describe('Balance Lab protocol', () => {
  const dispatcher = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
  const experiment = {
    game: 'p1-2d-outpost', policies: ['merchant-first'], metrics: ['firstFlaskTurn', 'flaskPurchaseByTurn2'], seeds: [1],
  };
  it('rejects malformed plans before simulation, including unused splits and aliases of uint32 seeds', () => {
    const cases = [
      { protocolVersion: 2 }, { policies: [] }, { metrics: ['firstFlaskTurn', 'firstFlaskTurn'] }, { budget: 1.5 },
      { candidates: [null] }, { candidates: [{ id: 'base', overrides: {} }] }, { base: { unknown: 10 } },
      { maxStepsPerRun: -1 }, { searchSeed: 2 ** 32 }, { seeds: [1, 1] }, { seeds: [0.5] },
      { seeds: { tuning: [1], holdout: [1 + 2 ** 32] } }, { seeds: { tuning: [2], holdout: [-1] } },
      { seeds: { tuning: [1], validation: [2], holdout: [2] } }, { seeds: { tuning: [1], holdout: [] } },
      { objectives: [{ metric: 'unknown', direction: 'min' }] }, { objectives: [{ metric: 'firstFlaskTurn', direction: 'up' }] },
      { constraints: [{ metric: 'firstFlaskTurn', op: 'gte', value: Infinity }] },
      { constraints: [{ metric: 'missing', op: 'equals', value: 1 }] },
      { space: [{ param: 'opening.baseGold', values: [10, 10] }] },
    ];
    for (const patch of cases) {
      const req = { command: 'sim.run', experiment: { ...experiment, ...patch } };
      expect(dispatcher.dispatch(req as DispatchRequest).error?.code, JSON.stringify(patch)).toBe('INVALID_PLAN');
    }
    for (const patch of [{ analyzer: 'other' }, { analyzer: 'sensitivity' }, { metric: 'unknown' }, { split: 'holdout' }]) {
      const req = { command: 'analyze', experiment, ...patch };
      expect(dispatcher.dispatch(req as DispatchRequest).error?.code).toBe('INVALID_PLAN');
    }
  });

  it('treats a cutoff before turn two as unobserved and honors non-default opening parameters on a holdout', () => {
    const timeout = dispatcher.dispatch({ command: 'sim.run', experiment: { ...experiment, maxStepsPerRun: 1 } });
    expect(timeout.data).toMatchObject({ base: { overallMetrics: { flaskPurchaseByTurn2: { uncovered: true, stats: { mean: null } } } } });
    const result = dispatcher.dispatch({
      command: 'analyze', analyzer: 'sensitivity', param: 'opening.baseGold', values: [50], metric: 'flaskPurchaseByTurn2',
      split: 'holdout', experiment: {
        ...experiment, seeds: { tuning: [1], holdout: [2] },
        base: { 'opening.baseGold': 5, 'opening.merchant.bonusGold': 0, 'shop.ember-flask.cost': 35 },
      },
    });
    expect(result.data).toMatchObject({
      baseValue: 5, seeds: [2], points: [{ baseMean: 0, candidateMean: 1, meanDelta: 1, improvedCount: 1 }],
    });
  });
});
