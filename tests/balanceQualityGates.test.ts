import { describe, expect, it } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters } from '@game-kit/game-cli';
import { createGameMcpServer } from '@game-kit/game-mcp';
import {
  analyzeActionEntropy,
  analyzeSkillGap,
  analyzeTension,
  createHumanizedPolicy,
  runConstrainedSearch,
  runEpisode,
  runPairedComparison,
  sampleGaussian,
  spearmanCorrelation,
  type BalanceExperimentOptions,
  type BalancePolicy,
} from '@game-kit/sim-tools';
import { Rng } from '@game-kit/core';

describe('P0-1 playfeel telemetry, HumanizedPolicy & infeasibility diagnosis', () => {
  it('wraps policies with deterministic delay, mistake noise, and APM throttling', () => {
    const base: BalancePolicy<number, string> = {
      id: 'always-a',
      decideAction: (state) => (state >= 5 ? null : 'A'),
    };
    const humanized = createHumanizedPolicy(base, {
      delaySteps: 2,
      mistakeRate: 0.5,
      minActionIntervalSteps: 2,
      idleAction: () => 'WAIT',
      listAlternatives: () => ['A', 'B', 'C'],
    });
    const opts = {
      maxStepsPerRun: 6,
      createInitialState: () => 0,
      applyAction: (s: number) => s + 1,
      isTerminal: (s: number) => s >= 5,
    };
    const run1 = runEpisode(opts, humanized, 42);
    const run2 = runEpisode(opts, humanized, 42);
    expect(run1.inputs).toEqual(run2.inputs);
    expect(run1.inputs[0]).toBe('WAIT');
    expect(run1.inputs[1]).toBe('WAIT');
    expect(sampleGaussian(new Rng(7), 10, 0)).toBe(10);
    expect(Number.isFinite(sampleGaussian(new Rng(7), 0, 1))).toBe(true);
  });

  it('detects degenerate low-entropy spam vs diverse action play', () => {
    const spamPolicy: BalancePolicy<number, { kind: string }> = {
      id: 'spam',
      decideAction: (s) => (s >= 6 ? null : { kind: 'slash' }),
    };
    const diversePolicy: BalancePolicy<number, { kind: string }> = {
      id: 'diverse',
      decideAction: (s) => (s >= 6 ? null : { kind: ['slash', 'dash', 'block'][s % 3]! }),
    };
    const baseOpts = {
      seeds: [1, 2, 3],
      maxStepsPerRun: 10,
      createInitialState: () => 0,
      applyAction: (s: number) => s + 1,
      isTerminal: (s: number) => s >= 6,
    };
    const spamReport = analyzeActionEntropy({ ...baseOpts, policies: [spamPolicy] });
    expect(spamReport.status).toBe('warn');
    expect(spamReport.shannonEntropy).toBe(0);
    expect(spamReport.topActionShare).toBe(1);

    const diverseReport = analyzeActionEntropy({ ...baseOpts, policies: [diversePolicy] });
    expect(diverseReport.status).toBe('pass');
    expect(diverseReport.distinctActions).toBe(3);
    expect(diverseReport.normalizedEntropy).toBeCloseTo(1, 5);
  });

  it('measures paired skill-gap and flags shallow/inverted or excessive fairness gaps', () => {
    const exp: BalanceExperimentOptions<number, number> = {
      gameVersion: '1',
      contentVersion: '1',
      seeds: [1, 2, 3, 4],
      maxStepsPerRun: 2,
      candidates: [],
      policies: [
        { id: 'naive', decideAction: () => 10 },
        { id: 'skilled', decideAction: () => 15 },
        { id: 'superhuman', decideAction: () => 40 },
      ],
      createInitialState: (seed) => seed,
      applyAction: (s, a) => s + a,
      isTerminal: (s) => s >= 10,
      metrics: [{ id: 'score', higherIsBetter: true, extract: (s) => s }],
    };
    const paired = runPairedComparison(exp);
    const healthy = analyzeSkillGap(paired, {
      metric: 'score',
      baselinePolicy: 'naive',
      targetPolicy: 'skilled',
      minGapRatio: 0.1,
      maxGapRatio: 1.0,
    });
    expect(healthy.status).toBe('pass');
    expect(healthy.classification).toBe('healthy');

    const inverted = analyzeSkillGap(paired, {
      metric: 'score',
      baselinePolicy: 'skilled',
      targetPolicy: 'naive',
    });
    expect(inverted.status).toBe('warn');
    expect(inverted.classification).toBe('shallow_or_inverted');

    const excessive = analyzeSkillGap(paired, {
      metric: 'score',
      baselinePolicy: 'naive',
      targetPolicy: 'superhuman',
      maxGapRatio: 1.0,
    });
    expect(excessive.status).toBe('warn');
    expect(excessive.classification).toBe('excessive_gap');
  });

  it('tracks tension close-calls and resource trajectory reversals', () => {
    type State = { step: number; hp: number };
    const trajectory = [100, 60, 20, 50, 25, 45];
    const report = analyzeTension<State, number>({
      seeds: [1, 2],
      maxStepsPerRun: 10,
      policies: [{ id: 'rollercoaster', decideAction: (s) => (s.step >= trajectory.length - 1 ? null : 1) }],
      createInitialState: () => ({ step: 0, hp: trajectory[0]! }),
      applyAction: (s) => ({ step: s.step + 1, hp: trajectory[s.step + 1]! }),
      isTerminal: (s) => s.step >= trajectory.length - 1,
      resource: 'hp',
      extractResource: (s) => s.hp,
      lowThresholdRatio: 0.3,
      minCloseCallRatioWarn: 0.2,
      maxCloseCallRatioWarn: 1.0,
    });
    expect(report.status).toBe('pass');
    expect(report.closeCallRatio).toBe(1);
    expect(report.minRatioStats.min).toBeCloseTo(0.2, 5);
    expect(report.meanReversalsPerRun).toBe(3);
  });

  it('computes Spearman correlations, conflict pairs, and boundary hits on infeasible search', () => {
    expect(spearmanCorrelation([1, 2, 3, 4], [10, 20, 30, 40])).toBeCloseTo(1, 5);
    expect(spearmanCorrelation([1, 2, 3, 4], [40, 30, 20, 10])).toBeCloseTo(-1, 5);

    // Constraint conflict: higher x increases metricA (reducing A violation) but increases metricB (worsening B violation).
    const search = runConstrainedSearch<number, number>({
      gameVersion: '1',
      contentVersion: '1',
      seeds: [1, 2],
      maxStepsPerRun: 1,
      policies: [{ id: 'p', decideAction: () => 0 }],
      createInitialState: (_seed, overrides) => Number(overrides.x ?? 0),
      applyAction: (s) => s,
      isTerminal: () => true,
      metrics: [
        { id: 'metricA', extract: (s) => s },
        { id: 'metricB', extract: (s) => s },
      ],
      constraints: [
        { metric: 'metricA', op: 'gte', value: 100 },
        { metric: 'metricB', op: 'lte', value: 0 },
      ],
      space: [{ param: 'x', values: [10, 20, 30, 40, 50, 60] }],
      objectives: [{ metric: 'metricA', direction: 'max' }],
      budget: 6,
    });
    expect(search.feasibleCount).toBe(0);
    expect(search.infeasibilityDiagnosis).not.toBeNull();
    const diag = search.infeasibilityDiagnosis!;
    expect(diag.constraintRanking.length).toBe(2);
    expect(diag.conflictPairs.length).toBe(1);
    expect(diag.conflictPairs[0]!.spearmanCorrelation).toBeLessThanOrEqual(-0.9);
    expect(diag.parameterCorrelations.some((p) => p.param === 'x' && (p.spearmanCorrelation ?? 0) < -0.9)).toBe(true);
  });

  it('wires action-entropy, skill-gap, tension, and humanized-merchant through CLI and MCP on p1-2d-outpost', () => {
    const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
    const mcp = createGameMcpServer(cli);
    const experiment = {
      game: 'p1-2d-outpost',
      policies: ['naive-bot', 'humanized-merchant', 'merchant-first'],
      seeds: [101, 202, 303],
      metrics: ['finalScore', 'finalGold'],
    };

    const entropy = cli.dispatch({ command: 'analyze', analyzer: 'action-entropy', experiment });
    expect(entropy.ok).toBe(true);
    expect(entropy.data).toMatchObject({ status: expect.any(String), totalActions: expect.any(Number) });
    if (entropy.data && typeof entropy.data === 'object' && 'distinctActions' in entropy.data) {
      expect(Number(entropy.data.distinctActions)).toBeGreaterThanOrEqual(2);
    }

    const gap = cli.dispatch({
      command: 'analyze',
      analyzer: 'skill-gap',
      experiment,
      metric: 'finalScore',
      baselinePolicy: 'naive-bot',
      targetPolicy: 'merchant-first',
    });
    expect(gap.ok).toBe(true);
    expect(gap.data).toMatchObject({ pairedCount: 3, baselinePolicy: 'naive-bot', targetPolicy: 'merchant-first' });

    const tension = cli.dispatch({
      command: 'analyze',
      analyzer: 'tension',
      experiment,
      field: 'hull',
      lowThreshold: 0.5,
    });
    expect(tension.ok).toBe(true);
    expect(tension.data).toMatchObject({ resource: 'hull', lowThresholdRatio: 0.5 });

    const rpc = mcp.handleRequest({
      jsonrpc: '2.0',
      id: 'p0-1',
      method: 'tools/call',
      params: {
        name: 'game_validate',
        arguments: {
          kind: 'analyze',
          analyzer: 'skill-gap',
          experiment,
          metric: 'finalScore',
          baselinePolicy: 'humanized-merchant',
          targetPolicy: 'merchant-first',
        },
      },
    });
    expect(rpc.result).toMatchObject({ isError: false });
  });
});
