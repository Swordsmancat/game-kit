import { expect, it } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters, runCli } from '@game-kit/game-cli';
import { createGameMcpServer } from '@game-kit/game-mcp';
import type { ContentDocument, ProjectContent } from '@game-kit/plugin-selector/pure';
import { checkContent, projectContent } from '@game-kit/plugin-selector/generate';
import { describeContent } from '../packages/game-cli/src/contentView';

const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
const beacon = 'beacon-run';
const outpost = 'p1-2d-outpost';

it('finds an item and previews a real price edit from CLI discovery without separate schema lookups', async () => {
  const guide = await runCli(['content', 'guide', 'items', 'relic-compass', '--game', outpost], cli);
  expect(guide.response).toMatchObject({ ok: true, data: {
    writable: false, key: 'id', row: { id: 'relic-compass', cost: 15 }, required: true, locked: false, delete: false,
    constraints: { cost: { type: 'number', integer: true, min: 1, max: 60 }, requires: { references: 'items', optional: true } },
    incoming: expect.arrayContaining([expect.objectContaining({ id: 'ember-flask', field: 'requires' })]),
    next: { cli: { preview: expect.stringContaining('content preview') }, mcp: expect.stringContaining('game_content') },
  } });
  const { edits } = guide.response!.data as { edits: { update: object } };
  expect(edits).not.toHaveProperty('delete');
  const edit = { ...edits.update, changes: { cost: 12 } };
  const preview = await runCli(['content', 'preview', '--game', outpost, '--edit', JSON.stringify(edit)], cli);
  expect(preview.response).toMatchObject({ ok: true, data: { changes: [{ id: 'relic-compass', after: { cost: 12 } }] } });
  const help = await runCli(['content', '--game', outpost, '--help', '--group', 'items', '--id', 'relic-compass'], cli);
  expect(help.response?.data).toEqual(guide.response?.data);
});

it('resolves the file name only in an unambiguous read-only guide and uses the actual edit target', async () => {
  for (const group of ['shop', 'shop.json']) {
    const guide = await runCli(['content', 'guide', group, 'relic-compass', '--game', outpost], cli);
    expect(guide.response).toMatchObject({ ok: true, data: { group: 'items', row: { cost: 15 },
      edits: { update: { target: 'items', where: { id: 'relic-compass' } } } } });
  }
  expect((await runCli(['content', 'guide', 'content', '--game', beacon], cli)).response?.ok).toBe(false);
  expect((await runCli(['content', 'guide', 'invented', '--game', outpost], cli)).response?.ok).toBe(false);
  const edit = { operation: 'update', target: 'shop', where: { id: 'relic-compass' }, changes: { cost: 12 } };
  expect((await runCli(['content', 'preview', '--game', outpost, '--edit', JSON.stringify(edit)], cli)).response?.ok).toBe(false);
});

it('locates names and IDs without treating incoming references as additional targets', async () => {
  const find = async (text: string, ...args: string[]) => (await runCli(['content', 'find', text, '--game', outpost, ...args], cli)).response;
  for (const text of ['罗盘', 'RELIC-COMPASS', 'relic compass']) {
    expect(await find(text)).toMatchObject({ ok: true, data: { total: 1, source: 'src/core/shop.json',
      matches: [{ group: 'items', id: 'relic-compass', pointer: '/tables/items/0', row: { cost: 15 },
        writableFields: expect.arrayContaining(['cost']) }] } });
  }
  expect(await find('missing')).toMatchObject({ ok: true, data: { total: 0, matches: [] } });
  expect(await find('罗盘', '--group', 'invalid')).toMatchObject({ ok: false });
  const rpc = createGameMcpServer(cli);
  const call = (args: object) => rpc.handleRequest({ jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: { name: 'game_content', arguments: { game: beacon, query: 'rare', ...args } } });
  expect(call({}).result).toMatchObject({ structuredContent: { data: { total: 2,
    matches: [{ id: 'tide', matched: 'rarity' }, { id: 'flare', matched: 'rarity' }] } } });
  expect(call({ query: '稀有' }).result).toMatchObject({ structuredContent: { data: {
    matches: [{ id: 'tide', row: { attack: 100 } }, { id: 'flare', row: { attack: 80 } }] } } });
  expect(call({ group: 'enemies' }).result).toMatchObject({ structuredContent: { data: { total: 0 } } });
  expect(call({ undo: { transaction: 'bad' } }).error?.code).toBe(-32602);
  expect(call({ verify: true }).error?.code).toBe(-32602);
});

