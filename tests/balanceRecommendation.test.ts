import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters, runCli } from '@game-kit/game-cli';
import { createGameMcpServer } from '@game-kit/game-mcp';
import { runBalanceRecommendation, type RecommendationOptions } from '@game-kit/sim-tools';

// Both stages must keep up; upgrades cannot compensate for an upstream shortage.
const trial: RecommendationOptions<number, 'ship'> = {
  gameVersion: '1', contentVersion: '1', seeds: [1, 2], holdoutSeeds: [3], maxStepsPerRun: 1,
  baseOverrides: { load: 1, dock: 1 }, policies: [{ id: 'rush', decideAction: () => 'ship' }],
  createInitialState: seed => -seed,
  applyAction: (_s, _a, p) => Math.min(Number(p.load), Number(p.dock)),
  isTerminal: units => units >= 0,
  metrics: [{ id: 'units', requireCompleted: true, extract: units => units }],
  constraints: [{ metric: 'units', op: 'gte', value: 2, policy: 'rush', minCoverage: 1 }],
  objectives: [], budget: 4, space: [{ param: 'load', values: [1, 2] }, { param: 'dock', values: [1, 2] }],
};

const file = 'games/p1-2d-outpost/balance/recommend-purchase.json';
const experiment = JSON.parse(readFileSync(file, 'utf8'));
const dispatcher = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });

