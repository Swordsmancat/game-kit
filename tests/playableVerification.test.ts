import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters, runCli, type DispatchRequest } from '@game-kit/game-cli';
import { createGameMcpServer } from '@game-kit/game-mcp';
import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { verifyPlayable } from '../packages/game-cli/src/playableVerification';
import type { RailBreachAction } from '../games/rail-breach/src/core/types';

const game = 'rail-breach';
const command = 'verify.playable';
const adapter = loadBuiltinGameAdapters().find(entry => entry.id === game)!;
const standard: readonly RailBreachAction[] = [
  { kind: 'reposition', x: 1, y: 4 }, { kind: 'ram', dir: 'right' }, { kind: 'ram', dir: 'up' },
  { kind: 'ram', dir: 'up' }, { kind: 'ram', dir: 'left' }, { kind: 'reposition', x: 2, y: 3 },
  { kind: 'ram', dir: 'up' }, { kind: 'reposition', x: 2, y: 1 }, { kind: 'reposition', x: 4, y: 1 },
  { kind: 'reposition', x: 4, y: 0 }, { kind: 'ram', dir: 'left' }, { kind: 'ram', dir: 'down' },
];
const climax: readonly RailBreachAction[] = [
  { kind: 'reposition', x: 0, y: 4 }, { kind: 'reposition', x: 2, y: 4 }, { kind: 'ram', dir: 'up' },
  { kind: 'ram', dir: 'right' }, { kind: 'reposition', x: 3, y: 4 }, { kind: 'reposition', x: 1, y: 4 },
  { kind: 'ram', dir: 'up' },
];
type Route = NonNullable<DispatchRequest['record']>;

function recordRoute(inputs = standard, scenario = 'standard'): Route {
  const { manager } = createGameCliDispatcher({ adapters: [adapter] });
  const started = manager.startSession({ game, scenario });
  if (!started.session) throw new Error(started.error?.message);
  const result = manager.executeInSession({ session: started.session, plan: { steps: inputs.map(action => ({ action })) } });
  if (!result.ok) throw new Error(result.error?.message);
  const record = manager.recordRepro(started.session);
  if (!record.data) throw new Error(record.error?.message);
  return record.data;
}

function report(record?: Route, changes?: Partial<GameAdapter>) {
  return verifyPlayable(changes ? { ...adapter, ...changes } : adapter, { record }, 'verify-test');
}

