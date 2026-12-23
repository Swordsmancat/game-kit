import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters, runCli } from '@game-kit/game-cli';
import { createGameMcpServer, mapMcpToolToDispatch } from '@game-kit/game-mcp';
import { validateCommandRequest } from '@game-kit/plugin-dev-console/pure';

const game = 'p1-2d-outpost';
const session = 'contract';
const experiment = { game, policies: ['merchant-first'], seeds: [101], metrics: ['finalScore'] };
const param = 'shop.relic-compass.cost';

function call(name: string, args: unknown) {
  return { jsonrpc: '2.0', method: 'tools/call', id: 'client-1', params: { name, arguments: args } } as const;
}

describe('Shared command contract', () => {
  it.each([[202, undefined, 202], [0, undefined, 0], [202, 303, 303], [undefined, undefined, 101]])(
    'uses one opening across CLI and MCP (seed %s, plan %s)', async (seed, planSeed, expected) => {
      const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
      const plan = { scenario: 'outpost-opening', seed: planSeed, overrides: { [param]: 12 }, steps: [
        { action: { kind: 'choose_opening', doctrine: 'merchant' } }, { action: { kind: 'buy_item', itemId: 'relic-compass' } },
      ] };
      const args = { game, seed, plan, includeRepro: true };
      const dir = mkdtempSync(join(tmpdir(), 'opening-'));
      onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
      const file = join(dir, 'plan.json');
      writeFileSync(file, JSON.stringify(plan));
      const result = await runCli(['execute', '--game', game, '--plan', file, '--include-repro', '--artifact-dir', dir,
        ...(seed === undefined ? [] : ['--seed', String(seed)])], cli);
      const rpc = createGameMcpServer(cli).handleRequest(call('game_execute', args));
      const expectedData = { summary: { gold: 28 }, repro: { seed: expected, initialOverrides: { [param]: 12 } } };
      expect(result.response).toMatchObject({ ok: true, data: expectedData });
      expect(rpc.result).toMatchObject({ structuredContent: { ok: true, data: expectedData } });
      expect(cli.manager.listSessions().data).toEqual([]);
    },
  );

  it('rejects invalid nested seeds and unsupported local replay modes', () => {
    const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
    expect(cli.dispatch({ command: 'execute', game, plan: { seed: -1, steps: [] } }).error?.code).toBe('INVALID_PLAN');
    const record = { seed: 101 };
    expect(validateCommandRequest({ command: 'replay.run', game, mode: 'headless', record })).toMatch(/mode/);
    expect(validateCommandRequest({ command: 'replay.run', game, record })).toBeNull();
  });
  it('rejects misspelled and malformed tuning operations without resetting the session', () => {
    const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
    const server = createGameMcpServer(cli);
    cli.dispatch({ command: 'session.start', game, session });
    const set = cli.dispatch({ command: 'tune', session, op: 'set', overrides: { [param]: 12 } });
    expect(set.ok).toBe(true);
    const before = cli.dispatch({ command: 'tune', session, op: 'diff' });
    for (const args of [{ op: 'reste' }, { op: 'reset', id: param }, { op: 'reset', ids: [null] }]) {
      const invalid = { command: 'tune', session, ...args };
      expect(cli.dispatch(invalid as never).ok).toBe(false);
      expect(server.handleRequest(call('game_tune', { session, ...args }))).toMatchObject({
        id: 'client-1', error: { code: -32602 },
      });
    }
    const after = cli.dispatch({ command: 'tune', session, op: 'diff' });
    expect(after.revision).toBe(set.revision);
    expect(after.data).toEqual(before.data);
  });

  it('distinguishes a malformed command from an unimplemented capability', () => {
    for (const request of [null, 42, [], { command: ' ' }, { command: 'session.start', game, seed: NaN },
      { command: 'query.events', session, cursor: -1 }, { command: 'query.state', session, fields: [false] },
      { command: 'execute', game, plan: [] }, { command: 'snapshot.load', session, name: 'a', expectedRevision: '1' },
      { command: 'sim.run', experiment: {} }, { command: 'sim.sweep', experiment, param, values: [] },
      { command: 'analyze', game, analyzer: 'dead-stat' }, { command: 'analyze', experiment, analyzer: 'sensitivity', param },
    ]) {
      expect(validateCommandRequest(request)).toEqual(expect.any(String));
    }
    const cli = createGameCliDispatcher({ adapters: [] });
    expect(cli.dispatch({ command: 'unknown' }).error?.code).toBe('UNSUPPORTED_CAPABILITY');
  });

  it('does not advertise CDP fields for an isolated session when inspecting a local adapter', () => {
    const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
    const { commands } = cli.dispatch({ command: 'inspect', game }).data as {
      commands: Array<{ id: string; inputSchema: { required: string[]; properties: Record<string, unknown> } }>;
    };
    const state = commands.find((command) => command.id === 'query.state')!;
    expect(state.inputSchema.required).toContain('session');
    expect(state.inputSchema.properties).not.toHaveProperty('cdp');
    expect(commands.some((command) => command.id === 'capture')).toBe(false);
  });

  it('keeps query.actions reachable and routes analysis by experiment without requiring a second game id', () => {
    const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
    const server = createGameMcpServer(cli);
    cli.dispatch({ command: 'session.start', game, session });
    expect(server.handleRequest(call('game_query', { kind: 'actions', session })).result).toMatchObject({
      structuredContent: { ok: true, data: { availableActions: expect.arrayContaining([expect.objectContaining({ kind: 'choose_opening' })]) } },
    });
    const analysis = {
      experiment, analyzer: 'sensitivity', param, values: [10, 12, 15], metric: 'finalScore', requestId: 'measure',
    } as const;
    const rpc = server.handleRequest(call('game_validate', { kind: 'analyze', ...analysis }));
    const expected = cli.dispatch({ command: 'analyze', ...analysis });
    expect(expected.ok).toBe(true);
    expect(rpc.result).toMatchObject({ isError: false, structuredContent: expected });
  });
});

