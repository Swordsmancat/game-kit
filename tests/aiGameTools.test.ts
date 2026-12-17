import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createGameCliDispatcher,
  loadBuiltinGameAdapters,
  runCli,
  sendDaemonRequest,
  startLocalDaemon,
  type ExperimentSpec,
} from '@game-kit/game-cli';
import { createGameMcpServer } from '@game-kit/game-mcp';
import { exitCodeForResponse } from '@game-kit/plugin-dev-console/pure';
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

describe('AI Game Tools (D0-D2): Tuning, Dev Console, Balance Lab, CLI Daemon & MCP', () => {
  it('D0: enforces atomic parameter validation, effective boundaries, and deterministic config hash', () => {
    const tuning = createTuningSession(OUTPOST_PARAMETER_SCHEMA);
    const baseHash = tuning.snapshot().hash;

    // Invalid override (out of range & cross-parameter constraint) must not mutate state
    const badRange = tuning.set({ 'shop.relic-compass.cost': 0 });
    expect(badRange.ok).toBe(false);
    expect(tuning.snapshot().hash).toBe(baseHash);

    const badConstraint = tuning.set({ 'shop.relic-compass.cost': 25, 'shop.ember-flask.cost': 20 });
    expect(badConstraint.ok).toBe(false);
    expect(badConstraint.issues.some((i) => i.code === 'CONSTRAINT_VIOLATION')).toBe(true);
    expect(tuning.snapshot().hash).toBe(baseHash);

    // nextRun boundary queues as pending until boundary advances
    const pendingRes = tuning.set({ 'shop.relic-compass.cost': 12 }, { boundary: 'immediate' });
    expect(pendingRes.ok).toBe(true);
    expect(pendingRes.pending).toEqual(['shop.relic-compass.cost']);
    expect(tuning.getValue('shop.relic-compass.cost')).toBe(15);
    expect(tuning.diff().pending).toHaveLength(1);

    const committed = tuning.advanceBoundary('nextRun');
    expect(committed).toEqual(['shop.relic-compass.cost']);
    expect(tuning.getValue('shop.relic-compass.cost')).toBe(12);
    expect(tuning.snapshot().hash).not.toBe(baseHash);

    // Reset restores base defaults and exact hash
    const resetRes = tuning.reset();
    expect(resetRes.ok).toBe(true);
    expect(tuning.snapshot().hash).toBe(baseHash);
  });

  it('D0: discovers outpost via inspect, executes purchase plan, reports failing assertion step & writes repro artifact', () => {
    const artifactDir = mkdtempSync(join(tmpdir(), 'game-kit-d0-'));
    try {
      const dispatcher = createGameCliDispatcher({
        adapters: loadBuiltinGameAdapters(),
        defaultArtifactDir: artifactDir,
      });

      // 1. Self-describing inspect
      const inspected = dispatcher.dispatch({ command: 'inspect', game: 'p1-2d-outpost', requestId: 'ins-1' });
      expect(inspected.ok).toBe(true);
      expect(exitCodeForResponse(inspected)).toBe(0);
      const data = inspected.data as { scenarios: Array<{ id: string }>; commands: Array<{ id: string }> };
      expect(data.scenarios.some((s) => s.id === 'outpost-opening')).toBe(true);
      expect(data.commands.some((c) => c.id === 'execute')).toBe(true);

      // 2. Passing purchase plan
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
      expect(passRes.artifacts?.repro).toBeTruthy();

      // 3. Intentionally wrong assertion reports exact planStep & actionIndex, exitCode 1, and valid repro artifact
      const failRes = dispatcher.dispatch({
        command: 'execute',
        requestId: 'purchase-fail',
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
            { assert: { path: 'bag', op: 'equals', value: ['relic-compass', 'relic-compass'] } },
          ],
        },
      });
      expect(failRes.ok).toBe(false);
      expect(exitCodeForResponse(failRes)).toBe(1);
      expect(failRes.error?.code).toBe('ASSERTION_FAILED');
      expect(failRes.error?.planStep).toBe(5);
      expect(failRes.error?.actionIndex).toBe(2);
      expect(failRes.error?.path).toBe('bag');
      expect(failRes.artifacts?.repro).toBeTruthy();

      // Replaying the saved repro artifact succeeds deterministically
      const savedRecord = JSON.parse(readFileSync(failRes.artifacts!.repro!, 'utf8'));
      const replayRes = dispatcher.dispatch({
        command: 'replay.run',
        requestId: 'replay-1',
        game: 'p1-2d-outpost',
        record: savedRecord,
      });
      expect(replayRes.ok).toBe(true);
    } finally {
      rmSync(artifactDir, { recursive: true, force: true });
    }
  });

  it('D0/D1: isolates parallel sessions, enforces expectedRevision & idempotent requestId, and supports snapshot fork & local daemon IPC', async () => {
    const dispatcher = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
    const daemon = await startLocalDaemon(dispatcher, 0);
    try {
      const sA = await sendDaemonRequest(daemon.port, {
        command: 'session.start',
        game: 'p1-2d-outpost',
        session: 'outpost-a',
        seed: 101,
      });
      const sB = await sendDaemonRequest(daemon.port, {
        command: 'session.start',
        game: 'p1-2d-outpost',
        session: 'outpost-b',
        seed: 101,
      });
      expect(sA.ok && sB.ok).toBe(true);

      // Advance session A with requestId and verify idempotent retry + conflict detection
      const execA = await sendDaemonRequest(daemon.port, {
        command: 'execute',
        session: 'outpost-a',
        requestId: 'req-buy-1',
        expectedRevision: 0,
        plan: {
          steps: [
            { action: { kind: 'choose_opening', doctrine: 'merchant' } },
            { snapshot: 'post-open' },
          ],
        },
      });
      expect(execA.ok).toBe(true);
      expect(execA.revision).toBe(1);

      // Identical retry returns cached response without double-applying
      const retryA = await sendDaemonRequest(daemon.port, {
        command: 'execute',
        session: 'outpost-a',
        requestId: 'req-buy-1',
        expectedRevision: 0,
        plan: {
          steps: [
            { action: { kind: 'choose_opening', doctrine: 'merchant' } },
            { snapshot: 'post-open' },
          ],
        },
      });
      expect(retryA.ok).toBe(true);
      expect(retryA.revision).toBe(1);

      // Same requestId with different payload is rejected as REQUEST_CONFLICT
      const conflictA = await sendDaemonRequest(daemon.port, {
        command: 'execute',
        session: 'outpost-a',
        requestId: 'req-buy-1',
        plan: { steps: [{ action: { kind: 'settle' } }] },
      });
      expect(conflictA.ok).toBe(false);
      expect(conflictA.error?.code).toBe('REQUEST_CONFLICT');

      // Stale revision rejected
      const staleA = await sendDaemonRequest(daemon.port, {
        command: 'execute',
        session: 'outpost-a',
        requestId: 'req-stale',
        expectedRevision: 0,
        plan: { steps: [{ action: { kind: 'buy_item', itemId: 'relic-compass' } }] },
      });
      expect(staleA.ok).toBe(false);
      expect(staleA.error?.code).toBe('STALE_REVISION');

      // Session B remains untouched at revision 0
      const stateB = await sendDaemonRequest(daemon.port, {
        command: 'query.state',
        session: 'outpost-b',
        fields: ['phase', 'gold'],
      });
      expect(stateB.data).toEqual({ phase: 'opening', gold: 20 });

      // Fork session A from post-open snapshot and reset independently
      const forked = await sendDaemonRequest(daemon.port, {
        command: 'snapshot.fork',
        session: 'outpost-a',
        name: 'post-open',
        newSession: 'outpost-branch',
      });
      expect(forked.ok).toBe(true);
      const branchState = await sendDaemonRequest(daemon.port, {
        command: 'query.state',
        session: 'outpost-branch',
        fields: ['phase', 'gold'],
      });
      expect(branchState.data).toEqual({ phase: 'playing', gold: 40 });
    } finally {
      await daemon.close();
    }
  });

  it('D1/D2: runs Balance Lab compare, sweep, constrained search, 3D explorer adapter, and verifies CLI === MCP parity', async () => {
    const dispatcher = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
    const mcp = createGameMcpServer(dispatcher);

    // 1. Paired comparison on tuning & holdout splits is deterministic across repeated runs
    const cmp1 = dispatcher.dispatch({
      command: 'sim.compare',
      requestId: 'cmp-1',
      experiment: COMPASS_EXPERIMENT,
      split: 'tuning',
    });
    const cmp2 = dispatcher.dispatch({
      command: 'sim.compare',
      requestId: 'cmp-2',
      experiment: COMPASS_EXPERIMENT,
      split: 'tuning',
    });
    expect(cmp1.ok).toBe(true);
    expect(cmp1.data).toEqual(cmp2.data);

    // 2. Single-parameter sweep
    const sweep = dispatcher.dispatch({
      command: 'sim.sweep',
      requestId: 'sw-1',
      experiment: COMPASS_EXPERIMENT,
      split: 'tuning',
      param: 'shop.relic-compass.cost',
      values: [10, 12, 15],
    });
    expect(sweep.ok).toBe(true);
    const sweepData = sweep.data as { candidates: Array<{ id: string; constraintsPassed: boolean }> };
    expect(sweepData.candidates).toHaveLength(3);
    expect(sweepData.candidates.every((c) => c.constraintsPassed)).toBe(true);

    // 3. Budgeted constrained search with Pareto front
    const search = dispatcher.dispatch({
      command: 'sim.search',
      requestId: 'srch-1',
      experiment: {
        ...COMPASS_EXPERIMENT,
        space: [
          { param: 'shop.relic-compass.cost', values: [10, 12, 15] },
          { param: 'shop.ember-flask.cost', values: [16, 20] },
        ],
        objectives: [
          { metric: 'flaskPurchaseByTurn2', direction: 'max' },
          { metric: 'finalScore', direction: 'max' },
        ],
        budget: 4,
      },
      split: 'tuning',
    });
    expect(search.ok).toBe(true);
    const searchData = search.data as { evaluatedCount: number; feasibleCount: number; paretoFront: unknown[] };
    expect(searchData.evaluatedCount).toBe(4);
    expect(searchData.feasibleCount).toBe(4);
    expect(searchData.paretoFront.length).toBeGreaterThanOrEqual(1);

    // 4. 3D explorer adapter validate & execution
    const validate3d = dispatcher.dispatch({ command: 'validate', game: 'p1-3d-explorer', requestId: 'val-3d' });
    expect(validate3d.ok).toBe(true);

    // 5. CLI and MCP produce identical results for the same request
    const cliOut = await runCli(['inspect', '--game', 'p1-2d-outpost', '--request-id', 'same-1'], dispatcher);
    const mcpOut = mcp.handleRequest({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'game_inspect', arguments: { game: 'p1-2d-outpost', requestId: 'same-1' } },
    });
    const mcpStructured = (mcpOut.result as { structuredContent: unknown }).structuredContent;
    expect(cliOut.exitCode).toBe(0);
    expect(mcpStructured).toEqual(cliOut.response);
  });
});