it('shows actual table keys, editable fields and the read-only direct verification path', async () => {
  const guide = await runCli(['content', 'guide', '--game', beacon], cli);
  expect(guide.response?.data).toMatchObject({ tables: {
    weapons: { key: 'id', keys: expect.arrayContaining(['tide']), writable: expect.arrayContaining(['attack']) },
    feedback: { create: false, delete: false, keys: ['hit'] },
  } });
  for (const subcommand of ['guide', 'snapshot', 'verify']) {
    const help = await runCli(['content', subcommand, '--help'], cli);
    expect(help.response).toMatchObject({ ok: true, data: { guide: expect.stringContaining('content guide'),
      direct: { baseline: expect.stringContaining('Git HEAD'), verify: expect.stringContaining('--previous') } } });
  }
});

it('can explain a read-only comparison even before there is a usable project baseline', async () => {
  const args = ['--game', 'not-installed', '--previous', 'not-created.json', '--help'];
  for (const action of ['snapshot', 'verify']) {
    const result = await runCli(['content', action, ...args], cli);
    expect(result.response).toMatchObject({ ok: true, data: { direct: {
      snapshot: expect.stringContaining('--output'), verify: expect.stringContaining('--previous'),
    } } });
    expect(result.response?.data).not.toHaveProperty('steps');
  }
});

it('uses the same guide for MCP, with live reference choices and complete creatable rows', () => {
  const rpc = createGameMcpServer(cli);
  const call = (args: object) => rpc.handleRequest({ jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: { name: 'game_content', arguments: { game: beacon, ...args } } });
  const { result } = call({ view: 'guide', group: 'enemies' });
  expect(result).toMatchObject({ structuredContent: { ok: true, data: {
    writable: false, rows: expect.arrayContaining([expect.objectContaining({ id: 'shell', child: 'shard' })]),
    constraints: { behavior: { values: expect.arrayContaining(['split', 'rush']) } },
    references: { enemies: { keys: expect.arrayContaining(['skiff', 'shard']) } },
  } } });
  const { structuredContent: { data: { edits } } } = result as { structuredContent: { data: { edits: { create: object } } } };
  expect(edits).not.toHaveProperty('delete'); // All current enemies are referenced by spawns.
  expect(call({ edit: edits.create }).result).toMatchObject({ structuredContent: { ok: true, data: {
    valid: true, changes: [{ table: 'enemies', after: { behavior: 'rush', child: '' } }],
  } } });
  expect(call({ view: 'guide', edit: edits.create }).error?.code).toBe(-32602);
});

it('honors numeric keys, locked and required records and omits infeasible edits', () => {
  const spec: ProjectContent = { source: 'data.json', domain: 'inventory', maxChanges: 3, tables: {
    stock: { schema: { key: 'sku', facts: { sku: 'number', active: 'boolean' } },
      fields: { sku: { min: 0, max: 3, integer: true }, active: { writable: true } },
      create: true, delete: true, protectedIds: [1], requiredIds: [2], checks: [], consumers: [] },
  } };
  const doc: ContentDocument = { version: 1, tables: { stock: [{ sku: 1, active: true }, { sku: 0, active: false }, { sku: 2, active: false }] } };
  const { links } = checkContent(spec, doc);
  const query = (id?: string) => describeContent(spec, doc, links, { command: 'content', group: 'stock', view: 'guide', id });
  const locked = query('1');
  expect(locked).toMatchObject({ locked: true, delete: false, writableFields: [], constraints: { active: { writable: false } } });
  expect(locked).toHaveProperty('edits', {});
  expect(query('2')).toMatchObject({ required: true, delete: false, writableFields: ['active'] });
  const table = query();
  if (!('edits' in table) || !table.edits?.update) throw new Error('Missing editable table');
  const { edits } = table;
  expect(edits).toMatchObject({ update: { where: { sku: 0 }, changes: { active: false } }, delete: { where: { sku: 0 } } });
  const plan = projectContent(spec, doc, 'rev', { edit: [edits.create, { ...edits.update, changes: { active: true } }, edits.delete] });
  expect(plan.changes).toMatchObject([{ id: 3 }, { id: 0, after: { active: true } }, { id: 0, before: { active: true } }]);
});

