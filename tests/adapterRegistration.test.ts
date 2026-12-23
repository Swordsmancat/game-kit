import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  createGameCliDispatcher,
  discoverWorkspaceAdapterManifests,
  loadBuiltinGameAdapters,
  sendDaemonRequest,
  startLocalDaemon,
  writeArtifactJson,
} from '@game-kit/game-cli';
import { prepareGameKitBundle } from '../scripts/gameKitBuild.mjs';

const repoRoot = resolve(import.meta.dirname, '..');

function tempRoot() {
  const dir = mkdtempSync(join(tmpdir(), 'game-kit-registry-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function inspectGames(root: string, mcp = false): Promise<string[]> {
  const bundle = await prepareGameKitBundle(root, mcp ? 'mcp' : 'cli');
  const request = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'game_inspect', arguments: {} } };
  const output = execFileSync(process.execPath, mcp ? [bundle] : [bundle, 'inspect'], {
    cwd: root, encoding: 'utf8', input: mcp ? `${JSON.stringify(request)}\n` : '',
  });
  const response = JSON.parse(output);
  const result = mcp ? response.result.structuredContent : response;
  return result.data.games.map((game: { id: string }) => game.id).sort();
}

describe('workspace adapter registration', () => {
  it('instantiates discovered games synchronously for Vitest, including both workspace roots', () => {
    const ids = loadBuiltinGameAdapters().map((adapter) => adapter.id);
    expect(ids).toEqual(discoverWorkspaceAdapterManifests(repoRoot).map((manifest) => manifest.id));
    expect(ids).toEqual(expect.arrayContaining(['p1-2d-outpost', 'p1-3d-explorer']));
  });

  it('bundles custom entry points and picks up added and removed adapters in a warm CLI cache', async () => {
    const root = tempRoot();
    symlinkSync(join(repoRoot, 'packages'), join(root, 'packages'), 'junction');
    const source = join(repoRoot, 'games/p1-2d-outpost/src/dev/adapter.ts').replaceAll('\\', '/');
    const factory = (id: string) => `
      import { createOutpostDevAdapter } from ${JSON.stringify(source)};
      export function createTestDevAdapter() { return { ...createOutpostDevAdapter(), id: '${id}' }; }
    `;
    const experiment = join(root, 'experiments', 'custom');
    mkdirSync(experiment, { recursive: true });
    writeFileSync(join(experiment, 'package.json'), JSON.stringify({ gameKit: { id: 'arena', devAdapter: './tools.ts' } }));
    writeFileSync(join(experiment, 'tools.ts'), factory('arena'));
    expect(await inspectGames(root)).toEqual(['arena']);

    const conventional = join(root, 'games', 'third', 'src', 'dev', 'adapter.ts');
    mkdirSync(dirname(conventional), { recursive: true });
    writeFileSync(conventional, factory('third'));
    expect(await inspectGames(root)).toEqual(['arena', 'third']);
    expect(await inspectGames(root, true)).toEqual(['arena', 'third']);
    const single = await prepareGameKitBundle(root, 'cli', 'third');
    writeFileSync(join(experiment, 'tools.ts'), 'throw new Error("must not load an unrelated game");');
    const inspect = (bundle: string) => JSON.parse(execFileSync(process.execPath, [bundle, 'inspect'], { cwd: root, encoding: 'utf8' })).data.games;
    expect(inspect(await prepareGameKitBundle(root, 'cli', 'third'))).toMatchObject([{ id: 'third' }]);
    expect(inspect(await prepareGameKitBundle(root, 'cli', '../unknown'))).toEqual([]);
    expect(inspect(single)).toMatchObject([{ id: 'third' }]);
    writeFileSync(join(experiment, 'tools.ts'), factory('arena'));
    rmSync(conventional);
    expect(inspect(await prepareGameKitBundle(root, 'cli', 'third'))).toEqual([]);
    expect(await inspectGames(root)).toEqual(['arena']);
  });
});

describe('artifact isolation', () => {
  it('preserves previous payloads across explicit, colliding and traversal-shaped IDs', () => {
    const root = tempRoot();
    const base = join(root, 'artifacts');
    const ids = ['same', 'same', 'a:b', 'a/b', '.', '..', '../outside', '..\\outside', 'CON', 'x'.repeat(500)];
    const paths = ids.map((id, index) => writeArtifactJson(base, id, 'repro.json', { index }));
    paths.forEach((file, index) => {
      expect(dirname(dirname(resolve(file)))).toBe(base);
      expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ index });
    });
    for (const filename of ['../outside.json', '..\\outside.json', '/outside.json', 'C:stream.json', 'NUL.json']) {
      expect(() => writeArtifactJson(base, 'same', filename, {})).toThrow(/filename/);
    }
  });
});

describe('local daemon boundaries', () => {
  it('continues after malformed lines and reports an incomplete final frame', async () => {
    const daemon = await startLocalDaemon(createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() }));
    onTestFinished(() => daemon.close());
    const client = connect({ host: daemon.host, port: daemon.port });
    client.setEncoding('utf8');
    client.end('invalid\nnull\r\n{"command":"inspect","requestId":"正常"}\r\n{"command":"inspect"}');
    let response = '';
    for await (const chunk of client) response += chunk;
    const replies = response.trim().split('\n').map((line) => JSON.parse(line));
    expect(replies).toMatchObject([
      { ok: false, error: { code: 'INVALID_PLAN' } },
      { ok: false, error: { code: 'INVALID_PLAN' } },
      { ok: true, requestId: '正常' },
      { ok: false, error: { code: 'INVALID_PLAN' } },
    ]);
  });

  it('bounds unterminated requests without dropping the listening server', async () => {
    const daemon = await startLocalDaemon(createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() }));
    onTestFinished(() => daemon.close());
    const client = connect({ host: daemon.host, port: daemon.port });
    client.setEncoding('utf8');
    client.end(Buffer.alloc(1024 * 1024 + 1, 'x'));
    let response = '';
    for await (const chunk of client) response += chunk;
    expect(JSON.parse(response)).toMatchObject({ ok: false, error: { code: 'INVALID_PLAN', message: expect.stringMatching(/exceeds/) } });
    expect((await sendDaemonRequest(daemon.port, { command: 'inspect' })).ok).toBe(true);
  });

  it('writes repros only under the daemon-owned root', async () => {
    const root = tempRoot();
    const defaultArtifactDir = join(root, 'owned');
    const daemon = await startLocalDaemon(createGameCliDispatcher({ adapters: loadBuiltinGameAdapters(), defaultArtifactDir }));
    onTestFinished(() => daemon.close());
    const artifactDir = join(root, 'redirect');
    const response = await sendDaemonRequest(daemon.port, {
      command: 'execute', game: 'p1-2d-outpost', artifactDir, includeRepro: true,
      plan: { steps: [{ action: { kind: 'choose_opening', doctrine: 'merchant' } }] },
    });
    const file = response.artifacts!.repro!;
    expect(dirname(dirname(resolve(file)))).toBe(defaultArtifactDir);
    expect(existsSync(file)).toBe(true);
    expect(existsSync(artifactDir)).toBe(false);
  });

  it('rejects external hosts and bounds requests to an unresponsive loopback endpoint', async () => {
    const server = createServer((socket) => socket.resume());
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    onTestFinished(() => { server.close(); });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected TCP address');
    const request = { command: 'inspect' };
    await expect(sendDaemonRequest(address.port, request, 'example.invalid')).rejects.toThrow(/loopback/);
    await expect(sendDaemonRequest(address.port, request, '127.0.0.1', 50)).rejects.toMatchObject({ code: 'ETIMEDOUT' });
  });
});
