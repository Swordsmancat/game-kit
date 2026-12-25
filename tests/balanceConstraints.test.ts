import { describe, expect, it } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters } from '@game-kit/game-cli';
import { createGameMcpServer } from '@game-kit/game-mcp';
import {
  parseBalanceExperiment, runAdaptiveSearch, runConstrainedSearch, runPairedComparison, runParameterSweep,
  type BalanceExperimentOptions, type ExperimentConstraint,
} from '@game-kit/sim-tools';

// The risky route is usually fast, but slow on the final two scenarios. Some never reach the shop.
const trial: BalanceExperimentOptions<number, 'safe' | 'risky'> = {
  gameVersion: '1', contentVersion: '1', candidates: [], maxStepsPerRun: 1,
  seeds: Array.from({ length: 20 }, (_, i) => i + 1),
  policies: [{ id: 'safe', decideAction: () => 'safe' }, { id: 'risky', decideAction: () => 'risky' }],
  createInitialState: seed => -seed,
  applyAction: (state, route, params) => route === 'safe' ? 2 : state <= -19 ? Number(params.wait ?? 10) : 1,
  isTerminal: state => state >= 0,
  metrics: [
    { id: 'time', extract: state => state },
    { id: 'purchase', extract: state => state > 5 ? null : state },
  ],
};
const limit = { metric: 'time', op: 'lte', value: 2 } as const;
const tail = { ...limit, stat: 'p95', policy: 'risky' } as const;

describe('Balance Lab scoped constraints', () => {
  it('preserves legacy pooling but catches a failing tail and uses the selected policy denominator', () => {
    const purchase = { ...limit, metric: 'purchase', policy: 'risky' };
    const { base } = runPairedComparison({ ...trial, constraints: [
      limit, { ...tail, stat: 'p50' }, tail, { ...tail, policy: 'safe' },
      { ...purchase, minSamples: 18, minCoverage: 0.9 }, { ...purchase, minSamples: 19 },
      { ...purchase, minCoverage: 0.91 }, { ...purchase, policy: 'not-measured' },
    ] });
    expect(base.constraints).toMatchObject([
      { actual: (20 * 2 + 18 + 2 * 10) / 40, status: 'pass' },
      { actual: 1, status: 'pass' }, { actual: 10, status: 'fail' },
      { actual: 2, status: 'pass' }, { status: 'pass', coverage: { applicableRuns: 18, totalRuns: 20 } },
      { actual: null, status: 'uncovered', passed: false }, { actual: null, status: 'uncovered', passed: false },
      { actual: null, status: 'uncovered' },
    ]);
    const sweep = runParameterSweep({ ...trial, constraints: [tail], param: 'wait', values: [2, 3] });
    expect(sweep.candidates.map(c => c.constraintsPassed)).toEqual([true, false]);
  });

  it.each([{ mode: 'grid', search: runConstrainedSearch }, { mode: 'adaptive', search: runAdaptiveSearch }])(
    'filters by tail in $mode search and preserves separate causes', ({ search }) => {
      const options = { ...trial, objectives: [], budget: 8, space: [{ param: 'wait', values: [2, 3] }] };
      const report = search({ ...options, constraints: [tail] });
      expect(report.feasible.map(c => c.overrides.wait)).toEqual([2]);
      const blocked = search({ ...options, constraints: [
        { ...tail, value: 0 }, { ...tail, value: 0, policy: 'safe' }, { ...tail, value: 0, minSamples: 21 },
      ] });
      const ranking = blocked.infeasibilityDiagnosis!.constraintRanking;
      expect(new Set(ranking.map(row => row.constraintKey)).size).toBe(3);
      expect(ranking.find(row => row.constraint.minSamples)?.uncoveredCount).toBe(blocked.evaluatedCount);
    });

  it('rejects malformed, ambiguous or unselected scopes without rejecting distinct policies', () => {
    const plan = { game: 'shop', policies: ['safe', 'risky'], metrics: ['time'], seeds: [0] };
    for (const constraint of [
      { ...limit, stat: 'max' }, { ...limit, minSamples: 0 }, { ...limit, minSamples: 1.5 },
      { ...limit, minCoverage: -1 }, { ...limit, minCoverage: 1.1 }, { ...limit, minCoverage: NaN },
      { ...limit, policy: 'absent' }, { ...limit, policy: '' }, { ...tail, metric: 'invalidStateCount' },
      { ...limit, minSample: 1 }, { ...limit, minCoverage: 0, minSamples: 1, stat: 'mean' },
    ]) {
      expect(parseBalanceExperiment({ ...plan, constraints: [limit, constraint] }).ok, JSON.stringify(constraint)).toBe(false);
    }
    expect(parseBalanceExperiment({ ...plan, constraints: [limit, tail, { ...tail, policy: 'safe' }] }).ok).toBe(true);
  });

  it('keeps non-buyers uncovered in MCP, audit and variant rejection even when merchants buy', () => {
    const dispatcher = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
    const constraints: ExperimentConstraint[] = [
      { metric: 'firstFlaskTurn', op: 'lte', value: 2, stat: 'p95', policy: 'naive-bot', minCoverage: 0 },
    ];
    const experiment = { game: 'p1-2d-outpost', policies: ['merchant-first', 'naive-bot'], seeds: [101, 202],
      metrics: ['firstFlaskTurn'], constraints, candidates: [{ id: 'offer', overrides: { 'shop.relic-compass.cost': 10 } }] };
    const uncovered = { status: 'uncovered', actual: null, coverage: { applicableRuns: 0, totalRuns: 2 } };
    const mcp = createGameMcpServer(dispatcher).handleRequest({ jsonrpc: '2.0', method: 'tools/call', id: 1,
      params: { name: 'game_compare', arguments: { op: 'compare', experiment } } });
    expect(mcp.result).toMatchObject({ structuredContent: { ok: true, data: {
      base: { constraintsPassed: false, constraints: [uncovered] }, candidates: [{ constraintsPassed: false }],
    } } });
    const audit = dispatcher.dispatch({ command: 'audit', experiment, profiles: ['management'], searchBudget: 0 });
    expect(audit).toMatchObject({ ok: false, data: {
      gateStatuses: { constraints: 'fail' }, gates: { constraints: [uncovered] },
      diagnosis: { uncovered: expect.arrayContaining([expect.objectContaining({ id: expect.stringMatching(/naive-bot.*p95/) })]) },
      variants: { pruned: [{ rejectionReasons: expect.arrayContaining([expect.stringMatching(/naive-bot.*p95.*uncovered/)]) }] },
    } });
  });
});
