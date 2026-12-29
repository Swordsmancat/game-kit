import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters, runCli } from '@game-kit/game-cli';
import { createGameMcpServer } from '@game-kit/game-mcp';
import { createSelectorLanguage, spatialDomain, spatialKinds, spatialView, type SelectorOptions, type SpatialRow } from '@game-kit/plugin-selector/pure';
import { generateSelector, selectInContext } from '@game-kit/plugin-selector/generate';
import map from '../packages/plugin-selector/examples/map.json';
import arena from '../packages/plugin-selector/examples/arena.json';

const language = createSelectorLanguage({ domains: { [spatialDomain]: spatialKinds } });
const river = '找出地图上靠近河流的建筑';
const south = '从这些建筑中选出屋顶朝南的';
const mark = '把其中面积最大的三个标记出来';
const file = 'packages/plugin-selector/examples/map.json';

function directory() {
  const dir = mkdtempSync(join(tmpdir(), 'selector-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function payload(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Expected JSON object, got ${JSON.stringify(value)}`);
  return Object.fromEntries(Object.entries(value));
}

describe('selector context', () => {
  it('replays named scopes with their original membership, including an empty selection', () => {
    const view = spatialView(map.rows, map.board, 'map:1');
    const first = selectInContext(language, view, { intent: river, saveAs: 'bank' });
    const second = selectInContext(language, view, { intent: south }, first.context);
    const third = selectInContext(language, view, { intent: '其中面积最大的三个' }, second.context);
    expect(third.selection.yes).toEqual([1, 3, 4]);
    expect(selectInContext(language, view, { intent: '刚才选中的那些' }, third.context).selection.yes).toEqual([1, 3, 4]);
    const empty = selectInContext(language, view, { intent: '其中朝北的' }, second.context);
    expect(selectInContext(language, view, { intent: '其中面积最大的三个' }, empty.context).selection.yes).toEqual([]);
    expect(selectInContext(language, view, { intent: '朝北的', from: 'bank' }, empty.context).selection.yes).toEqual([5]);
    expect(() => selectInContext(language, view, { intent: '其中朝北的' })).toThrow(/UNRESOLVED.*from/);
    expect(() => selectInContext(language, view, { intent: '朝北的', from: 'missing' }, first.context)).toThrow(/UNRESOLVED.*from/);
    expect(() => selectInContext(language, view, { intent: south }, { ...first.context, yes: [6] })).toThrow(/INVALID/);
    expect(() => selectInContext(language, { ...view, id: 'map:2' }, { intent: south }, first.context)).toThrow(/STALE/);
  });

  it('returns actionable choices through MCP and uses the chosen sort fact in CLI', async () => {
    const game = 'rail-breach';
    const adapter = loadBuiltinGameAdapters([], game)[0]!;
    const selectors = createSelectorLanguage({ domains: { navigation: { unit: {
      key: 'id', facts: { id: 'number', direct: 'number', path: 'number' }, terms: { names: ['单位'], facts: {
        direct: { names: ['直线距离'], asc: ['最近'] }, path: { names: ['可行走距离'], asc: ['最近'] },
      } },
    } } } });
    const cli = createGameCliDispatcher({ adapters: [{ ...adapter, selectors, actions: [] }] });
    const intent = '最近的两个单位';
    const call = createGameMcpServer(cli).handleRequest({ jsonrpc: '2.0', id: 1, method: 'tools/call',
      params: { name: 'game_selector', arguments: { game, intent } } });
    expect(call.result).toMatchObject({ isError: true, structuredContent: { error: { details: { code: 'AMBIGUOUS',
      clarification: { term: '最近', question: expect.stringMatching(/直线距离.*可行走距离/), options: [{ value: 'direct' }, { value: 'path' }] },
    } } } });
    const result = await runCli(['selector', '--game', game, '--intent', intent, '--choices', '{"最近":"path"}'], cli);
    expect(result.response).toMatchObject({ ok: true, data: { rule: { orderBy: ['path', 'asc'], limit: 2 } } });
  });

  it('bounds cyclic relation expansion without turning an abandoned query into a partial answer', () => {
    const graph = createSelectorLanguage({ domains: { graph: { n: { facts: { found: 'boolean' }, relations: { next: 'n' } } } } });
    const nodes = [1, 2, 3, 4];
    const query = graph.compile('graph', `select n where ${'some next('.repeat(11)}found${')'.repeat(11)}`);
    const view = { domain: 'graph', id: 1, rows: { n: nodes }, links: { next: () => nodes } };
    expect(() => query.select({ ...view, fact: () => false })).toThrow(/BUDGET.*view.links/);
    expect(query.select({ ...view, fact: () => true }).yes).toEqual([0, 1, 2, 3]);
  });

  it('shares scenario scopes across CLI sessions and refuses different openings', async () => {
    const game = 'rail-breach';
    const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters([], game) });
    const path = join(directory(), 'prior.json');
    const args = ['selector', '--game', game, '--scenario', 'standard'];
    const first = await runCli([...args, '--intent', '找出距离玩家3格内最近的两个敌人', '--output', path], cli);
    expect(first.response).toMatchObject({ ok: true, data: { selection: { yes: [0, 1] } } });
    const next = [...args, '--context', path, '--intent', '其中血量最低的两个'];
    expect((await runCli(next, cli)).response).toMatchObject({ ok: true, data: { rule: { orderBy: ['hp', 'asc'], limit: 2 }, selection: { yes: [0, 1] } } });
    expect((await runCli([...next, '--seed', '202'], cli)).response).toMatchObject({ ok: false, error: { details: { code: 'STALE' } } });
    expect(cli.manager.listSessions().data).toEqual([]);
  });
});