it('seeds an empty table with allowed values and a live foreign key', () => {
  const spec: ProjectContent = { domain: 'catalog', source: 'content.json', maxChanges: 1, tables: {
    owners: { schema: { key: 'code', facts: { code: 'number' } }, fields: {}, checks: [], consumers: [] },
    goods: { schema: { key: 'slug', facts: { slug: 'string', owner: 'number', mode: 'string', qty: 'number' },
      terms: { facts: { mode: { values: { buy: ['买入'] } } } } },
      fields: { owner: { writable: true, references: 'owners' }, mode: { writable: true }, qty: { writable: true, min: 1, integer: true } },
      checks: [], consumers: [], create: true, protectedIds: ['new-item'] },
  } };
  const doc: ContentDocument = { version: 1, tables: { owners: [{ code: 9 }], goods: [] } };
  const guide = describeContent(spec, doc, [], { command: 'content', view: 'guide', group: 'goods' });
  if (!('edits' in guide) || !guide.edits?.create) throw new Error('Missing creation example');
  const plan = projectContent(spec, doc, 'rev', { edit: guide.edits.create });
  expect(plan.issues).toEqual([]);
  expect(plan.candidate.tables.goods).toMatchObject([{ owner: 9, qty: 1, mode: 'buy' }]);
});

it('bounds catalogs and large or sensitive cells, with explicit omissions and direct access by key', () => {
  const spec: ProjectContent = { domain: 'generic', source: 'content.json', maxChanges: 8, tables: {
    products: { schema: { key: 'sku', facts: { sku: 'string', name: 'string', note: 'string', apiKey: 'string' } },
      fields: { name: { writable: true } }, checks: [], consumers: [] },
  } };
  const note = 'x'.repeat(10000);
  const products = Array.from({ length: 200 }, (_, i) => ({ sku: `p${i}`, name: `item-${i}`, note, apiKey: 'never-show' }));
  const doc: ContentDocument = { version: 1, tables: { products } };
  const query = { command: 'content', view: 'guide' } as const;
  const overview = describeContent(spec, doc, [], query);
  expect(overview).toMatchObject({ tables: { products: { count: 200, key: 'sku', omitted: expect.any(Number) } } });
  const guide = describeContent(spec, doc, [], { ...query, group: 'products' });
  expect(guide).toMatchObject({ count: 200, omitted: { fields: 1, rows: expect.any(Number), cells: expect.any(Number) } });
  const text = JSON.stringify(guide);
  expect(text).not.toContain('never-show');
  const find = (query: string) => describeContent(spec, doc, [], { command: 'content', query });
  expect(find('never-show')).toMatchObject({ total: 0 });
  expect(find('p')).toMatchObject({ total: 200, omitted: { matches: 188 } });
  products.reverse();
  const result = find('p1');
  if (!('matches' in result)) throw new Error('Missing search results');
  expect(result.matches[0]).toMatchObject({ id: 'p1', pointer: '/tables/products/198' });
  expect(JSON.stringify(result)).not.toContain('never-show');
  expect(text.length).toBeLessThan(4000);
  expect(describeContent(spec, doc, [], { ...query, group: 'products', id: 'p199' }))
    .toMatchObject({ row: { sku: 'p199', name: 'item-199' }, edits: { update: { where: { sku: 'p199' } } } });
});
