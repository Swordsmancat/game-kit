import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it, onTestFinished } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters, runCli } from '@game-kit/game-cli';
import { createGameMcpServer } from '@game-kit/game-mcp';
import { prepareGameKitBundle } from '../scripts/gameKitBuild.mjs';
import { contentDiff } from '../packages/game-cli/src/contentDiff';

const browser = it.runIf(process.platform === 'win32' || process.env.E2E_CHANNEL);
const game = 'beacon-run';
const adapters = loadBuiltinGameAdapters();
const read = (file: string) => readFileSync(file, 'utf8');

async function copy() {
  const dir = mkdtempSync(join(tmpdir(), 'direct-game-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  const project = join(dir, 'project');
  for (const name of ['src', 'package.json', 'content.json', 'index.html']) {
    cpSync(join('experiments/beacon-run', name), join(project, name), { recursive: true });
  }
  const path = await prepareGameKitBundle(resolve('.'), 'api', game, project);
  const api: typeof import('@game-kit/game-cli') = await import(/* @vite-ignore */ pathToFileURL(path).href);
  const host = api.createGameCliDispatcher({ adapters: api.loadBuiltinGameAdapters() });
  const content = join(project, 'content.json');
  const original = read(content);
  const previous = join(dir, 'before.json');
  async function run(...args: string[]) {
    const result = await runCli(['content', '--game', game, ...args], host);
    const data = JSON.parse(result.stdout).data;
    if (data?.verification?.evidence) onTestFinished(() => rmSync(join(data.verification.evidence, '..'), { recursive: true, force: true }));
    expect(existsSync(join(project, '.local'))).toBe(false);
    expect(data?.undo).toBeUndefined();
    return { ...result, data };
  }
  return { project, content, previous, original, run, host, api };
}

it('compares stable keys across removal, insertion and mutation without treating insertion as a reorder', () => {
  const spec = adapters.find(adapter => adapter.id === game)!.content!;
  const before = JSON.parse(read('experiments/beacon-run/content.json'));
  const after = structuredClone(before);
  const rows = after.tables.spawns;
  const [deleted] = rows.splice(1, 1);
  rows[0].lane = 0;
  rows.unshift({ ...deleted, id: 'visitor' });
  expect(contentDiff(spec, before, after)).toMatchObject({ reordered: [], changes: [
    { id: deleted.id, before: deleted }, { id: 'visitor', index: 0 }, { id: 'first', after: { lane: 0 } },
  ] });
  rows.reverse();
  expect(contentDiff(spec, before, after).reordered).toEqual(['spawns']);
});

it('accepts MCP snapshots without write access, rejects tampering, mixed writes and ambiguous scope', async () => {
  const rpc = createGameMcpServer(createGameCliDispatcher({ adapters }));
  const call = (args: object) => rpc.handleRequest({ jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: { name: 'game_content', arguments: { game, ...args } } });
  const snapshot = call({ view: 'snapshot' }).result as { structuredContent: { data: Record<string, unknown> } };
  const previous = snapshot.structuredContent.data;
  expect(call({ verify: true, previous }).result).toMatchObject({ structuredContent: { ok: true, data: {
    applied: false, writable: false, unchanged: true, files: [], changes: [], baseline: { kind: 'snapshot' },
  } } });
  expect(call({ verify: true, previous: { ...previous, files: {} } }).result).toMatchObject({ isError: true });
  expect(call({ verify: true, previous, game: 'p1-2d-outpost' }).result).toMatchObject({ isError: true });
  expect(call({ verify: true, previous, edit: { operation: 'update' } }).error?.code).toBe(-32602);
  expect(call({ view: 'guide', undo: { transaction: 'bad' } }).error?.code).toBe(-32602);
  expect(call({ view: 'snapshot', group: 'spawns' }).result).toMatchObject({ isError: true });
  expect((await runCli(['content', 'verify', '--game', game, '--apply', 'no-file'])).response?.error?.code).toBe('INVALID_PLAN');
});

it('rejects unavailable baselines and bad references, marks unknown sources and reordering uncovered', async () => {
  const { run, content, previous, original, project } = await copy();
  expect((await run('verify')).response?.error?.message).toContain('--previous');
  expect((await run('snapshot', '--output', previous)).exitCode).toBe(0);
  const verify = () => run('verify', '--previous', previous);
  writeFileSync(content, original + '\n');
  expect((await verify()).data.unchanged).toBe(true);
  const draft = JSON.parse(original);
  draft.tables.spawns[0].enemy = 'missing';
  writeFileSync(content, JSON.stringify(draft));
  expect((await verify()).response).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' }, data: { issues: [expect.objectContaining({ code: 'REFERENCE' })] } });
  expect(read(content)).toEqual(JSON.stringify(draft));
  writeFileSync(content, original);
  writeFileSync(join(project, 'src/unknown.ts'), 'export const x = 1;');
  const missing = await verify();
  expect(missing.response).toMatchObject({ ok: false, data: { files: ['src/unknown.ts'], verification: { status: 'unverified' } } });
  rmSync(join(project, 'src/unknown.ts'));
  const reordered = JSON.parse(original);
  reordered.tables.weapons.reverse();
  writeFileSync(content, JSON.stringify(reordered));
  expect((await verify()).response).toMatchObject({ ok: false, data: { reordered: ['weapons'], verification: { status: 'unverified' } } });
}, 15000);

it('checks the whole working copy against the expected fields and never conceals a second edit', async () => {
  const { run, project, content, original, previous, host } = await copy();
  expect((await run('snapshot', '--output', previous)).exitCode).toBe(0);
  const check = (...fields: string[]) => run('verify', '--previous', previous, '--group', 'feedback', '--id', 'hit',
    '--fields', fields.join(','), '--view', 'summary');
  expect((await check('label')).data.scope).toMatchObject({ ok: false, matched: false, missingFields: ['label'] });
  for (const fields of [['label', 'label'], ['id'], ['typo']]) {
    expect((await check(...fields)).response?.error?.code).toBe('INVALID_PLAN');
  }
  const draft = JSON.parse(original);
  draft.tables.feedback[0].label = '直击';
  draft.tables.feedback[0].color = '#ffffff';
  draft.tables.weapons[0].attack += 1;
  draft.tables.spawns.reverse();
  const changed = JSON.stringify(draft);
  writeFileSync(content, changed);
  writeFileSync(join(project, 'src/new.ts'), 'export const extra = true;');
  const conflict = await check('label');
  expect(conflict.response).toMatchObject({ ok: false, error: { code: 'ASSERTION_FAILED' }, data: { applied: false,
    scope: { ok: false, matched: true, outside: [{ table: 'weapons', id: 'tide' }, { table: 'feedback', fields: ['color'] }],
      files: ['src/new.ts'], reordered: ['spawns'] } } });
  expect(conflict.data.verification).toBeUndefined();
  const rpc = createGameMcpServer(host);
  const call = (args: object) => rpc.handleRequest({ jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: { name: 'game_content', arguments: { game, verify: true, previous: JSON.parse(read(previous)).data, ...args } } });
  expect(call({ group: 'weapons', id: 'flare' }).result).toMatchObject({ isError: true, structuredContent: { data: {
    scope: { matched: false, outside: expect.arrayContaining([expect.objectContaining({ id: 'tide' })]) } } } });
  expect(call({ fields: ['attack'] }).error?.code).toBe(-32602);
  expect(call({ group: 'weapons', edit: { operation: 'update' } }).error?.code).toBe(-32602);
  expect(read(content)).toBe(changed);
});

browser('verifies the actual edited JSON without a transaction, then detects a code-only rendering regression', async () => {
  const { run, content, previous, original, project } = await copy();
  const draft = JSON.parse(original);
  draft.tables.feedback[0].label = '直击';
  writeFileSync(previous, original);
  writeFileSync(content, JSON.stringify(draft));
  const validated = await run('verify', '--previous', previous, '--group', 'feedback', '--id', 'hit', '--fields', 'label');
  expect(validated.data.scope).toMatchObject({ ok: true, group: 'feedback', fields: ['label'] });
  expect(validated.response).toMatchObject({ ok: true, data: { applied: false, baseline: { kind: 'document' },
    changes: [{ id: 'hit', before: { label: '命中' }, after: { label: '直击' } }],
    impact: { verification: ['source.revision', 'ui.viewports'] }, verification: { environment: 'workspace', status: 'passed' } } });
  const snapshot = previous + '.snapshot';
  expect((await run('snapshot', '--output', snapshot)).exitCode).toBe(0);
  const main = join(project, 'src/main.ts');
  const broken = read(main).replace("get('feedback').textContent = state.feedback;", "get('feedback').textContent = '过期';");
  writeFileSync(main, broken);
  const result = await run('verify', '--previous', snapshot, '--view', 'summary');
  expect(result.exitCode).not.toBe(0);
  expect(result.data.verification.checks.find((item: { id: string }) => item.id === 'ui.viewports').reason).toBeTruthy();
  expect(result.data).toMatchObject({ changes: [], files: ['src/main.ts'], verification: { environment: 'workspace', status: 'failed',
    checks: expect.arrayContaining([expect.objectContaining({ id: 'ui.viewports', status: 'failed' })]) } });
  expect(read(main)).toBe(broken);
  expect(read(content)).toBe(JSON.stringify(draft));
}, 45000);

it('uses the project subdirectory at Git HEAD, including staged and untracked code changes', async () => {
  const { project, original, content, run, api, host } = await copy();
  const root = resolve(project, '..');
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  git('init', '--quiet');
  // Import a fixture tree into this temporary repository only.
  const sources = readdirSync(join(project, 'src'), { recursive: true, withFileTypes: true }).filter(file => file.isFile())
    .map(file => join(file.parentPath, file.name).slice(project.length + 1).replaceAll('\\', '/'));
  const tree = ['content.json', 'index.html', ...sources].map(name => {
    const text = read(join(project, name));
    return `M 100644 inline project/${name}\ndata ${Buffer.byteLength(text)}\n${text}\n`;
  }).join('');
  execFileSync('git', ['fast-import', '--quiet'], { cwd: root,
    input: `commit refs/heads/fixture\ncommitter Fixture <fixture@example.invalid> 1000000000 +0000\ndata 4\nbase\n${tree}\ndone\n` });
  git('symbolic-ref', 'HEAD', 'refs/heads/fixture');
  git('read-tree', 'HEAD');
  const other = adapters.find(adapter => !adapter.content)!;
  const workspace = api.createGameCliDispatcher({ adapters: [...host.manager.listAdapters(), other] });
  const verify = async () => (await runCli(['content', 'verify'], workspace)).response!;
  expect(await verify()).toMatchObject({ ok: true, data: { applied: false, unchanged: [game], projects: [], skipped: [other.id] } });
  const none = api.createGameCliDispatcher({ adapters: [other] });
  expect((await runCli(['content', 'verify'], none)).response?.error?.code).toBe('UNSUPPORTED_CAPABILITY');
  const rpc = createGameMcpServer(workspace);
  const call = (args: object) => rpc.handleRequest({ jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: { name: 'game_content', arguments: args } });
  expect(call({ verify: true }).result).toMatchObject({ structuredContent: { ok: true, data: { unchanged: [game] } } });
  expect(call({ verify: true, previous: JSON.parse(original) }).error?.code).toBe(-32602);
  expect(call({ verify: true, group: 'feedback' }).error?.code).toBe(-32602);
  expect(call({ verify: false }).result).toMatchObject({ isError: true });
  writeFileSync(content, original + '\n');
  const path = join(project, 'src/unknown.ts');
  writeFileSync(path, 'export const x = 1;');
  git('update-index', '--add', 'project/src/unknown.ts');
  writeFileSync(join(project, 'src/untracked.ts'), 'export const y = 2;');
  const result = await run('verify');
  expect(result.data).toMatchObject({ baseline: { kind: 'git' }, changes: [], files: ['src/unknown.ts', 'src/untracked.ts'],
    verification: { status: 'unverified' } });
  expect(result.data.files).not.toContain('content.json');
  expect(read(content)).toBe(original + '\n');
  const failed = await verify();
  expect(failed).toMatchObject({ ok: false, data: { unchanged: [], skipped: [other.id], projects: [
    { game, ok: false, data: { files: ['src/unknown.ts', 'src/untracked.ts'], verification: { status: 'unverified' } } },
  ] } });
  const data = failed.data as { projects: { data: { verification: { evidence: string } } }[] };
  rmSync(join(data.projects[0]!.data.verification.evidence, '..'), { recursive: true, force: true });
}, 30000);
