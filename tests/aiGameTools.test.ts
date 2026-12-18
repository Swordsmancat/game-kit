import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  createGameCliDispatcher,
  discoverWorkspaceAdapterManifests,
  loadBuiltinGameAdapters,
  runCli,
  sendDaemonRequest,
  startLocalDaemon,
  type ExperimentSpec,
} from '@game-kit/game-cli';
import { createGameMcpServer } from '@game-kit/game-mcp';
import {
  BUILTIN_COMMANDS,
  exitCodeForResponse,
  type AvailableActionsReport,
  type ExecutionPlan,
} from '@game-kit/plugin-dev-console/pure';
import { createTuningSession } from '@game-kit/plugin-tuning/pure';
import { OUTPOST_PARAMETER_SCHEMA } from '../games/p1-2d-outpost/src/dev/adapter';

const COMPASS_EXPERIMENT: ExperimentSpec = {
  protocolVersion: 1,
  game: 'p1-2d-outpost',
  scenario: 'outpost-opening',
  base: 'default',
  candidates: [{ id: 'lower-cost', overrides: { 'shop.relic-compass.cost': 12 } }],
  policies: ['merchant-first', 'engineer-first'],
  seeds: { tuning: [101, 202, 303], holdout: [404, 505] },
  metrics: ['flaskPurchaseByTurn2', 'firstFlaskTurn', 'finalScore'],
  constraints: [{ metric: 'invalidStateCount', op: 'equals', value: 0 }],
  maxStepsPerRun: 32,
};

