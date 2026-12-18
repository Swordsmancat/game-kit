import { describe, expect, it } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters } from '@game-kit/game-cli';
import {
  analyzeArchetypeEnvelopes,
  analyzePacingCurve,
  analyzeSynergyLift,
  createHumanizedPolicy,
  parseBalanceExperiment,
  runEpisode,
  type BalancePolicy,
} from '@game-kit/sim-tools';

describe('Ceiling Engine diagnostics (Stage 2)', () => {
  it('supports turn-based Softmax and Gaussian evaluation noise in createHumanizedPolicy', () => {
    const base: BalancePolicy<number, string> = {
      id: 'greedy',
      decideAction: (s) => (s >= 8 ? null : 'best'),
    };
    const soft = createHumanizedPolicy(base, {
      id: 'softmax-bot',
      softmaxTemperature: 2,
      evalNoiseStdDev: 0.5,
      scoreActions: () => [
        { action: 'best', score: 5 },
        { action: 'mid', score: 4 },
        { action: 'weak', score: 1 },
      ],
    });
    const opts = {
      maxStepsPerRun: 12,
      createInitialState: () => 0,
      applyAction: (s: number) => s + 1,
      isTerminal: (s: number) => s >= 8,
    };
    const r1 = runEpisode(opts, soft, 77);
    const r2 = runEpisode(opts, soft, 77);
    expect(r1.inputs).toEqual(r2.inputs);
    const counts = new Map<string, number>();
    for (let seed = 1; seed <= 40; seed += 1) {
      const ep = runEpisode(opts, soft, seed);
      for (const act of ep.inputs) counts.set(act, (counts.get(act) ?? 0) + 1);
    }
    expect((counts.get('best') ?? 0)).toBeGreaterThan(counts.get('weak') ?? 0);
    expect((counts.get('mid') ?? 0)).toBeGreaterThan(0);
  });

  it('computes normalized progressBucket pacing curves and detects flatline vs cliff', () => {
    interface State { step: number; pressure: number; output: number }
    const flatReport = analyzePacingCurve<State, 'tick'>({
      seeds: [1, 2, 3],
      maxStepsPerRun: 10,
      policies: [{ id: 'p', decideAction: (s) => (s.step >= 5 ? null : 'tick') }],
      createInitialState: () => ({ step: 0, pressure: 0.5, output: 10 }),
      applyAction: (s) => ({ step: s.step + 1, pressure: 0.5, output: s.output + 2 }),
      isTerminal: (s) => s.step >= 5,
      extractPressure: (s) => s.pressure,
      extractOutput: (s) => s.output,
    });
    expect(flatReport.advisoryOnly).toBe(true);
    expect(flatReport.buckets).toHaveLength(5);
    expect(flatReport.flatlineDetected).toBe(true);
    expect(flatReport.lateCliffDetected).toBe(false);

    const cliffReport = analyzePacingCurve<State, 'tick'>({
      seeds: [1, 2, 3],
      maxStepsPerRun: 10,
      policies: [{ id: 'p', decideAction: (s) => (s.step >= 5 ? null : 'tick') }],
      createInitialState: () => ({ step: 0, pressure: 0.1, output: 5 }),
      applyAction: (s) => ({
        step: s.step + 1,
        pressure: s.step >= 4 ? 0.95 : 0.1,
        output: s.output + 5,
      }),
      isTerminal: (s) => s.step >= 5,
      extractPressure: (s) => s.pressure,
      extractOutput: (s) => s.output,
    });
    expect(cliffReport.flatlineDetected).toBe(false);
    expect(cliffReport.lateCliffDetected).toBe(true);
  });

  it('computes simulation-driven marginal tag impact and co-occurrence synergy lift', () => {
    interface State { done: boolean; tags: string[]; score: number; win: boolean }
    const report = analyzeSynergyLift<State, 'finish'>({
      seeds: [0, 1, 2, 3, 4, 5, 6, 7],
      maxStepsPerRun: 4,
      policies: [{ id: 'p', decideAction: (s) => (s.done ? null : 'finish') }],
      createInitialState: (seed) => {
        // seeds 0,1: A only (score 20); 2,3: B only (score 20); 4,5: A+B synergy (score 80, win); 6,7: filler C (score 20)
        if (seed < 2) return { done: false, tags: ['A'], score: 20, win: false };
        if (seed < 4) return { done: false, tags: ['B'], score: 20, win: false };
        if (seed < 6) return { done: false, tags: ['A', 'B'], score: 80, win: true };
        return { done: false, tags: ['C'], score: 20, win: false };
      },
      applyAction: (s) => ({ ...s, done: true }),
      isTerminal: (s) => s.done,
      extractTags: (s) => s.tags,
      extractScore: (s) => s.score,
      isWin: (s) => s.win,
      minCoOccurrenceRuns: 2,
    });
    expect(report.advisoryOnly).toBe(true);
    expect(report.synergyPairs.length).toBeGreaterThan(0);
    const ab = report.synergyPairs.find((p) => p.pair[0] === 'A' && p.pair[1] === 'B');
    expect(ab).toBeDefined();
    expect(ab!.liftWinRate).toBeCloseTo(0.5, 5);
    expect(ab!.liftScoreMean).toBeCloseTo(30, 5);
  });

  it('evaluates stratified baseline vs highroll archetype envelopes and validates plan schema', () => {
    const parsed = parseBalanceExperiment({
      game: 'p1-2d-outpost',
      policies: ['merchant-first'],
      seeds: [101, 202],
      metrics: ['finalScore'],
      archetypeEnvelopes: {
        merchant: { tier: 'baseline', targetFormedWinRate: [0.45, 0.65], maxGlobalExpectedWinRate: 0.6 },
        alchemist: { tier: 'highroll', targetFormedWinRate: [0.7, 0.95], maxGlobalExpectedWinRate: 0.55 },
      },
    });
    expect(parsed.ok).toBe(true);

    const invalid = parseBalanceExperiment({
      game: 'p1-2d-outpost',
      policies: ['merchant-first'],
      seeds: [101],
      metrics: ['finalScore'],
      archetypeEnvelopes: {
        bad: { tier: 'baseline', targetFormedWinRate: [0.8, 0.3], maxGlobalExpectedWinRate: 0.5 },
      },
    });
    expect(invalid.ok).toBe(false);

    interface State { done: boolean; arch: string; win: boolean }
    const envReport = analyzeArchetypeEnvelopes<State, 'go'>({
      seeds: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
      maxStepsPerRun: 2,
      policies: [{ id: 'p', decideAction: (s) => (s.done ? null : 'go') }],
      createInitialState: (seed) => ({
        done: false,
        arch: seed < 2 ? 'highroll' : 'baseline',
        win: seed < 2 ? true : seed % 2 === 0,
      }),
      applyAction: (s) => ({ ...s, done: true }),
      isTerminal: (s) => s.done,
      classifyArchetype: (s) => s.arch,
      isWin: (s) => s.win,
      envelopes: {
        baseline: { tier: 'baseline', targetFormedWinRate: [0.4, 0.6], maxGlobalExpectedWinRate: 0.55 },
        highroll: { tier: 'highroll', targetFormedWinRate: [0.8, 1.0], maxGlobalExpectedWinRate: 0.3 },
      },
    });
    expect(envReport.advisoryOnly).toBe(true);
    const hr = envReport.entries.find((e) => e.archetype === 'highroll')!;
    expect(hr.formationRate).toBeCloseTo(0.2, 5);
    expect(hr.formedWinRate).toBeCloseTo(1.0, 5);
    expect(hr.globalExpectedWinRate).toBeCloseTo(0.2, 5);
    expect(hr.withinTargetBand).toBe(true);
    expect(hr.withinGlobalCap).toBe(true);
  });

  it('runs pacing-curve, synergy-lift, archetype-envelopes, and audit advisoryDiagnostics via game-cli on p1-2d-outpost', () => {
    const dispatcher = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
    const experiment = {
      game: 'p1-2d-outpost',
      policies: ['merchant-first', 'softmax-merchant', 'naive-bot'],
      seeds: [101, 202, 303, 404],
      metrics: ['finalScore', 'finalGold'],
      archetypeEnvelopes: {
        merchant: { tier: 'baseline' as const, targetFormedWinRate: [0.4, 1.0] as const, maxGlobalExpectedWinRate: 0.8 },
        engineer: { tier: 'baseline' as const, targetFormedWinRate: [0.4, 1.0] as const, maxGlobalExpectedWinRate: 0.8 },
      },
    };

    const isAdvisory = (value: unknown): boolean =>
      typeof value === 'object' && value !== null && 'advisoryOnly' in value && value.advisoryOnly === true;

    const pacingRes = dispatcher.dispatch({ command: 'analyze', analyzer: 'pacing-curve', experiment });
    expect(pacingRes.ok).toBe(true);
    expect(isAdvisory(pacingRes.data)).toBe(true);

    const synergyRes = dispatcher.dispatch({ command: 'analyze', analyzer: 'synergy-lift', experiment });
    expect(synergyRes.ok).toBe(true);
    expect(isAdvisory(synergyRes.data)).toBe(true);

    const envRes = dispatcher.dispatch({ command: 'analyze', analyzer: 'archetype-envelopes', experiment });
    expect(envRes.ok).toBe(true);
    expect(isAdvisory(envRes.data)).toBe(true);

    const auditRes = dispatcher.dispatch({ command: 'audit', experiment });
    expect(auditRes.ok).toBe(true);
    expect(auditRes.data && typeof auditRes.data === 'object' && 'advisoryDiagnostics' in auditRes.data).toBe(true);
    const auditData = auditRes.data;
    if (auditData && typeof auditData === 'object' && 'advisoryDiagnostics' in auditData) {
      const adv = auditData.advisoryDiagnostics;
      expect(adv && typeof adv === 'object' && 'pacingCurve' in adv && adv.pacingCurve).toBeTruthy();
      expect(adv && typeof adv === 'object' && 'synergyLift' in adv && adv.synergyLift).toBeTruthy();
      expect(adv && typeof adv === 'object' && 'archetypeEnvelopes' in adv && adv.archetypeEnvelopes).toBeTruthy();
    }
  });
});