describe('selector map commands', () => {
  it('runs the three-turn CLI, then submits the exact preview over MCP without changing the original map', async () => {
    const cli = createGameCliDispatcher({ adapters: [] });
    const dir = directory();
    const a = join(dir, 'a.json'), b = join(dir, 'b.json'), p = join(dir, 'preview.json');
    const args = ['selector-map', '--map', file];
    const first = await runCli([...args, '--intent', river, '--output', a], cli);
    expect(first.response).toMatchObject({ ok: true, data: { ids: ['mill', 'hut', 'inn', 'shop', 'north-hall'] } });
    const second = await runCli([...args, '--context', a, '--intent', south, '--output', b], cli);
    expect(second.response).toMatchObject({ ok: true, data: { ids: ['mill', 'hut', 'inn', 'shop'] } });
    const last = [...args, '--context', b, '--intent', mark];
    const third = await runCli([...last, '--output', p], cli);
    const data = payload(third.response?.data);
    expect(data).toMatchObject({ ids: ['mill', 'inn', 'shop'], preview: { edit: { op: 'mark', value: true } } });
    expect(data).not.toHaveProperty('map');
    const actual = await runCli([...last, '--approve', p], cli);
    const expected = { ...map, revision: 2, rows: map.rows.map(row => ({ ...row, marked: ['mill', 'inn', 'shop'].includes(row.id) })) };
    expect(actual.response).toMatchObject({ ok: true, data: { applied: true, map: expected } });
    const rpc = createGameMcpServer(cli);
    const apply = (input: object) => rpc.handleRequest({ jsonrpc: '2.0', method: 'tools/call', id: 1,
      params: { name: 'game_selector_map', arguments: { map: input, context: payload(second.response?.data).context, intent: mark, approve: data.preview } } });
    expect(apply(map).result).toMatchObject({ structuredContent: { ok: true, data: { applied: true, map: expected } } });
    expect(map.rows.some(row => row.marked)).toBe(false);
    expect(apply({ ...map, rows: map.rows.slice().reverse() }).result).toMatchObject({ isError: true, structuredContent: { error: { details: { code: 'STALE' } } } });
  });

  it('keeps the input when the map and output refer to the same path', async () => {
    const source = join(directory(), 'source.json');
    writeFileSync(source, JSON.stringify(map));
    const result = await runCli(['selector-map', '--map', source, '--intent', '删除树', '--output', source]);
    expect(result.response).toMatchObject({ ok: false, error: { code: 'INVALID_PLAN' } });
    expect(JSON.parse(readFileSync(source, 'utf8'))).toEqual(map);
  });

  it('refuses uncertain or protected writes and invalid geometry, creates, updates and deletes on new revisions', () => {
    const cli = createGameCliDispatcher({ adapters: [] });
    const run = (args: object) => cli.dispatch({ command: 'selector-map', map, ...args });
    const commit = (args: object) => {
      const preview = run(args);
      expect(preview.ok, preview.error?.message).toBe(true);
      const apply = run({ ...args, approve: payload(preview.data).preview });
      expect(apply.ok, apply.error?.message).toBe(true);
      return payload(apply.data).map;
    };
    expect(run({ intent: '删除河流' })).toMatchObject({ ok: false, error: { details: { code: 'FORBIDDEN' } } });
    expect(run({ intent: '树', edit: { op: 'set', values: { width: 999 } } })).toMatchObject({ ok: false, error: { details: { code: 'DATA' } } });
    const ambiguous = run({ intent: 'the nearest homes', candidate: 'select object where true' });
    expect(ambiguous).toMatchObject({ ok: true, data: { verifiedScope: false } });
    expect(run({ context: payload(ambiguous.data).context, intent: '其中朝南的', edit: { op: 'delete' } }))
      .toMatchObject({ ok: false, error: { details: { code: 'UNRESOLVED' } } });
    const row: SpatialRow = { ...map.rows[7]!, id: 'oak', x: 31 };
    const created = commit({ edit: { op: 'create', rows: [row] } });
    expect(created).toMatchObject({ revision: 2, rows: [...map.rows, row] });
    const turned = commit({ map: created, intent: '把树的朝向改为朝北' });
    expect(turned).toMatchObject({ revision: 3, rows: expect.arrayContaining([{ ...row, facing: 'north' }]) });
    expect(commit({ map: turned, intent: '删除树' })).toMatchObject({ revision: 4, rows: map.rows.slice(0, -1) });
  });
});

