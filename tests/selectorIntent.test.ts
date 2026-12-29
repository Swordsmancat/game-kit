import { describe, expect, it } from 'vitest';
import { createSelectorLanguage } from '@game-kit/plugin-selector/pure';
import { generateSelector } from '@game-kit/plugin-selector/generate';
import { interpret } from '../packages/plugin-selector/src/intent';
import { SELECTOR_LIMITS, SelectorDiagnostic } from '../packages/plugin-selector/src/diagnostic';

const schema = {
  unit: {
    key: 'id', facts: { id: 'number', hostile: 'boolean', burning: 'boolean', hidden: 'boolean', distance: 'number', hp: 'number' },
    relations: { carries: 'item' },
    terms: { names: ['角色'], subjects: { 敌人: 'hostile' }, relations: { carries: ['持有'] }, facts: {
      burning: { names: ['燃烧', '𠮷火'] }, hidden: { names: ['隐身'] }, distance: { unit: '米', asc: ['最近'] }, hp: { asc: ['血量最低'] },
    } },
  },
  item: {
    facts: { rarity: 'string', category: 'string' }, relations: { contains: 'item' },
    terms: { names: ['物品'], relations: { contains: ['装有'] }, facts: {
      rarity: { values: { rare: ['稀有'], common: ['普通'] } }, category: { values: { key: ['钥匙'], bag: ['背包'] } },
    } },
  },
  object: {
    key: 'id', facts: { id: 'number', type: 'string', facing: 'string', area: 'number' }, relations: { near: 'object' },
    terms: { relations: { near: ['靠近'] }, facts: {
      type: { values: { building: ['建筑'], river: ['河流'] } }, facing: { values: { south: ['屋顶朝南'] } }, area: { desc: ['面积最大'] },
    } },
  },
} as const;
const language = createSelectorLanguage({ domains: { example: schema } });

function issue(run: () => unknown) {
  try { run(); } catch (error) {
    if (error instanceof SelectorDiagnostic) return error;
    throw error;
  }
  throw new Error('expected an intent diagnostic');
}