describe('playable verification', () => {
  it('lists every declared goal without inventing a seed or testing other scenes', () => {
    expect(report()).toMatchObject({ applicability: 'declared', verified: false, levels: [
      { level: 'standard-wave-1', status: 'missing-route' }, { level: 'standard-wave-2', status: 'missing-route' },
      { level: 'standard', defaultSeed: 101, seed: null, status: 'missing-route', verifiedCheckpoints: false },
      { level: 'climax', defaultSeed: 901, origin: 'synthetic', status: 'missing-route' },
    ] });
    expect(report(undefined, { playableLevels: undefined })).toMatchObject({ applicability: 'undeclared', verified: false });
    expect(report(undefined, { playableLevels: [] })).toMatchObject({ applicability: 'not-applicable', verified: false });
  });

  it('checks the ordinary start, both wave transitions and the terminal settlement on a single tape', () => {
    const record = recordRoute();
    const result = report(record);
    expect(result).toMatchObject({ verified: false, coverage: { verifiedLevels: 3 }, levels: [
      { level: 'standard-wave-1', status: 'verified-win' }, { level: 'standard-wave-2', status: 'verified-win' },
      { level: 'standard', origin: 'gameplay', source: 'gameplay', scene: 'standard', seed: 101, defaultRules: true,
        status: 'verified-win', goalStep: 12, checkpointVerification: 'verified', configHash: record.configHash,
        final: { terminal: true, win: true, state: { wave: 3, score: 2710 } } },
      { level: 'climax', status: 'missing-route', seed: null, final: null },
    ] });
    const [first, second] = result.levels;
    expect(first!.goalStep).toBeLessThan(second!.goalStep!);
    expect(second!.goalStep).toBeLessThan(standard.length);
    const withoutTransition = record.checkpoints.filter(cp => cp.stepIndex !== first!.goalStep);
    expect(report({ ...record, checkpoints: withoutTransition }).levels[0]).toMatchObject({
      status: 'unverified', invalidReason: 'Missing level checkpoint',
    });
    const retry = recordRoute([...standard, { kind: 'restart', seed: 101 }, ...standard]);
    const rerun = report(retry);
    expect(rerun.levels[0]!.goalStep).toBe(first!.goalStep! + 13);
    expect(rerun.levels[2]).toMatchObject({ status: 'verified-win', final: result.levels[2]!.final });
  });

  it('keeps constructed starts and synthetic actions separate even when the supplied label says gameplay', () => {
    const demo = recordRoute(climax, 'climax');
    expect(demo.origin).toBe('synthetic');
    const result = report({ ...demo, origin: 'gameplay' });
    expect(result.levels[3]).toMatchObject({ status: 'demo-only', origin: 'synthetic', seed: 901,
      verifiedCheckpoints: true, final: { terminal: true, win: true, state: { score: 2450 } } });
    expect(result.coverage.verifiedLevels).toBe(0);
    const ordinary = recordRoute();
    expect(report(ordinary, { isSyntheticAction: action => action.kind === 'ram' }).levels[2]!.status).toBe('demo-only');
    expect(report({ ...ordinary, origin: 'synthetic' }).levels[2]!.status).toBe('demo-only');
    expect(report({ ...demo, sceneId: 'standard', origin: 'gameplay' }).levels[2]).toMatchObject({
      status: 'invalid-route', failedStep: 0,
    });
  });

  it('rejects edited full starts and seed substitutions even when projected checkpoints match', () => {
    const record = recordRoute();
    const start = record.initialState;
    if (!start || typeof start !== 'object') throw new Error('Missing recorded starting state');
    const altered = { ...record, initialState: { ...start, rngState: 42 } };
    const winningState = { ...start, phase: 'won', enemies: [], wave: 3 };
    const forged = { ...record, initialState: winningState, steps: [],
      checkpoints: [{ stepIndex: 0, value: adapter.extractCheckpoint(winningState) }] };
    for (const changed of [altered, forged, { ...record, seed: 202 }]) {
      expect(report(changed).levels[2]).toMatchObject({ status: 'invalid-route', failedStep: 0, verifiedCheckpoints: false });
    }
    const partial = recordRoute(standard.slice(0, 1));
    expect(report(partial).levels[2]).toMatchObject({ status: 'unverified', final: { terminal: false, win: false } });
    for (const checkpoints of [[], record.checkpoints.slice(0, 1)]) {
      expect(report({ ...record, checkpoints }).levels[2]).toMatchObject({
        status: 'unverified', verifiedCheckpoints: false, final: { terminal: true, win: true },
      });
    }
    expect(report({ ...record, configHash: undefined }).levels[2]).toMatchObject({
      status: 'unverified', invalidReason: 'Missing configuration hash',
    });
    expect(report(record, { isWin: () => false }).levels[2]).toMatchObject({
      status: 'no-solution-found', final: { win: false, terminal: true },
    });
    expect(report(record, { isWin: undefined }).levels[2]).toMatchObject({ status: 'unverified', final: { win: null } });
    expect(report(record, { listAvailableActions: undefined }).levels[2]!.status).toBe('unverified');
    const shared = adapter.playableLevels!.find(level => level.id === 'standard')!;
    const ambiguous = [shared, { ...shared, id: 'unrelated-goal' }];
    expect(report(record, { playableLevels: ambiguous }).coverage.verifiedLevels).toBe(0);
  });

  it('records changed rule parameters even if the final configuration is reset', () => {
    const record = recordRoute();
    const parameters = { version: '1', parameters: [{ id: 'coach', group: 'assist', type: 'bool', defaultValue: false,
      defaultSource: 'rules', description: 'Assist', boundary: 'immediate' }] } as const;
    const steps = record.steps.map((step, i) => i === 1 ? { ...step, tuningOverrides: { coach: true } }
      : i === 2 ? { ...step, tuningOverrides: {} } : step);
    const result = report({ ...record, configHash: undefined, steps }, { parameters });
    expect(result.levels[2]).toMatchObject({ status: 'demo-only', defaultRules: false, final: { win: true } });
  });

  it('preserves version, illegal input, exception and first checkpoint failure positions', () => {
    const record = recordRoute();
    for (const mismatch of [{ gameVersion: 'old' }, { contentVersion: 'old' }, { configHash: 'other' }]) {
      expect(report({ ...record, ...mismatch }).levels[2]).toMatchObject({ status: 'version-mismatch', errorCode: 'VERSION_MISMATCH' });
    }
    for (const input of [{ kind: 'debug' }, { kind: 'pull', enemyId: 100 }]) {
      const steps = [...record.steps.slice(0, 1), { input }, ...record.steps.slice(1)];
      expect(report({ ...record, steps }).levels[2]).toMatchObject({ status: 'invalid-route', errorCode: 'INVALID_ACTION', failedStep: 2 });
    }
    const checkpoints = record.checkpoints.map(cp => cp.stepIndex >= 3 ? { ...cp, value: 'bad' } : cp);
    expect(report({ ...record, checkpoints }).levels[2]).toMatchObject({
      status: 'invalid-route', checkpointVerification: 'failed', firstDivergence: { stepIndex: 3, expected: 'bad' },
    });
    const crash = report(record, { applyAction(state, action, params) {
      if (action.kind === 'ram') throw new Error('collision failed');
      return adapter.applyAction(state, action, params);
    } });
    expect(crash.levels[2]).toMatchObject({ status: 'invalid-route', failedStep: 2, invalidReason: 'collision failed' });
  });

  it('distinguishes reported external timeouts from proof and rejects unsupported search or version bypasses', () => {
    const cli = createGameCliDispatcher({ adapters: [adapter] });
    const scope = { command, game, level: 'standard', seed: 101, searchTimeoutMs: 10 };
    expect(cli.dispatch(scope).data).toMatchObject({ verified: false, levels: [
      { status: 'no-solution-found', source: 'reported-search-timeout', seed: 101, verifiedCheckpoints: false },
    ] });
    for (const invalid of [{ ...scope, record: recordRoute() }, { ...scope, seed: undefined }, { command, game, searchBudget: 5 },
      { command, game, level: 'other' }, { command, game, allowVersionMismatch: true }]) {
      expect(cli.dispatch(invalid).error?.code).toBe('INVALID_PLAN');
    }
  });

  it('shares CLI and MCP results and writes a self-contained replayable artifact', async () => {
    const cli = createGameCliDispatcher({ adapters: [adapter] });
    const dir = mkdtempSync(join(tmpdir(), 'playable-'));
    try {
      const record = recordRoute();
      const file = join(dir, 'route.json');
      writeFileSync(file, JSON.stringify(record));
      const result = await runCli(['verify', 'playable', '--game', game, '--record', file, '--artifact-dir', dir], cli);
      const saved = JSON.parse(readFileSync(result.response!.artifacts!.playableReport!, 'utf8'));
      expect(saved).toMatchObject({ source: 'sim', record, coverage: { verifiedLevels: 3 } });
      const rpc = createGameMcpServer(cli).handleRequest({ jsonrpc: '2.0', id: 1, method: 'tools/call',
        params: { name: 'game_verify', arguments: { game, record: saved.record } } });
      expect(rpc.result).toMatchObject({ isError: false, structuredContent: { data: result.response!.data } });
      const missing = await runCli(['verify', 'playable', '--game', game, '--artifact-dir', dir], cli);
      expect(missing.response?.data).toMatchObject({ verified: false, coverage: { declaredLevels: 4, verifiedLevels: 0 } });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
