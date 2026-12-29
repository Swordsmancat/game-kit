import { describe, expect, it } from 'vitest';
import { createGameHost } from '@game-kit/core';
import { createSelectorPlugin, SELECTOR_SERVICE } from '@game-kit/plugin-selector';
import { consume, createSelectorLanguage, SelectorDiagnostic, type SelectorView } from '@game-kit/plugin-selector/pure';

const domain = 'arena/v1';
const schema = {
  unit: { key: 'id', facts: { id: 'string', hostile: 'boolean', burning: 'boolean', distance: 'number' }, relations: { carries: 'item' } },
  item: { facts: { category: 'string', rarity: 'string', level: 'number' } },
} as const;
const language = createSelectorLanguage({ domains: { [domain]: schema } });
type Row = Record<string, unknown>;
function snapshot(unit: Row[]): SelectorView<Row> {
  return {
    domain, id: 'battle/4', rows: { unit },
    fact: (row, name) => name === 'distance' && typeof row.x === 'number' ? Math.abs(row.x - 10) : row[name],
    links: { carries: row => row.items as Row[] | undefined },
  };
}

describe('selector language', () => {
  it('keeps both predicates on the same witness and can replay a serialized rule', () => {
    const view = snapshot([
      { items: [{ category: 'key', rarity: 'normal' }, { category: 'sword', rarity: 'rare' }] },
      { items: [{ category: 'key', rarity: 'rare' }] }, { items: [] }, {},
    ]);
    const same = language.analyze(domain, 'select unit where some carries(category == "key" and rarity == "rare")');
    const saved = JSON.parse(JSON.stringify(same));
    const bound = language.compile(domain, saved);
    saved.where.some[0] = 'missing';
    const hits = bound.select(view);
    expect(hits).toMatchObject({ kind: 'unit', yes: [1], unknown: [3], status: 'incomplete' });
    expect(() => consume(hits, view)).toThrow(/INCOMPLETE/);
    const separate = language.compile(domain, 'select unit where some carries(category == "key") and some carries(rarity == "rare")');
    expect(separate.select(view).yes).toEqual([0, 1]);
    const none = language.compile(domain, 'select unit where not some carries(category == "key")');
    expect(none.select(view)).toMatchObject({ yes: [2], unknown: [3] });
  });

  it('distinguishes known false from missing facts and respects scope and precedence', () => {
    const view = snapshot([{ hostile: true, burning: true }, { hostile: false }, { hostile: true }, { hostile: false, burning: false }]);
    const query = language.compile(domain, 'select unit where hostile and not burning or burning');
    expect(query.select(view, [0, 2, 2, 3])).toMatchObject({ yes: [0], unknown: [2] });
    const grouped = language.compile(domain, 'select unit where not (hostile and burning)');
    expect(grouped.select(view)).toMatchObject({ yes: [1, 3], unknown: [2] });
    expect(grouped.select(view, [])).toMatchObject({ yes: [], unknown: [] });
    expect(() => consume(query.select(view, [0]), { domain, id: 'battle/5' })).toThrow(/STALE/);
    expect(() => grouped.select(snapshot([{ hostile: 1 }]))).toThrow(/DATA/);
  });

  it('ranks by a derived fact, breaks ties by identity and handles uncertain top K', () => {
    const query = language.compile(domain, 'select unit where hostile and burning and distance <= 8 order by distance limit 3');
    const rows = ['d', 'b', 'a', 'c', 'far'].map((id, i) => ({ id, x: [18, 2, 9, 10, 19][i], hostile: true, burning: true }));
    for (const units of [rows, [...rows].reverse()]) {
      const view = snapshot(units);
      expect(consume(query.select(view), view).map(i => units[i]!.id)).toEqual(['c', 'a', 'b']);
    }
    expect(query.select(snapshot([...rows, { hostile: true, burning: true }]))).toMatchObject({ yes: [], unknown: [5] });
    expect(() => query.select(snapshot([rows[0]!, rows[0]!]))).toThrow(/unique stable key/);
    const reverse = language.compile(domain, 'select unit where hostile order by distance desc limit 1');
    expect(reverse.select(snapshot(rows)).yes).toEqual([4]);
    expect(reverse.select(snapshot([...rows, { id: 'n', hostile: true }]))).toMatchObject({ yes: [], unknown: [5] });
  });

  it('reports the offending source token in a nested scope, even in a short-circuited branch', () => {
    const source = 'select unit where hostile or\n  some carries(distance > 0)';
    expect(() => language.analyze(domain, source)).toThrow(expect.objectContaining({
      code: 'UNSUPPORTED', path: '$.where.any[1].some[1].test[0]', expected: expect.stringContaining('item'),
      span: { line: 2, column: 16, start: source.indexOf('distance'), end: source.indexOf('distance') + 8 },
    }));
    expect(() => language.analyze(domain, 'select unit where distance > "8"')).toThrow(expect.objectContaining({
      code: 'INVALID', path: '$.where.test[2]', span: expect.objectContaining({ column: 30 }),
    }));
    expect(() => language.analyze(domain, 'select unit where (hostile')).toThrow(expect.objectContaining({
      code: 'SYNTAX', span: expect.objectContaining({ column: 27 }),
    }));
  });

  it.each([
    ['select unit where constructor == "a"', 'UNSUPPORTED'], ['select unit where hostile > 1', 'UNSUPPORTED'],
    ['select unit where some carries(hostile)', 'UNSUPPORTED'], ['select item where level < 20 order by level', 'UNSUPPORTED'],
    ['select unit where distance == 1e999', 'INVALID'], ['select unit where distance == 01', 'SYNTAX'],
    ['select unit where distance == 1and burning', 'SYNTAX'],
    ['select unit where id == "unterminated', 'SYNTAX'], ['select unit where hostile; execute()', 'SYNTAX'],
    ['select unit where hostile limit 2', 'SYNTAX'], ['select unit where hostile order by distance limit 0', 'SYNTAX'],
    ['select unit where hostile && burning', 'SYNTAX'], ['select unit where hostile or', 'SYNTAX'],
    [`select unit where ${'not '.repeat(1000)}hostile`, 'BUDGET'],
  ])('rejects %s', (source, code) => {
    expect(() => language.analyze(domain, source)).toThrow(expect.objectContaining({ code }));
  });

  it('checks externally supplied trees under the same version, domain and budget', () => {
    const ast = language.analyze(domain, 'select unit where hostile and burning');
    for (const [name, value, code] of [['version', 2, 'VERSION'], ['domain', 'world/v1', 'UNSUPPORTED'], ['where', { any: [] }, 'INVALID'],
      ['limit', 1, 'INVALID'], ['unknown', true, 'INVALID'], ['where', { test: ['distance', 'lt', '5'] }, 'INVALID']] as const) {
      expect(() => language.analyze(domain, { ...ast, [name]: value })).toThrow(expect.objectContaining({ code }));
    }
    expect(() => language.analyze(domain, ast, 2)).toThrow(/BUDGET/);
    expect(() => language.analyze(domain, 'select unit where hostile and burning', 2)).toThrow(/BUDGET/);
    const broken: Record<string, unknown> = {};
    broken.not = broken;
    expect(() => language.analyze(domain, { ...ast, where: broken })).toThrow(/BUDGET/);
  });

  it('allows independent plugins to declare domain vocabulary without changing the parser', async () => {
    const host = createGameHost({ appId: 'vocabulary' }).use(createSelectorPlugin());
    const other = createGameHost({ appId: 'separate' }).use(createSelectorPlugin());
    await Promise.all([host.start(), other.start()]);
    try {
      const service = host.require(SELECTOR_SERVICE);
      const kinds = {
        角色: { facts: {}, relations: { 持有: '物品' } },
        物品: { facts: { 种类: 'string', 品质: 'string' } },
      } as const;
      service.register('背包', kinds);
      const query = service.compile('背包', 'select 角色 where some 持有(种类 == "钥匙" and 品质 != "普通")');
      const view: SelectorView<Row> = { domain: '背包', id: 1, rows: { 角色: [{}, {}] },
        fact: (row, name) => row[name], links: { 持有: row => row === view.rows.角色![0] ? [] : [{ 种类: '钥匙', 品质: '稀有' }] } };
      expect(query.select(view).yes).toEqual([1]);
      expect(() => service.register('背包', kinds)).toThrow(/DUPLICATE/);
      expect(() => other.require(SELECTOR_SERVICE).describe('背包')).toThrow(SelectorDiagnostic);
      expect(() => service.register('bad', { 角色: kinds.角色 })).toThrow(/relations/);
      expect(() => service.register('bad', { ...schema, unit: { ...schema.unit, key: 'burning' } })).toThrow(/key/);
    } finally {
      await Promise.all([host.dispose(), other.dispose()]);
    }
  });
});
