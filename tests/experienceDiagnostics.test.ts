import { describe, expect, it } from 'vitest';
import {
  analyzeBuildDivergence,
  analyzeClimaxBurst,
  analyzeEconomyTension,
  analyzeFeedbackPacing,
  analyzeMechanicBypass,
  analyzeLazyWinProbe,
  analyzeProgressionCurve,
  analyzeSignatureMoments,
  decidePivotOrPolish,
} from '@game-kit/sim-tools';
import { createSessionManager, type GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { runAuditCommand } from '@game-kit/game-cli/audit';

describe('experiential diagnostics & audit integration', () => {
  it('flags SIGNATURE_NO_IMPACT and SIGNATURE_TOO_LATE when realizations lack impact or happen at the very end', () => {
    const noImpact = analyzeSignatureMoments({
      observations: [
        { id: 'blast', kind: 'payoff', seed: 1, runDurationMs: 30_000, attempted: true, completed: true, firstCompletedAtMs: 8000, alteredState: false },
        { id: 'blast', kind: 'payoff', seed: 2, runDurationMs: 30_000, attempted: true, completed: true, firstCompletedAtMs: 9000, alteredState: false },
      ],
    });
    expect(noImpact.status).toBe('fail');
    expect(noImpact.findings.map((f) => f.code)).toContain('SIGNATURE_NO_IMPACT');

    const tooLate = analyzeSignatureMoments({
      observations: [
        { id: 'mirror-break', kind: 'payoff', seed: 1, runDurationMs: 41_880, attempted: true, completed: true, firstCompletedAtMs: 37_880, alteredState: true },
      ],
    });
    expect(tooLate.status).toBe('fail');
    expect(tooLate.findings.map((f) => f.code)).toContain('SIGNATURE_TOO_LATE');
  });

  it('flags FEEDBACK_DROUGHT when consecutive non-impact steps exceed threshold (V3.2 kite pattern)', () => {
    const report = analyzeFeedbackPacing({
      runs: [{
        seed: 0,
        won: false,
        durationMs: 15_000,
        totalSteps: 15,
        events: [
          ...Array.from({ length: 15 }, (_, stepIndex) => ({ tier: 'input_ack' as const, atMs: stepIndex * 1000, stepIndex })),
          { tier: 'state_impact', atMs: 4000, stepIndex: 4 },
          { tier: 'state_impact', atMs: 10000, stepIndex: 10 },
        ],
      }],
      maxImpactGapSteps: 4,
    });
    expect(report.status).toBe('fail');
    expect(report.maxImpactGapSteps).toBe(5);
    expect(report.findings.map((f) => f.code)).toContain('FEEDBACK_DROUGHT');
  });

  it('respects allowAlternateVictory by downgrading BYPASSABLE_CORE to warn', () => {
    const report = analyzeMechanicBypass({
      mechanicId: 'optional-parry',
      normal: [{ seed: 1, won: true, metric: 100 }],
      ignore: [{ seed: 1, won: true, metric: 95 }],
      allowAlternateVictory: true,
    });
    expect(report.status).toBe('warn');
    expect(report.findings[0]?.severity).toBe('warn');
  });

  it('enforces Pivot-or-Polish triage so unfun cores forbid micro-tuning', () => {
    const pivot = decidePivotOrPolish({
      executionDefects: [],
      playerUnderstood: true,
      playerSucceeded: true,
      playerFoundFun: false,
      playerWantsNextIdea: false,
      motionReadable: true,
    });
    expect(pivot.action).toBe('pivot');
    expect(pivot.forbidMicroTuning).toBe(true);

    const polish = decidePivotOrPolish({
      executionDefects: ['INSUFFICIENT_REACTION_WINDOW', 'SIGNATURE_NEVER_REALIZED'],
      playerUnderstood: true,
      playerSucceeded: false,
      playerFoundFun: false,
      playerWantsNextIdea: null,
      motionReadable: false,
    });
    expect(polish.action).toBe('polish');
    expect(polish.forbidMicroTuning).toBe(false);

    const advance = decidePivotOrPolish({
      executionDefects: [],
      playerUnderstood: true,
      playerSucceeded: true,
      playerFoundFun: true,
      playerWantsNextIdea: true,
      motionReadable: true,
    });
    expect(advance.action).toBe('advance');

    const failedUnfun = decidePivotOrPolish({
      executionDefects: [],
      playerUnderstood: true,
      playerSucceeded: false,
      playerFoundFun: false,
      playerWantsNextIdea: null,
      motionReadable: true,
    });
    expect(failedUnfun.action).toBe('needs_playtest');

    const satisfiedEnding = decidePivotOrPolish({
      executionDefects: [],
      playerUnderstood: true,
      playerSucceeded: true,
      playerFoundFun: true,
      playerWantsNextIdea: true,
      continuationState: 'satisfied_ending',
      motionReadable: true,
    });
    expect(satisfiedEnding.action).toBe('advance');

    const enjoyingResult = decidePivotOrPolish({
      executionDefects: [],
      playerUnderstood: true,
      playerSucceeded: true,
      playerFoundFun: true,
      playerWantsNextIdea: true,
      continuationState: 'enjoying_result',
      motionReadable: true,
    });
    expect(enjoyingResult.action).toBe('advance');
  });

  it('preserves negative reports, liked losses and ambiguous endings independently of structural risks', () => {
    const liked = { executionDefects: [], playerUnderstood: true, playerSucceeded: true, playerFoundFun: true,
      playerWantsNextIdea: false, motionReadable: true };
    expect(decidePivotOrPolish(liked)).toMatchObject({ action: 'advance', continuation: 'unknown' });
    expect(decidePivotOrPolish({ ...liked, playerSucceeded: false }).action).toBe('advance');
    expect(decidePivotOrPolish({ ...liked, requireExploration: true }).action).toBe('needs_playtest');
    expect(decidePivotOrPolish({ ...liked, continuationState: 'uninterested' }).action).toBe('advance');
    expect(decidePivotOrPolish({ ...liked, playerFoundFun: null, executionDefects: ['DECORATIVE_RULE'] }))
      .toMatchObject({ action: 'needs_playtest', reportedFun: null });
    expect(decidePivotOrPolish({ ...liked, executionDefects: ['FEEDBACK_DROUGHT'] }).action).toBe('polish');
    for (const feedbackScope of ['not_reached', 'whole_game', 'unknown'] as const) {
      expect(decidePivotOrPolish({ ...liked, feedbackScope, playerFoundFun: false }))
        .toMatchObject({ action: 'needs_playtest', reportedFun: false });
    }
    for (const playerSucceeded of [false, true]) for (const motionReadable of [null, true, false]) {
      const result = decidePivotOrPolish({ ...liked, playerSucceeded, motionReadable, playerFoundFun: false });
      expect(result.action).toBe(motionReadable === false ? 'polish' : playerSucceeded && motionReadable ? 'pivot' : 'needs_playtest');
    }
  });

  it('does not count prebuilt or earned automatic wins as opening bypasses', () => {
    const win = { strategyId: 'idle', seed: 4, won: true, progressRatio: 1 };
    const later = [{ ...win, start: 'prebuilt' as const }, { ...win, start: 'after_investment' as const }];
    expect(analyzeLazyWinProbe({ runs: later })).toMatchObject({ status: 'uncovered', laterRuns: later });
    expect(analyzeLazyWinProbe({ runs: [win, ...later] })).toMatchObject({ status: 'fail', summaries: [{ wins: 1 }] });
    expect(analyzeLazyWinProbe({ minDistinctStrategies: 1, runs: [{ ...win, won: false, progressRatio: 0 }, ...later] }).status).toBe('pass');
  });

  it('only gates a declared climax dimension and leaves absent measurements uncovered', () => {
    const samples = [{ id: 'clear', seed: 1, baselineOutput: 2, climaxOutput: 2, cascadeDepth: 4 }];
    expect(analyzeClimaxBurst({ samples, required: ['cascade'] })).toMatchObject({ status: 'warn', gateStatus: 'pass' });
    expect(analyzeClimaxBurst({ samples, required: ['burst'] }).gateStatus).toBe('fail');
    expect(analyzeClimaxBurst({ samples, required: ['setup'] }).gateStatus).toBe('uncovered');
    expect(analyzeClimaxBurst({ samples: [], required: true }).gateStatus).toBe('uncovered');
    expect(analyzeClimaxBurst({ samples: [{ ...samples[0]!, baselineOutput: 0 }], required: ['burst'] }).gateStatus).toBe('uncovered');
  });

  it('runs adapter.runExperienceProbe inside game-kit audit even for Phase 1 policy-free toy slices', () => {
    const makeAdapter = (decorative: boolean): GameAdapter<{ step: number }, { kind: 'step' }> => ({
      id: decorative ? 'toy-broken' : 'toy-healthy',
      title: 'Toy Slice',
      gameVersion: '0.1.0',
      contentVersion: '0.1.0',
      modes: ['headless'],
      defaultScenario: 'default',
      scenarios: [{ id: 'default', description: 'default', origin: 'gameplay', defaultSeed: 1, createInitialState: () => ({ step: 0 }) }],
      actions: [{ kind: 'step', description: 'step', example: { kind: 'step' } }],
      parameters: { version: '1', parameters: [] },
      policies: [],
      metrics: [],
      applyAction: (s) => ({ state: { step: s.step + 1 }, events: [] }),
      summarizeState: (s) => ({ step: s.step }),
      extractCheckpoint: (s) => ({ step: s.step }),
      runExperienceProbe: () => ({
        mechanicBypass: [{
          mechanicId: 'bridge',
          normal: [{ seed: 1, won: true, metric: 1, stateFingerprint: 'same' }],
          ablation: [{ seed: 1, won: decorative ? true : false, metric: decorative ? 1 : 0, stateFingerprint: decorative ? 'same' : 'diff' }],
        }],
      }),
    });

    const mgr = createSessionManager();
    mgr.registerAdapter(makeAdapter(true));
    mgr.registerAdapter(makeAdapter(false));

    const samples = [{ id: 'quiet', seed: 1, baselineOutput: 1, climaxOutput: 1, cascadeDepth: 1 }];
    for (const required of [true, false]) {
      const game = required ? 'required-burst' : 'ordinary-ending';
      mgr.registerAdapter({ ...makeAdapter(false), id: game, runExperienceProbe: () => ({
        climaxBurst: { samples, required }, diagnosticOnly: ['progressionCurve'],
        progressionCurve: { totalTreeNodes: 1, runs: [{ run: 1, won: true, progress: 1, earned: 1, upgradesBought: 10 }] },
      }) });
      const res = runAuditCommand(mgr, { game }, game);
      expect(res.ok).toBe(!required);
      if (!required) {
        expect(res.data).not.toHaveProperty('gateStatuses.experience');
        expect(res.data).toMatchObject({ experienceDiagnostics: { coverage: { advisory: ['progressionCurve', 'climaxBurst'] } } });
      }
    }
    const brokenRes = runAuditCommand(mgr, { game: 'toy-broken' }, 'req-broken');
    expect(brokenRes.ok).toBe(false);
    expect((brokenRes.data as { gateStatuses: { experience: string } }).gateStatuses.experience).toBe('fail');

    const healthyRes = runAuditCommand(mgr, { game: 'toy-healthy' }, 'req-healthy');
    expect(healthyRes.ok).toBe(true);
    expect((healthyRes.data as { gateStatuses: { experience: string } }).gateStatuses.experience).toBe('pass');
  });

  it('catches progression buyouts, timid climaxes, and single-loop layout indifference', () => {
    const progFail = analyzeProgressionCurve({
      totalTreeNodes: 8,
      runs: [
        { run: 1, won: true, progress: 40, earned: 500, upgradesBought: 10, unlockedNodes: 8 },
      ],
    });
    expect(progFail.status).toBe('fail');
    expect(progFail.findings.map((f) => f.code)).toEqual(
      expect.arrayContaining(['TRIVIAL_RUN1_CLEAR', 'SHOP_BUYOUT_COLLAPSE']),
    );

    const burstFail = analyzeClimaxBurst({
      samples: [{ id: 'vent', seed: 1, baselineOutput: 12, climaxOutput: 19, cascadeDepth: 1, setupCount: 0 }],
      required: true,
    });
    expect(burstFail.enforced).toBe(true);
    expect(burstFail.status).toBe('fail');
    expect(burstFail.findings.map((f) => f.code)).toEqual(
      expect.arrayContaining(['TIMID_CLIMAX_PAYOFF', 'NO_SETUP_PAYOFF_CASCADE']),
    );

    const burstDiagnostic = analyzeClimaxBurst({
      samples: [{ id: 'vent', seed: 1, baselineOutput: 12, climaxOutput: 19, cascadeDepth: 1, setupCount: 0 }],
    });
    expect(burstDiagnostic.enforced).toBe(false);
    expect(burstDiagnostic.status).toBe('warn');
    expect(burstDiagnostic.findings.every((finding) => finding.severity === 'warn')).toBe(true);

    const divFail = analyzeBuildDivergence({
      observations: [
        { archetypeId: 'only-loop', seed: 1, won: true, metric: 100 },
        { archetypeId: 'weak-alt', seed: 1, won: false, metric: 40 },
        { archetypeId: 'sloppy', isSloppyControl: true, seed: 1, won: true, metric: 90 },
      ],
    });
    expect(divFail.status).toBe('fail');
    expect(divFail.findings.map((f) => f.code)).toEqual(
      expect.arrayContaining(['SINGLE_DOMINANT_BUILD', 'LAYOUT_INDIFFERENCE']),
    );

    const econFail = analyzeEconomyTension({
      intendedRuns: [
        { seed: 1, won: true, totalEarned: 2500, totalSpent: 840, endUnspent: 1660, minHealthRatio: 1.0, meanThreatDepth: 0.35 },
      ],
      underbuiltControl: [
        { seed: 1, won: true, totalEarned: 2400, totalSpent: 360, endUnspent: 2040, progressRatio: 1, minHealthRatio: 1.0 },
      ],
    });
    expect(econFail.status).toBe('fail');
    expect(econFail.findings.map((f) => f.code)).toEqual(
      expect.arrayContaining(['OVERFUNDED_ECONOMY', 'UNDERBUILT_STOMP', 'ZERO_PRESSURE_CRUISE']),
    );
  });
});