describe('semantic evidence', () => {
  // JSON imports widen literal fact types. Registration validates each fact and term.
  const options = arena as SelectorOptions;
  const words = createSelectorLanguage(options);
  it('repairs an excluded status with a source diagnostic and accepts reordered conjuncts', () => {
    const intent = '在 8 米内选择最近的 3 个敌人，排除正在燃烧的';
    const generated = generateSelector(words, { intent, candidate: 'select unit where hostile and distance <= 8 order by distance limit 3' });
    const issue = generated.revisions[0]!.diagnostic;
    expect(issue.code).toBe('INTENT_MISMATCH');
    expect(intent.slice(issue.span!.start, issue.span!.end)).toMatch(/排除|燃烧/);
    expect(generated.expression).toContain('not burning');
    expect(generateSelector(words, { intent, candidate: 'select unit where not burning and distance <= 8 and hostile order by distance limit 3' }).revisions).toEqual([]);
    const split = generateSelector(words, { intent: '找出持有稀有钥匙的角色',
      candidate: 'select unit where some carries(rarity == "rare") and some carries(category == "key")' });
    expect(split).toMatchObject({ revisions: [{ diagnostic: { code: 'INTENT_MISMATCH' } }], rule: { where: { some: ['carries', { all: expect.any(Array) }] } } });
  });

  it('distinguishes independently grounded clauses from unverified language', () => {
    const intent = '燃烧的敌人，use the special round rule';
    const result = generateSelector(words, { intent, candidate: 'select unit where hostile and burning' });
    expect(result.coverage.unresolved.map(part => part.text)).toEqual(['use the special round rule']);
    expect(result.coverage.sources.some(part => part.text.includes('燃烧'))).toBe(true);
    expect(() => generateSelector(words, { intent, candidate: 'select unit where hostile' })).toThrow(/INTENT_MISMATCH/);
  });
});