describe('recommend once, then validate on unused seeds', () => {
  it('locates both bottlenecks and separates an illegal reversal from an ineffective one', () => {
    const result = runBalanceRecommendation({ ...trial,
      validateOverrides: p => Number(p.dock) > Number(p.load) ? ['dock requires load'] : [],
    });
    expect(result).toMatchObject({ status: 'verified', problems: [{ actual: 1, constraint: { policy: 'rush' } }],
      proposal: { overrides: { load: 2, dock: 2 }, rollback: [
        { param: 'load', problems: null, blocked: ['dock requires load'] },
        { param: 'dock', problems: [{ actual: 1, status: 'fail' }], blocked: [] },
      ] }, holdout: { seeds: [3], candidates: [{ constraintsPassed: true }] } });
  });

  it('does not pick a runner-up that would have passed after seeing the holdout failure', () => {
    const demand = (state: number, capacity: number) => capacity - Number(state === -3);
    const result = runBalanceRecommendation({ ...trial, space: [{ param: 'load', values: [2, 3] }],
      applyAction: (state, _action, p) => demand(state, Number(p.load)),
    });
    expect(result).toMatchObject({ status: 'holdout-failed', feasibleCount: 2,
      proposal: { overrides: { load: 2 } }, holdout: { candidates: [{ constraints: [
        { status: 'fail', actual: 1 }, { status: 'pass' },
      ] }] } });
    expect(() => runBalanceRecommendation({ ...trial, holdoutSeeds: [2] })).toThrow('distinct');
  });

  it('distinguishes missing observations, already healthy play, invalid episodes and infeasibility', () => {
    const missing = runBalanceRecommendation({ ...trial, metrics: [{ id: 'units', extract: () => null }] });
    expect(missing).toMatchObject({ status: 'insufficient-baseline', proposal: null, holdout: null });
    const healthy = runBalanceRecommendation({ ...trial, baseOverrides: { load: 2, dock: 2 } });
    expect(healthy).toMatchObject({ status: 'baseline-passed', proposal: null });
    const blocked = runBalanceRecommendation({ ...trial, space: [{ param: 'load', values: [2, 3] }] });
    expect(blocked).toMatchObject({ status: 'no-candidate', holdout: null,
      infeasibilityDiagnosis: { constraintRanking: expect.arrayContaining([expect.objectContaining({ violationCount: 2 })]) } });
    const invalid = runBalanceRecommendation({ ...trial, detectAnomaly: state => state === 2 ? 'limit exceeded' : null });
    expect(invalid).toMatchObject({ status: 'no-candidate', proposal: null });
    const short = runBalanceRecommendation({ ...trial, holdoutSeeds: [9],
      metrics: [{ id: 'units', extract: (n, _steps, history) => history[0] === -9 ? null : n }] });
    expect(short).toMatchObject({ status: 'insufficient-holdout', holdout: { candidates: [{ constraintsPassed: false }] } });
  });

  it('keeps suspected invalid trajectories out even with the adaptive strategy and no explicit anomaly constraint', () => {
    const result = runBalanceRecommendation({ ...trial, strategy: 'adaptive',
      space: [{ param: 'load', values: [2] }, { param: 'dock', values: [2] }], budget: 1,
      detectAnomaly: state => state === -3 ? 'corrupt arrival' : null,
    });
    expect(result).toMatchObject({ status: 'invalid-holdout', holdout: { base: { invalidStateCount: 1 } } });
    const blocked = runBalanceRecommendation({ ...trial, detectAnomaly: state => state === 1 ? 'bad baseline' : null });
    expect(blocked).toMatchObject({ status: 'invalid-baseline', proposal: null, holdout: null });
  });

  it('uses the Pareto front, preferring fewer modifications over equally productive alternatives', () => {
    const result = runBalanceRecommendation({ ...trial, objectives: [{ metric: 'units', direction: 'max' }],
      space: [{ param: 'load', values: [2, 3] }, { param: 'dock', values: [2, 1] }],
      applyAction: (_s, _a, p) => Number(p.load),
    });
    expect(result).toMatchObject({ status: 'verified', feasibleCount: 4 });
    expect(result.proposal?.overrides).toEqual({ load: 3 });
    const sparse = runBalanceRecommendation({ ...trial, metrics: [...trial.metrics,
      { id: 'bonus', extract: (s, _steps, history) => history[0] === -1 ? null : s }],
      objectives: [{ metric: 'bonus', direction: 'max' }],
    });
    expect(sparse).toMatchObject({ status: 'uncovered-objectives', proposal: null });
  });

  it('reports both opening policies using actual shop rules from CLI and MCP, including a blocked price', async () => {
    const cli = await runCli(['sim', 'recommend', '--experiment', file], dispatcher);
    const rpc = createGameMcpServer(dispatcher).handleRequest({ jsonrpc: '2.0', method: 'tools/call', id: 1,
      params: { name: 'game_recommend', arguments: { experiment } } });
    const data = { base: { constraintsPassed: false }, rejectedInvalid: [{ overrides: { 'shop.ember-flask.cost': 14 } }],
      proposal: { constraints: expect.arrayContaining([expect.objectContaining({ actual: 2, status: 'pass' })]) },
      holdout: { seeds: experiment.seeds.holdout, policies: ['merchant-first', 'engineer-first'] } };
    expect(cli.response).toMatchObject({ ok: true, data });
    expect(rpc.result).toMatchObject({ structuredContent: { ok: true, data: cli.response!.data } });
    const original = dispatcher.dispatch({ command: 'sim.run', experiment });
    expect(original.data).toMatchObject({ base: { constraintsPassed: false,
      byPolicy: { 'engineer-first': { metrics: { firstFlaskTurn: { stats: { mean: 2.6 } } } } } } });
  });

  it('rejects tuning on holdout, overlapping splits and plans without a design target', () => {
    for (const request of [
      { experiment, split: 'holdout' }, { experiment: { ...experiment, seeds: [1, 2] } },
      { experiment: { ...experiment, seeds: { tuning: [1], holdout: [1] } } },
      { experiment: { ...experiment, constraints: [{ metric: 'invalidStateCount', op: 'equals', value: 0 }] } },
      { experiment: { ...experiment, candidates: [{ id: 'extra', overrides: {} }] } },
    ]) expect(dispatcher.dispatch({ command: 'sim.recommend', ...request })).toMatchObject({ ok: false, error: { code: 'INVALID_PLAN' } });
  });
});