describe('Chinese selector interpretation', () => {
  it('ties each restriction to the final tree after moving the subject and excluding before sorting', () => {
    const intent = '在 8 米内选择最近的 3 个敌人，排除正在燃烧的。';
    const { expression, sources } = interpret(schema, intent);
    expect(expression).toBe('select unit where hostile and distance <= 8 and not burning order by distance asc limit 3');
    expect(Object.fromEntries(sources.map(part => [part.path, part.text]))).toEqual({
      '$.kind': '敌人', '$.where.all[0]': '敌人', '$.where.all[1]': '8 米内', '$.where.all[2]': '排除正在燃烧的',
      '$.where.all[2].not': '燃烧', '$.orderBy': '最近', '$.limit': '3 个',
    });
    for (const part of sources) expect(part.text).toBe(intent.slice(part.start, part.end));
    const rows: Record<string, number | boolean>[] = [
      { id: 1, hostile: true, distance: 1, burning: true }, { id: 2, hostile: false, distance: 2, burning: false },
      { id: 3, hostile: true, distance: 8, burning: false }, { id: 4, hostile: true, distance: 9, burning: false },
    ];
    const result = generateSelector(language, { intent });
    expect(language.compile('example', result.rule).select({ domain: 'example', id: 1, rows: { unit: rows },
      fact: (row, field) => row[field],
    }).yes).toEqual([2]);
  });

  it('preserves UTF-16 offsets for repeated aliases, spaces and newlines', () => {
    const { sources } = interpret(schema, ' 𠮷 火\n或 𠮷火的角色 ');
    expect(sources).toContainEqual({ path: '$.where.any[0]', text: '𠮷 火', start: 1, end: 5 });
    expect(sources).toContainEqual({ path: '$.where.any[1]', text: '𠮷火', start: 8, end: 11 });
  });

  it('keeps nested and grouped predicates on the intended witness', () => {
    const result = interpret(schema, '（燃烧或持有（稀有且钥匙）的）敌人');
    expect(result.expression).toBe('select unit where hostile and (burning or some carries(rarity == "rare" and category == "key"))');
    expect(result.sources).toContainEqual(expect.objectContaining({ path: '$.where.all[1].any[1].some[1].all[1]', text: '钥匙' }));
    expect(interpret(schema, '找出持有稀有钥匙的角色').expression).toBe('select unit where some carries(rarity == "rare" and category == "key")');
    expect(interpret(schema, '持有（背包且装有（普通或稀有））且隐身的角色').expression)
      .toBe('select unit where some carries(category == "bag" and some contains(rarity == "common" or rarity == "rare")) and hidden');
    expect(interpret(schema, '持有稀有且钥匙且燃烧的角色').expression)
      .toBe('select unit where some carries(rarity == "rare" and category == "key") and burning');
  });

  it('binds negation before conjunction before disjunction, and negates the entire exclusion clause', () => {
    expect(generateSelector(language, { intent: '燃烧或非非隐身且持有钥匙的角色' }).rule.where).toEqual({ any: [
      { test: ['burning', 'eq', true] }, { all: [
        { not: { not: { test: ['hidden', 'eq', true] } } }, { some: ['carries', { test: ['category', 'eq', 'key'] }] },
      ] },
    ] });
    expect(interpret(schema, '非（燃烧或隐身）的角色').expression).toBe('select unit where not (burning or hidden)');
    expect(interpret(schema, '敌人，排除隐身或燃烧的，排除持有普通钥匙的').expression)
      .toBe('select unit where hostile and not (hidden or burning) and not some carries(rarity == "common" and category == "key")');
  });

  it('separates an enum noun from a self relation, and scopes follow-ups without inventing a noun', () => {
    expect(interpret(schema, '找出地图上靠近河流的建筑').expression)
      .toBe('select object where type == "building" and some near(type == "river")');
    expect(interpret(schema, '屋顶朝南的', { kind: 'object' }).expression).toBe('select object where facing == "south"');
    expect(interpret(schema, '面积最大的三个', { kind: 'object' }).expression).toBe('select object where true order by area desc limit 3');
    expect(interpret(schema, '血量最低的两个', { kind: 'unit' }).expression).toBe('select unit where true order by hp asc limit 2');
    expect(interpret(schema, '持有钥匙', { kind: 'unit' }).expression).toBe('select unit where some carries(category == "key")');
    expect(() => interpret(schema, '所有角色', { kind: 'item' })).toThrow(/UNSUPPORTED/);
    expect(() => interpret(schema, '最近的', { kind: 'unknown' })).toThrow(/UNSUPPORTED/);
    expect(() => interpret(schema, '血量最低的两个')).toThrow(/UNRESOLVED/);
    expect(() => interpret(schema, '未知的', { kind: 'object' })).toThrow(/UNRESOLVED/);
  });

  it('allows only a declared resolution and points to the ambiguous word apart from its count', () => {
    const project = { ...schema, unit: { ...schema.unit, facts: { ...schema.unit.facts, walk: 'number' }, terms: { ...schema.unit.terms,
      facts: { ...schema.unit.terms.facts, distance: { names: ['直线距离'], asc: ['最近'] }, walk: { names: ['可行走距离'], asc: ['最近'] } },
    } } } as const;
    const intent = '选择\n 最近的三个敌人';
    const problem = issue(() => interpret(project, intent));
    expect(problem).toMatchObject({ code: 'AMBIGUOUS', path: 'intent', span: { start: 4, end: 6, line: 2, column: 2 }, clarification: {
      term: '最近', question: expect.stringMatching(/直线距离.*可行走距离/), options: [{ value: 'distance' }, { value: 'walk' }],
    } });
    expect(interpret(project, intent, { choices: { 最近: 'walk' } }).expression).toBe('select unit where hostile order by walk asc limit 3');
    expect(() => interpret(project, intent, { choices: { 最近: 'walk desc' } })).toThrow(/AMBIGUOUS/);
  });

  it('asks separately about the noun, boolean, relation, and enum value in their own scopes', () => {
    const project = {
      one: { facts: { hot: 'boolean', red: 'boolean' }, relations: { owns: 'two', uses: 'two' },
        terms: { names: ['目标'], facts: { hot: { names: ['火红'] }, red: { names: ['火红'] } }, relations: { owns: ['有'], uses: ['有'] } } },
      two: { facts: { color: 'string' }, terms: { names: ['目标'], facts: { color: { values: { red: ['红'], scarlet: ['红'] } } } } },
    } as const;
    const intent = '火红且有红的目标';
    const choices: Record<string, string> = {};
    for (const [term, value] of [['目标', 'one'], ['火红', 'hot'], ['有', 'owns'], ['红', 'color=scarlet']] as const) {
      const { clarification } = issue(() => interpret(project, intent, { choices }));
      expect(clarification?.term).toBe(term);
      expect(clarification?.options).toContainEqual(expect.objectContaining({ value }));
      choices[term] = value;
    }
    expect(interpret(project, intent, { choices }).expression).toBe('select one where hot and some owns(color == "scarlet")');
  });

  it('prioritizes a declared negative-looking alias even under a nested relation', () => {
    const project = { object: { facts: { opaque: 'boolean', clear: 'boolean', large: 'boolean' }, relations: { near: 'object' },
      terms: { names: ['物件'], relations: { near: ['靠近'] }, facts: {
        opaque: { names: ['不透明', '遮光'] }, clear: { names: ['透明'] }, large: { names: ['巨大'] },
      } },
    } } as const;
    expect(interpret(project, '不透明的物件').expression).toBe('select object where opaque');
    expect(interpret(project, '非不透明的物件').expression).toBe('select object where not opaque');
    expect(interpret(project, '靠近巨大不透明的物件').expression).toBe('select object where some near(large and opaque)');
  });

  it('does not consume unknown units, trailing conditions or incomplete groups', () => {
    const intent = '在 8 英尺内选择敌人';
    const error = issue(() => interpret(schema, intent));
    expect(error).toMatchObject({ code: 'UNRESOLVED', span: { start: 4, end: 6 } });
    expect(error.expected).toMatch(/英尺.*米/);
    expect(issue(() => interpret(schema, '敌人，排除正在飞行的'))).toMatchObject({ code: 'UNRESOLVED', span: { start: 7, end: 9 } });
    for (const malformed of ['燃烧或角色', '燃烧且的角色', '燃烧的的角色', '的敌人', '选择角色的', '（燃烧的角色',
      '（）角色', '敌人，排除', '未知角色', '最近零个敌人']) {
      expect(() => interpret(schema, malformed)).toThrow(/UNRESOLVED/);
    }
    for (const excess of ['非'.repeat(SELECTOR_LIMITS.depth) + '燃烧', '燃烧'.repeat(SELECTOR_LIMITS.nodes + 1),
      '（'.repeat(SELECTOR_LIMITS.depth + 1), '持有' + '装有'.repeat(SELECTOR_LIMITS.depth) + '钥匙']) {
      expect(() => interpret(schema, excess + '角色')).toThrow(/BUDGET/);
    }
  });
});
