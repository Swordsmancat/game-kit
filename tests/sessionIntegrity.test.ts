import { describe, expect, it } from 'vitest';
import {
  createGameCliDispatcher, loadBuiltinGameAdapters, runCli, type DispatchRequest,
} from '@game-kit/game-cli';
import type { EconomyFlowReport } from '@game-kit/sim-tools';

const game = 'p1-2d-outpost';
const session = 'case';
const bonus = 'opening.merchant.bonusGold';
const price = 'shop.relic-compass.cost';
const flask = 'shop.ember-flask.cost';
const merchant = { action: { kind: 'choose_opening', doctrine: 'merchant' } };
const buy = { action: { kind: 'buy_item', itemId: 'relic-compass' } };
const restart = { action: { kind: 'restart' } };

function setup() {
  const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
  expect(cli.dispatch({ command: 'session.start', game, session, seed: 101 }).ok).toBe(true);
  return cli;
}

describe('Session integrity across requests', () => {
  it('records a separate tune call, pending reset, and replay after restoring a snapshot', async () => {
    const cli = setup();
    const tuned = await runCli(['tune', 'set', '--session', session, '--param', bonus, '--value', '30', '--boundary', 'nextAction'], cli);
    expect(tuned.exitCode).toBe(0);
    const { dispatch, manager } = cli;
    const saved = dispatch({ command: 'snapshot.save', session, name: 'before' });
    expect(saved.ok).toBe(true);
    dispatch({ command: 'session.reset', session });
    expect(dispatch({ command: 'snapshot.load', session, name: 'before' }).ok).toBe(true);
    expect(dispatch({ command: 'execute', session, plan: { steps: [merchant] } }).data).toMatchObject({ summary: { gold: 50 } });
    const rec = manager.recordRepro(session).data!;
    expect(rec.steps[0]?.tuningOverrides).toEqual({ [bonus]: 30 });
    expect(dispatch({ command: 'replay.run', game, record: rec }).data).toMatchObject({ finalState: { gold: 50 }, verifiedCheckpoints: true });
    expect(dispatch({ command: 'tune', op: 'reset', session }).ok).toBe(true);
    const pending = manager.recordRepro(session).data!;
    expect(pending.pendingOverrides).toEqual({ [bonus]: 20 });
    expect(manager.restoreRecord(session, pending).ok).toBe(true);
    dispatch({ command: 'execute', session, plan: { steps: [restart, merchant] } });
    const final = manager.recordRepro(session).data!;
    expect(dispatch({ command: 'replay.run', game, record: final }).data).toMatchObject({ finalState: { gold: 40 } });
  });

  it('rejects invalid override combinations before applying even the first valid plan step', () => {
    const { dispatch, manager } = setup();
    const pending = dispatch({ command: 'tune', session, op: 'set', overrides: { [flask]: 16 } });
    for (const plan of [
      { overrides: { [price]: 20 }, steps: [merchant] },
      { steps: [merchant, { tune: { [price]: 20 } }] },
      { steps: [merchant, { tune: null }] },
    ]) {
      const result = dispatch({ command: 'execute', session, plan } as DispatchRequest);
      expect(result.error?.code).toBe('PARAMETER_VALIDATION_FAILED');
      expect(result.revision).toBe(pending.revision);
    }
    expect(manager.recordRepro(session).data).toMatchObject({ steps: [], pendingOverrides: { [flask]: 16 } });
  });

  it('does not change an existing shop until a real restart and guards tuning-only writes', () => {
    const { dispatch, manager } = setup();
    const tuned = dispatch({ command: 'execute', session, expectedRevision: 0, plan: { overrides: { [price]: 12 }, steps: [] } });
    expect(tuned.revision).toBeGreaterThan(0);
    expect(manager.recordRepro(session).data?.steps).toEqual([]);
    const inline = dispatch({ command: 'execute', session, plan: { steps: [{ tune: { 'opening.baseGold': 22 } }] } });
    expect(inline.revision).toBeGreaterThan(tuned.revision!);
    expect(dispatch({ command: 'execute', session, expectedRevision: tuned.revision, plan: { steps: [merchant] } }).error?.code).toBe('STALE_REVISION');
    expect(dispatch({ command: 'execute', session, plan: { steps: [merchant, buy] } }).data).toMatchObject({ summary: { gold: 25 } });
    expect(dispatch({ command: 'execute', session, plan: { steps: [restart, merchant, buy] } }).data).toMatchObject({ summary: { gold: 30 } });
    const record = manager.recordRepro(session).data!;
    expect(dispatch({ command: 'replay.run', game, record }).data).toMatchObject({ finalState: { gold: 30 } });
  });

  it('refuses corrupt hashes, actions and checkpoints without replacing a running session', () => {
    const { manager, dispatch } = setup();
    const rec = manager.recordRepro(session).data!;
    dispatch({ command: 'execute', session, plan: { steps: [merchant, buy] } });
    const before = manager.queryState({ session, full: true });
    for (const [patch, code] of [
      [{ configHash: 'tampered' }, 'VERSION_MISMATCH'],
      [{ steps: [{ input: { kind: 'unknown' } }] }, 'INVALID_ACTION'],
      [{ checkpoints: [{ stepIndex: 1, value: {} }] }, 'INVALID_PLAN'],
      [{ checkpoints: [{ stepIndex: 0, value: {} }] }, 'ASSERTION_FAILED'],
      [{ pendingOverrides: { [price]: 99 } }, 'PARAMETER_VALIDATION_FAILED'],
      [{ initialState: {} }, 'INVALID_PLAN'],
    ] as const) {
      const res = manager.restoreRecord(session, { ...rec, ...patch });
      expect(res.error?.code).toBe(code);
      expect(manager.queryState({ session, full: true })).toMatchObject({ revision: before.revision, data: before.data });
    }
    expect(dispatch({ command: 'replay.run', game, record: { ...rec, checkpoints: [] } }).data).toMatchObject({ verifiedCheckpoints: false });
  });

  it('protects session ids, snapshot writes and retried pause requests', () => {
    const { dispatch } = setup();
    dispatch({ command: 'execute', session, plan: { steps: [merchant] } });
    expect(dispatch({ command: 'session.start', game, session }).error?.code).toBe('REQUEST_CONFLICT');
    const save = { command: 'snapshot.save', session, name: 'open', requestId: 'save' };
    expect(dispatch({ ...save, expectedRevision: 0 }).error?.code).toBe('STALE_REVISION');
    const saved = dispatch(save);
    expect(dispatch(save)).toEqual(saved);
    const fork = { command: 'snapshot.fork', session, name: 'open', newSession: session };
    expect(dispatch({ ...fork, expectedRevision: 0 }).error?.code).toBe('STALE_REVISION');
    expect(dispatch(fork).error?.code).toBe('REQUEST_CONFLICT');
    const pause = { command: 'pause', session, requestId: 'stop-clock', expectedRevision: saved.revision };
    const paused = dispatch(pause);
    expect(paused.data).toMatchObject({ paused: true, actionIndex: 1 });
    expect(dispatch(pause)).toEqual(paused);
    expect(dispatch({ ...pause, command: 'resume' }).error?.code).toBe('REQUEST_CONFLICT');
    expect(dispatch({ command: 'resume', session, expectedRevision: saved.revision }).error?.code).toBe('STALE_REVISION');
    expect(dispatch({ command: 'query.state', session }).data).toMatchObject({ gold: 40 });
  });

  it('does not accept aliased seeds, unsafe paths or misspelled guards', async () => {
    const cli = setup();
    for (const seed of [-1, 4294967296]) expect(cli.dispatch({ command: 'session.reset', session, seed }).ok).toBe(false);
    expect(cli.dispatch({ command: 'query.state', session, fields: ['__proto__.bad'] }).error?.code).toBe('INVALID_PATH');
    expect((await runCli(['pause', '--session', session, '--expected-revison', '0'], cli)).exitCode).toBe(2);
    expect(cli.manager.queryState({ session }).revision).toBe(0);
  });
});

it('reports shop spend by item and actual decision turn, excluding timed-out trajectories', () => {
  const { dispatch } = setup();
  const experiment = { game, policies: ['merchant-first'], seeds: [101], metrics: ['finalScore'] };
  const req = { command: 'analyze', analyzer: 'economy-flow', field: 'gold', experiment } as const;
  const report = dispatch(req).data as EconomyFlowReport;
  expect(report.decisions?.firstAffordableTurn.mean).toBe(1);
  expect(report.decisions?.byTurn[1]?.spend).toBe(35);
  expect(report.decisions?.byChannel['relic-compass']).toMatchObject({ spend: 15, share: 15 / report.spend! });
  expect(report.decisions?.byChannel['ember-flask']?.spend).toBe(20);
  expect(dispatch({ ...req, experiment: { ...experiment, maxStepsPerRun: 2 } }).data).toMatchObject({ runs: 0, decisions: null });
});