describe('MCP request boundaries', () => {
  it('rejects unknown tools, selectors and argument injection before dispatching a command', () => {
    const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
    const server = createGameMcpServer(cli);
    for (const request of [
      call('session.start', { game, session }),
      call('game_validate', { kind: 'session.start', game, session }),
      call('game_session', { op: ['start'], game, session }),
      call('game_session', { op: 'start', game, session, command: 'session.stop' }),
      call('game_session', { op: 'start', game, session, artifactDir: 'unexpected' }),
      call('game_inspect', null), call('game_inspect', []),
    ]) {
      expect(server.handleRequest(request)).toMatchObject({ id: 'client-1', error: { code: -32602 } });
    }
    expect(cli.manager.listSessions().data).toEqual([]);
    expect(() => mapMcpToolToDispatch('game_snapshot', { name: 'before', session })).toThrow();
  });

  it('keeps notifications silent and correlates errors even with a zero or null id', async () => {
    const server = createGameMcpServer(createGameCliDispatcher({ adapters: [] }));
    expect(server.handleRequest({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeUndefined();
    expect(await server.handleRequestAsync({ jsonrpc: '2.0', method: 'unknown' })).toBeUndefined();
    expect(server.handleRequest({ jsonrpc: '2.0', method: 'unknown', id: 0 })).toMatchObject({ id: 0, error: { code: -32601 } });
    expect(server.handleRequest({ jsonrpc: '2.0', method: 'tools/call', id: null })).toMatchObject({ id: null, error: { code: -32602 } });
    expect(server.handleRequest({ jsonrpc: '1.0', method: 'tools/list', id: 2 })).toMatchObject({ id: 2, error: { code: -32600 } });
    expect(server.handleRequest(null)).toMatchObject({ id: null, error: { code: -32600 } });
  });

  it('only routes explicit, supported visual requests to the async driver and preserves the RPC id on failure', async () => {
    const cli = createGameCliDispatcher({ adapters: [] });
    const server = createGameMcpServer(cli, async (request) => {
      if (request.command === 'capture') throw new Error('Disconnected');
      return { protocolVersion: 1, requestId: 'live', ok: true, data: request };
    });
    const visual = { game, mode: 'visual', cdp: 'http://127.0.0.1:9222' };
    const result = await server.handleRequestAsync(call('game_query', { ...visual, kind: 'state', fields: ['gold'] }));
    expect(result.result).toMatchObject({
      structuredContent: { data: { command: 'query.state', ...visual, fields: ['gold'] } },
    });
    for (const request of [call('game_capture', { game, mode: 'visual' }), call('game_capture', { ...visual, mode: 'headless' }),
      call('game_query', { ...visual, kind: 'actions', session }), call('game_inspect', { ...visual, cdp: ' ' })]) {
      expect(await server.handleRequestAsync(request)).toMatchObject({ error: { code: -32602 } });
    }
    expect(await server.handleRequestAsync(call('game_capture', visual))).toMatchObject({
      id: 'client-1', error: { code: -32603, message: 'Disconnected' },
    });
  });
});
