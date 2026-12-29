import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it, onTestFinished } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters, runCli, type DispatchRequest } from '@game-kit/game-cli';
import type * as GameCli from '@game-kit/game-cli';
import { createGameMcpServer } from '@game-kit/game-mcp';
import { projectContent } from '@game-kit/plugin-selector/generate';
import { prepareGameKitBundle } from '../scripts/gameKitBuild.mjs';
import { openContent } from '../packages/game-cli/src/contentStore';

const outpost = 'p1-2d-outpost';
const beacon = 'beacon-run';
const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
const request = (game: string, args: Partial<DispatchRequest>) => cli.dispatch({ command: 'content', game, ...args });
const price = { operation: 'update', target: 'items', where: { id: 'relic-compass' }, changes: { cost: 12 } };
const rare = { operation: 'update', target: 'weapons', where: { rarity: 'rare' }, changes: { attack: { multiply: 1.1 } } };
function temp() {
  const dir = mkdtempSync(join(tmpdir(), 'gk-content-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

it('discovers the permanent source, reverse dependencies and gated writes on MCP', () => {
  const rpc = createGameMcpServer(cli);
  const call = (args: object) => rpc.handleRequest({ jsonrpc: '2.0', id: 2, method: 'tools/call',
    params: { name: 'game_content', arguments: { game: outpost, ...args } } });
  expect(call({ group: 'items', id: 'relic-compass' }).result).toMatchObject({ structuredContent: { ok: true, data: {
    source: 'src/core/shop.json', writable: false, row: { cost: 15 }, incoming: expect.arrayContaining([expect.objectContaining({ id: 'ember-flask' })]),
  } } });
  const preview = request(outpost, { edit: price });
  expect(preview).toMatchObject({ ok: true, data: { changes: [{ before: { cost: 15 }, after: { cost: 12 } }] } });
  const { approval } = preview.data as { approval: unknown };
  expect(call({ edit: price, approve: approval }).result).toMatchObject({ isError: true, structuredContent: { error: { code: 'UNSUPPORTED_CAPABILITY' } } });
  expect(call({ edit: [price], undo: approval }).error?.code).toBe(-32602);
  expect(call({ group: 'items', source: '../other' }).error?.code).toBe(-32602);
});

it('generates read-only help, projects constraints and follows dependent rows across tables', async () => {
  for (const args of [[], ['content'], ['content', '--game', beacon]]) {
    const result = await runCli([...args, '--help'], cli);
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('content');
  }
  const help = await runCli(['content', '--game', outpost, '--help', '--undo', 'nonexistent.json'], cli);
  expect(help.response?.data).toMatchObject({ project: { writable: false, tables: { items: { key: 'id' } } } });
  const summary = request(outpost, { group: 'items', view: 'summary' });
  expect(summary.data).not.toHaveProperty('rows');
  const focus = request(outpost, { group: 'items', id: 'relic-compass', view: 'focus' });
  expect(focus.data).toMatchObject({ delete: false, constraints: { cost: { min: 1 } }, row: { cost: 15 } });
  expect(focus.data).not.toHaveProperty('definition');
  const full = request(outpost, { group: 'items', id: 'relic-compass', view: 'detail' });
  expect(JSON.stringify(focus.data).length).toBeLessThan(JSON.stringify(full.data).length);
  expect(request(outpost, { edit: price, view: 'trace' }).data).toMatchObject({ trace: { timingsMs: { candidate: expect.any(Number) } },
    impact: { affected: expect.arrayContaining([{ table: 'items', id: 'aegis-plate' }]), verification: expect.arrayContaining(['shop.old-save']) } });
  expect(request(beacon, { edit: { operation: 'update', target: 'feedback', where: { id: 'hit' }, changes: { label: '直击' } } }).data)
    .toMatchObject({ impact: { verification: ['source.revision', 'ui.viewports'] } });
  expect(request(outpost, { edit: price, verify: true }).ok).toBe(false);
});

it('uses identical row targets for declared Chinese intent and structured arithmetic, in source order', () => {
  const direct = request(beacon, { edit: rare });
  expect(direct).toMatchObject({ ok: true, data: { changes: [
    { id: 'tide', before: { attack: 100 }, after: { attack: 110 } }, { id: 'flare', before: { attack: 80 }, after: { attack: 88 } },
  ] } });
  const semantic = request(beacon, { intent: '把所有稀有武器的攻击力提高10%' });
  expect(semantic).toMatchObject({ ok: true, data: { changes: (direct.data as { changes: unknown }).changes } });
  const program = { version: 1, parameters: { price: { type: 'number', integer: true, min: 1 } }, steps: [
    { id: 'first', intent: '把远征罗盘的售价改为${price}' },
    { after: ['first'], when: { exists: '价格低于13金币的商品' }, intent: '把罗盘的价格增加1' },
  ] };
  expect(request(outpost, { program, args: { price: 12 } })).toMatchObject({ ok: true, data: {
    changes: [{ after: { cost: 12 } }, { before: { cost: 12 }, after: { cost: 13 } }],
  } });
});

it('verifies a proposed range correction and suppresses repairs that still break game rules', () => {
  const invalid = request(outpost, { edit: { ...price, changes: { cost: 0 } } });
  expect(invalid).toMatchObject({ ok: false, data: { valid: false, issues: [{ code: 'RANGE', actual: 0 }],
    repair: { verified: true, changes: [{ after: { cost: 1 } }] } } });
  expect(invalid.data).not.toHaveProperty('approval');
  const high = request(outpost, { edit: { ...price, changes: { cost: 999 } } });
  expect(high.error?.code).toBe('VALIDATION_FAILED');
  expect((high.data as { repair?: unknown }).repair).toBeUndefined();
  const broken = { operation: 'update', target: 'spawns', where: { id: 'first' }, changes: { enemy: 'missing' } };
  const batch = request(beacon, { edit: [rare, broken] });
  expect(batch).toMatchObject({ ok: false, data: { issues: [{ code: 'REFERENCE', table: 'spawns', id: 'first', field: 'enemy' }],
    repair: { verified: true, changes: [{ id: 'tide' }, { id: 'flare' }] } } });
  expect(request(beacon, { group: 'weapons', id: 'tide' }).data).toMatchObject({ row: { attack: 100 } });
});

it('checks final references across an ordered batch, rejects protected keys, unknown fields and budget bypasses', () => {
  const spawn = { operation: 'create', target: 'spawns', rows: [{ id: 'ebb', turn: 1, lane: 0, distance: 5, enemy: 'foam' }] };
  const enemy = { operation: 'create', target: 'enemies', rows: [{ id: 'foam', name: '泡沫', hp: 1, behavior: 'rush', child: '' }] };
  expect(request(beacon, { edit: [spawn, enemy] })).toMatchObject({ ok: true, data: { valid: true } });
  for (const edit of [
    { operation: 'delete', target: 'items', where: price.where }, { ...price, changes: { id: 'fake' } },
    { ...price, changes: { scorebonus: 1 } }, { ...price, where: {} }, { ...price, where: { id: 'ghost' } },
    { ...price, where: 'select items where true', extra: 'mistake' }, Array(17).fill(price),
  ]) expect(request(outpost, { edit }).ok).toBe(false);
  const spec = cli.manager.getAdapter(outpost)!.content!;
  const data = JSON.parse(readFileSync(resolve('games', outpost, spec.source), 'utf8'));
  const locked = { ...spec, tables: { items: { ...spec.tables.items!, protectedIds: ['relic-compass'] } } };
  expect(() => projectContent(locked, data, 'v1', { edit: price })).toThrow(/FORBIDDEN/);
});

it('recomputes approvals in the right project, handles contention, preserves later work and restores byte for byte', async () => {
  const base = temp();
  const project = join(base, 'one');
  const other = join(base, 'two');
  for (const dir of [project, other]) {
    cpSync(`games/${outpost}/src`, join(dir, 'src'), { recursive: true });
    cpSync(`games/${outpost}/package.json`, join(dir, 'package.json'));
  }
  async function external(dir: string) {
    const path = await prepareGameKitBundle(resolve('.'), 'api', outpost, dir);
    // The bundler embeds the chosen temporary project's registry at runtime.
    const api: typeof GameCli = await import(/* @vite-ignore */ pathToFileURL(path).href);
    return api.createGameCliDispatcher({ adapters: api.loadBuiltinGameAdapters(), allowContentWrites: true });
  }
  const host = await external(project);
  const file = join(project, 'src/core/shop.json');
  const original = readFileSync(file, 'utf8');
  const args = ['content', '--game', outpost, '--edit', JSON.stringify([price])];
  const preview = join(base, 'preview.json');
  const receipt = join(base, 'commit.json');
  expect((await runCli([...args, '--output', preview], host)).exitCode).toBe(0);
  const apply = [...args, '--approve', preview];
  expect((await runCli(apply, await external(other))).response?.error?.code).toBe('STALE_REVISION');
  expect((await runCli([...apply, '--output', file], host)).exitCode).not.toBe(0);
  expect(readFileSync(file, 'utf8')).toBe(original);
  writeFileSync(file + '.lock', 'owned');
  expect((await runCli(apply, host)).response?.error?.code).toBe('REQUEST_CONFLICT');
  rmSync(file + '.lock');
  writeFileSync(file, original + '\n');
  expect((await runCli(apply, host)).response?.error?.code).toBe('STALE_REVISION');
  writeFileSync(file, original);
  expect((await runCli([...apply, '--output', receipt], host)).response).toMatchObject({ ok: true, data: { applied: true } });
  const committed = readFileSync(file, 'utf8');
  expect(JSON.parse(committed).tables.items[0].cost).toBe(12);
  expect((await runCli(apply, host)).response?.error?.code).toBe('STALE_REVISION');
  const undo = ['content', '--game', outpost, '--undo', receipt];
  writeFileSync(file, committed + ' ');
  expect((await runCli(undo, host)).response?.error?.code).toBe('STALE_REVISION');
  expect(readFileSync(file, 'utf8')).toBe(committed + ' ');
  writeFileSync(file, committed);
  expect((await runCli(undo, host)).exitCode).toBe(0);
  expect(readFileSync(file, 'utf8')).toBe(original);
  const plan = join(base, 'standalone.json');
  const approvedFile = join(base, 'receipt.json');
  const scope = ['--game', outpost];
  const badEdit = JSON.stringify({ op: 'update', target: 'items', where: price.where, changes: price.changes });
  expect((await runCli(['content', 'preview', ...scope, '--edit', badEdit, '--output', plan], host)).response?.error?.code).toBe('INVALID_PLAN');
  expect((await runCli(['content', 'preview', ...scope, '--intent', '把远征罗盘的售价改为12', '--human', '--output', plan], host)).exitCode).toBe(0);
  const saved = JSON.parse(readFileSync(plan, 'utf8')).data;
  const submit = (apply: object) => host.dispatch({ command: 'content', game: outpost, apply });
  expect(submit({ ...saved, changes: [{ ...saved.changes[0], after: { cost: 19 } }] }).error?.code).toBe('STALE_REVISION');
  expect(submit({ ...saved, request: { ...saved.request, undo: saved.approval } }).ok).toBe(false);
  expect(submit({ ...saved, request: { intent: '把远征罗盘的售价改为11' } }).ok).toBe(false);
  expect(request(outpost, { apply: saved }).error?.code).toBe('UNSUPPORTED_CAPABILITY');
  expect((await runCli(['content', 'preview', ...scope, '--edit', JSON.stringify(price), '--approve', preview], host)).exitCode).toBe(2);
  expect(readFileSync(file, 'utf8')).toBe(original);
  expect((await runCli(['content', 'apply', plan, ...scope, '--output', approvedFile, '--view', 'focus'], host)).response)
    .toMatchObject({ ok: true, data: { changed: 1, applied: true, undo: { before: saved.revision } } });
  expect(JSON.parse(readFileSync(file, 'utf8')).tables.items[0].cost).toBe(12);
  expect(submit(saved).error?.code).toBe('STALE_REVISION');
  expect((await runCli(['content', 'undo', approvedFile, ...scope], host)).exitCode).toBe(0);
  expect(readFileSync(file, 'utf8')).toBe(original);
  const spec = cli.manager.getAdapter(outpost)!.content!;
  expect(() => openContent(project, outpost, { ...spec, source: '../two/src/core/shop.json' })).toThrow(/FORBIDDEN/);
});