describe('AI Game Tools (D0-D5): Tuning, Dev Console, Balance Lab, CLI Daemon & MCP', () => {
  it('D0: enforces atomic parameter validation, effective boundaries, cached snapshots, and deterministic hash', () => {
    const tuning = createTuningSession(OUTPOST_PARAMETER_SCHEMA);
    const baseSnap = tuning.snapshot();
    // Repeated reads return the exact cached immutable snapshot & values reference
    expect(tuning.snapshot()).toBe(baseSnap);
    expect(tuning.getValues()).toBe(baseSnap.values);

    // Invalid override (out of range & cross-parameter constraint) must not mutate state
    const badRange = tuning.set({ 'shop.relic-compass.cost': 0 });
    expect(badRange.ok).toBe(false);
    expect(tuning.snapshot().hash).toBe(baseSnap.hash);

    const badConstraint = tuning.set({ 'shop.relic-compass.cost': 25, 'shop.ember-flask.cost': 20 });
    expect(badConstraint.ok).toBe(false);
    expect(badConstraint.issues.some((i) => i.code === 'CONSTRAINT_VIOLATION')).toBe(true);
    expect(tuning.snapshot().hash).toBe(baseSnap.hash);

    // nextRun boundary queues as pending until boundary advances
    const pendingRes = tuning.set({ 'shop.relic-compass.cost': 12 }, { boundary: 'immediate' });
    expect(pendingRes.ok).toBe(true);
    expect(pendingRes.pending).toEqual(['shop.relic-compass.cost']);
    expect(tuning.getValue('shop.relic-compass.cost')).toBe(15);
    expect(tuning.diff().pending).toHaveLength(1);

    const committed = tuning.advanceBoundary('nextRun');
    expect(committed).toEqual(['shop.relic-compass.cost']);
    expect(tuning.getValue('shop.relic-compass.cost')).toBe(12);
    expect(tuning.snapshot().hash).not.toBe(baseSnap.hash);

    // Reset restores base defaults and exact hash
    const resetRes = tuning.reset();
    expect(resetRes.ok).toBe(true);
    expect(tuning.snapshot().hash).toBe(baseSnap.hash);
  });

  it('D0/D4: inspects honest modes & full command registry, executes incremental plans, and writes isolated failure repros', () => {
    const artifactDir = mkdtempSync(join(tmpdir(), 'game-kit-d0-'));
    try {
      const dispatcher = createGameCliDispatcher({
        adapters: loadBuiltinGameAdapters(),
        defaultArtifactDir: artifactDir,
      });

      // 1. Self-describing inspect advertises honest modes (no unimplemented visual) and all canonical commands
      const inspected = dispatcher.dispatch({ command: 'inspect', game: 'p1-2d-outpost', requestId: 'ins-1' });
      expect(inspected.ok).toBe(true);
      expect(exitCodeForResponse(inspected)).toBe(0);
      const data = inspected.data as {
        modes: string[];
        scenarios: Array<{ id: string }>;
        commands: Array<{ id: string }>;
      };
      expect(data.modes).toEqual(['headless', 'replay']);
      expect(data.scenarios.some((s) => s.id === 'outpost-opening')).toBe(true);
      expect(data.commands.map((c) => c.id)).toEqual(BUILTIN_COMMANDS.filter(c => c.modes.some(mode => data.modes.includes(mode))).map(c => c.id));
      expect(data.commands.some(c => c.id === 'capture')).toBe(false);
      expect(data.commands.some((c) => c.id === 'query.actions')).toBe(true);
      expect(data.commands.some((c) => c.id === 'query.events')).toBe(true);
      expect(data.commands.some((c) => c.id === 'sim.run')).toBe(true);
      expect(data.commands.some((c) => c.id === 'analyze')).toBe(true);

      // 2. Normal passing plan returns incremental diff WITHOUT bloating response with full repro
      const passRes = dispatcher.dispatch({
        command: 'execute',
        requestId: 'purchase-ok',
        game: 'p1-2d-outpost',
        plan: {
          protocolVersion: 1,
          scenario: 'outpost-opening',
          seed: 101,
          maxSteps: 8,
          steps: [
            { action: { kind: 'choose_opening', doctrine: 'merchant' } },
            { snapshot: 'before-buy' },
            { action: { kind: 'buy_item', itemId: 'relic-compass' } },
            { assert: { path: 'gold', op: 'equals', value: 25 } },
            { assert: { path: 'bag', op: 'equals', value: ['relic-compass'] } },
          ],
        },
      });
      expect(passRes.ok).toBe(true);
      expect(exitCodeForResponse(passRes)).toBe(0);
      expect((passRes.data as { repro?: unknown }).repro).toBeUndefined();

      // 3. Two independent failing calls without explicit requestId never overwrite each other's artifacts
      const failingPlan: ExecutionPlan = {
        protocolVersion: 1,
        scenario: 'outpost-opening',
        seed: 101,
        maxSteps: 8,
        steps: [
          { action: { kind: 'choose_opening', doctrine: 'merchant' } },
          { snapshot: 'before-buy' },
          { action: { kind: 'buy_item', itemId: 'relic-compass' } },
          { assert: { path: 'gold', op: 'equals', value: 25 } },
          { assert: { path: 'bag', op: 'equals', value: ['relic-compass', 'relic-compass'] } },
        ],
      };
      const fail1 = dispatcher.dispatch({ command: 'execute', game: 'p1-2d-outpost', plan: failingPlan });
      const fail2 = dispatcher.dispatch({ command: 'execute', game: 'p1-2d-outpost', plan: failingPlan });
      expect(fail1.ok).toBe(false);
      expect(fail2.ok).toBe(false);
      expect(exitCodeForResponse(fail1)).toBe(1);
      expect(fail1.error?.code).toBe('ASSERTION_FAILED');
      expect(fail1.error?.planStep).toBe(5);
      expect(fail1.error?.actionIndex).toBe(2);
      expect(fail1.requestId).not.toBe(fail2.requestId);
      expect(fail1.artifacts?.repro).toBeTruthy();
      expect(fail2.artifacts?.repro).toBeTruthy();
      expect(fail1.artifacts!.repro).not.toBe(fail2.artifacts!.repro);
      expect(existsSync(fail1.artifacts!.repro!)).toBe(true);
      expect(existsSync(fail2.artifacts!.repro!)).toBe(true);

      // Replaying the saved repro artifact succeeds in replay mode and rejects unsupported visual mode
      const savedRecord = JSON.parse(readFileSync(fail1.artifacts!.repro!, 'utf8'));
      const replayOk = dispatcher.dispatch({
        command: 'replay.run',
        requestId: 'replay-1',
        game: 'p1-2d-outpost',
        record: savedRecord,
      });
      expect(replayOk.ok).toBe(true);
      const replayVisual = dispatcher.dispatch({
        command: 'replay.run',
        requestId: 'replay-vis',
        game: 'p1-2d-outpost',
        mode: 'visual',
        record: savedRecord,
      });
      expect(replayVisual.ok).toBe(false);
      expect(replayVisual.error?.code).toBe('UNSUPPORTED_CAPABILITY');
    } finally {
      rmSync(artifactDir, { recursive: true, force: true });
    }
  });

  it('D3: preserves faithful snapshot load, snapshot fork, mid-run tuning replay, nextRun reset, and strict session guards', () => {
    const dispatcher = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });

    // Start session and reach post-opening snapshot
    dispatcher.dispatch({ command: 'session.start', game: 'p1-2d-outpost', session: 'snap-test', seed: 101 });
    dispatcher.dispatch({
      command: 'execute',
      session: 'snap-test',
      plan: {
        steps: [
          { action: { kind: 'choose_opening', doctrine: 'merchant' } },
          { snapshot: 'after-open' },
          { action: { kind: 'buy_item', itemId: 'relic-compass' } },
        ],
      },
    });

    // 1. Load snapshot and take an alternative route -> repro must NOT retain old buy_item step
    const loaded = dispatcher.dispatch({ command: 'snapshot.load', session: 'snap-test', name: 'after-open' });
    expect(loaded.ok).toBe(true);
    dispatcher.dispatch({
      command: 'execute',
      session: 'snap-test',
      plan: { steps: [{ action: { kind: 'decide', decision: 'harvest' } }] },
    });
    const loadedRepro = dispatcher.dispatch({ command: 'replay.record', session: 'snap-test' });
    expect(loadedRepro.ok).toBe(true);
    const loadedReplay = dispatcher.dispatch({
      command: 'replay.run',
      game: 'p1-2d-outpost',
      record: loadedRepro.data as never,
    });
    expect(loadedReplay.ok).toBe(true);
    const loadedSteps = (loadedRepro.data as { steps: Array<{ input: { kind: string } }> }).steps;
    expect(loadedSteps.map((s) => s.input.kind)).toEqual(['choose_opening', 'decide']);

    // 2. Fork from snapshot -> starts cleanly at actionIndex 0 and replays cleanly after further actions
    const forked = dispatcher.dispatch({
      command: 'snapshot.fork',
      session: 'snap-test',
      name: 'after-open',
      newSession: 'snap-branch',
    });
    expect(forked.ok).toBe(true);
    expect((forked.data as { actionIndex: number }).actionIndex).toBe(0);
    dispatcher.dispatch({
      command: 'execute',
      session: 'snap-branch',
      plan: { steps: [{ action: { kind: 'buy_item', itemId: 'relic-compass' } }] },
    });
    const forkRepro = dispatcher.dispatch({ command: 'replay.record', session: 'snap-branch' });
    const forkReplay = dispatcher.dispatch({
      command: 'replay.run',
      game: 'p1-2d-outpost',
      record: forkRepro.data as never,
    });
    expect(forkReplay.ok).toBe(true);

    // 3. Mid-run tuning (opening.merchant.bonusGold = 30) replays faithfully without passing manual overrides
    dispatcher.dispatch({ command: 'session.start', game: 'p1-2d-outpost', session: 'mid-tune', seed: 101 });
    dispatcher.dispatch({
      command: 'execute',
      session: 'mid-tune',
      plan: {
        steps: [
          { tune: { 'opening.merchant.bonusGold': 30 } },
          { action: { kind: 'choose_opening', doctrine: 'merchant' } },
          { assert: { path: 'gold', op: 'equals', value: 50 } },
        ],
      },
    });
    const midTuneRepro = dispatcher.dispatch({ command: 'replay.record', session: 'mid-tune' });
    const midTuneReplay = dispatcher.dispatch({
      command: 'replay.run',
      game: 'p1-2d-outpost',
      record: midTuneRepro.data as never,
    });
    expect(midTuneReplay.ok).toBe(true);
    expect((midTuneReplay.data as { finalState: { gold: number } }).finalState.gold).toBe(50);

    // 4. Shop price tuned (nextRun) then session reset applies new price
    const tuneNextRun = dispatcher.dispatch({
      command: 'tune',
      session: 'mid-tune',
      op: 'set',
      overrides: { 'shop.relic-compass.cost': 11 },
      boundary: 'immediate',
    });
    expect(tuneNextRun.ok).toBe(true);
    dispatcher.dispatch({ command: 'session.reset', session: 'mid-tune' });
    const afterReset = dispatcher.dispatch({
      command: 'execute',
      session: 'mid-tune',
      plan: {
        steps: [
          { action: { kind: 'choose_opening', doctrine: 'merchant' } },
          { action: { kind: 'buy_item', itemId: 'relic-compass' } },
          { assert: { path: 'gold', op: 'equals', value: 39 } },
        ],
      },
    });
    expect(afterReset.ok).toBe(true);

    // 5. Explicit non-existent session on validate/analyze returns SESSION_NOT_FOUND (no silent fallback)
    const missingValidate = dispatcher.dispatch({
      command: 'validate',
      game: 'p1-2d-outpost',
      session: 'does-not-exist',
    });
    expect(missingValidate.ok).toBe(false);
    expect(missingValidate.error?.code).toBe('SESSION_NOT_FOUND');

    // 6. session.stop respects expectedRevision
    const staleStop = dispatcher.dispatch({
      command: 'session.stop',
      session: 'mid-tune',
      expectedRevision: 0,
    });
    expect(staleStop.ok).toBe(false);
    expect(staleStop.error?.code).toBe('STALE_REVISION');
  });

  it('D3/D4: enforces uncovered-null metrics, full cross-param search validation, exact last-step completion, and seed split isolation', () => {
    const dispatcher = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });

    // 1. Seed leakage between tuning and holdout is rejected
    const leaked = dispatcher.dispatch({
      command: 'sim.compare',
      experiment: {
        ...COMPASS_EXPERIMENT,
        seeds: { tuning: [101, 202], holdout: [202, 303] },
      },
      split: 'tuning',
    });
    expect(leaked.ok).toBe(false);
    expect(leaked.error?.code).toBe('INVALID_PLAN');

    // 2. When no run buys ember-flask (cost=60), firstFlaskTurn is uncovered (mean: null) and constraint is uncovered (not passed)
    const noFlask = dispatcher.dispatch({
      command: 'sim.compare',
      experiment: {
        ...COMPASS_EXPERIMENT,
        base: { 'shop.ember-flask.cost': 60, 'opening.baseGold': 5, 'opening.merchant.bonusGold': 0 },
        candidates: [],
        constraints: [{ metric: 'firstFlaskTurn', op: 'lte', value: 2 }],
      },
      split: 'tuning',
    });
    expect(noFlask.ok).toBe(true);
    const noFlaskBase = (noFlask.data as { base: { overallMetrics: Record<string, { uncovered: boolean; stats: { mean: number | null } }>; constraints: Array<{ status: string; passed: boolean; actual: number | null }>; constraintsPassed: boolean } }).base;
    expect(noFlaskBase.overallMetrics.firstFlaskTurn?.uncovered).toBe(true);
    expect(noFlaskBase.overallMetrics.firstFlaskTurn?.stats.mean).toBeNull();
    expect(noFlaskBase.constraints[0]?.status).toBe('uncovered');
    expect(noFlaskBase.constraints[0]?.passed).toBe(false);
    expect(noFlaskBase.constraints[0]?.actual).toBeNull();
    expect(noFlaskBase.constraintsPassed).toBe(false);

    // 3. Full cross-parameter validation in sim.search: rejects (compass=20, flask=16) and accepts (compass=25, flask=30)
    const comboSearch = dispatcher.dispatch({
      command: 'sim.search',
      experiment: {
        ...COMPASS_EXPERIMENT,
        space: [
          { param: 'shop.relic-compass.cost', values: [20, 25] },
          { param: 'shop.ember-flask.cost', values: [16, 30] },
        ],
        objectives: [
          { metric: 'firstFlaskTurn', direction: 'min' },
          { metric: 'finalScore', direction: 'max' },
        ],
        budget: 4,
      },
      split: 'tuning',
    });
    expect(comboSearch.ok).toBe(true);
    const searchData = comboSearch.data as {
      evaluatedCount: number;
      rejectedInvalid: Array<{ overrides: Record<string, number> }>;
      feasible: Array<{ overrides: Record<string, number> }>;
    };
    // (20,16) and (25,16) violate compass <= flask; (20,30) and (25,30) are valid
    expect(searchData.rejectedInvalid).toHaveLength(2);
    expect(searchData.evaluatedCount).toBe(2);
    expect(
      searchData.feasible.some(
        (c) => c.overrides['shop.relic-compass.cost'] === 25 && c.overrides['shop.ember-flask.cost'] === 30,
      ),
    ).toBe(true);

    // 4. Exact last-step completion vs timeout classification: timed-out runs excluded from requireCompleted finalScore
    const timedOutSim = dispatcher.dispatch({
      command: 'sim.run',
      experiment: {
        ...COMPASS_EXPERIMENT,
        policies: ['merchant-first'],
        seeds: [101],
        maxStepsPerRun: 2,
      },
    });
    expect(timedOutSim.ok).toBe(true);
    const timedOutPolicy = (timedOutSim.data as { base: { byPolicy: Record<string, { timedOutRuns: number; completedRuns: number; metrics: Record<string, { uncovered: boolean }> }> } }).base.byPolicy['merchant-first']!;
    expect(timedOutPolicy.timedOutRuns).toBe(1);
    expect(timedOutPolicy.completedRuns).toBe(0);
    expect(timedOutPolicy.metrics.finalScore?.uncovered).toBe(true);
  });

  it('D4/D5: exposes query.actions, Balance Lab analyzers, workspace discovery, local daemon IPC, and CLI === MCP parity', async () => {
    const dispatcher = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
    const mcp = createGameMcpServer(dispatcher);
    const daemon = await startLocalDaemon(dispatcher, 0);

    try {
      // 1. Daemon IPC + query.actions shows legal actions and MISSING_REQUIREMENT for ember-flask
      const sA = await sendDaemonRequest(daemon.port, {
        command: 'session.start',
        game: 'p1-2d-outpost',
        session: 'outpost-a',
        seed: 101,
      });
      expect(sA.ok).toBe(true);
      await sendDaemonRequest(daemon.port, {
        command: 'execute',
        session: 'outpost-a',
        requestId: 'open-1',
        expectedRevision: 0,
        plan: { steps: [{ action: { kind: 'choose_opening', doctrine: 'merchant' } }] },
      });
      const actionsRes = await sendDaemonRequest(daemon.port, {
        command: 'query.actions',
        session: 'outpost-a',
      });
      expect(actionsRes.ok).toBe(true);
      const actionsData = actionsRes.data as AvailableActionsReport;
      expect(actionsData.availableActions.some((a) => a.kind === 'buy_item' && a.action.itemId === 'relic-compass')).toBe(true);
      expect(
        actionsData.blockedActions.some(
          (b) => b.kind === 'buy_item' && b.action.itemId === 'ember-flask' && b.reason === 'MISSING_REQUIREMENT',
        ),
      ).toBe(true);

      // 2. Balance Lab design analyzers (dominant-strategy, dead-stat, economy-flow)
      const dom = dispatcher.dispatch({
        command: 'analyze',
        experiment: COMPASS_EXPERIMENT,
        analyzer: 'dominant-strategy',
        metric: 'finalScore',
      });
      expect(dom.ok).toBe(true);
      expect(['pass', 'warn', 'uncovered']).toContain((dom.data as { status: string }).status);

      const dead = dispatcher.dispatch({
        command: 'analyze',
        experiment: COMPASS_EXPERIMENT,
        analyzer: 'dead-stat',
        field: 'hull',
        metric: 'score',
      });
      expect(dead.ok).toBe(true);
      expect((dead.data as { field: string }).field).toBe('hull');

      const econ = dispatcher.dispatch({
        command: 'analyze',
        experiment: COMPASS_EXPERIMENT,
        analyzer: 'economy-flow',
        field: 'gold',
      });
      expect(econ.ok).toBe(true);
      expect((econ.data as { resource: string }).resource).toBe('gold');

      // 3. Declarative workspace adapter discovery finds both 2D and 3D games
      const discovered = discoverWorkspaceAdapterManifests(resolve('.'));
      expect(discovered.some((d) => d.id === 'p1-2d-outpost')).toBe(true);
      expect(discovered.some((d) => d.id === 'p1-3d-explorer')).toBe(true);

      // 4. 3D explorer validate & CLI === MCP parity
      const validate3d = dispatcher.dispatch({ command: 'validate', game: 'p1-3d-explorer', requestId: 'val-3d' });
      expect(validate3d.ok).toBe(true);
      const cliOut = await runCli(['inspect', '--game', 'p1-2d-outpost', '--request-id', 'same-1'], dispatcher);
      const mcpOut = mcp.handleRequest({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'game_inspect', arguments: { game: 'p1-2d-outpost', requestId: 'same-1' } },
      });
      expect(cliOut.exitCode).toBe(0);
      expect((mcpOut.result as { structuredContent: unknown }).structuredContent).toEqual(cliOut.response);
    } finally {
      await daemon.close();
    }
  });
});
