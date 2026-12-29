import { describe, expect, it } from 'vitest';
import { createSelectorLanguage, type SemanticActionSpec, type SemanticBinding, type SelectorView } from '@game-kit/plugin-selector/pure';
import { bindSemanticAction, describeSemanticActions, selectInContext } from '@game-kit/plugin-selector/generate';

const domain = 'inventory/v1';
const language = createSelectorLanguage({ domains: { [domain]: {
  item: {
    key: 'uid', facts: { uid: 'string', category: 'string', rarity: 'string', damage: 'number' },
    terms: { names: ['物品'], facts: {
      category: { values: { weapon: ['武器'], armor: ['防具'] } },
      rarity: { values: { rare: ['稀有'], common: ['普通'], legendary: ['传说'] } },
      damage: { names: ['攻击力'], desc: ['攻击力最高'] },
    } },
  },
  enemy: {
    key: 'id', facts: { id: 'number', distance: 'number', canPull: 'boolean' },
    terms: { names: ['敌人'], facts: {
      distance: { names: ['距离玩家'], asc: ['最近', '距离玩家最近'] }, canPull: { names: ['可拉取'] },
    } },
  },
  cell: { facts: { x: 'number' }, terms: { names: ['格子'] } },
} } });
const items = [
  { uid: 'iron', category: 'weapon', rarity: 'common', damage: 5 },
  { uid: 'bow', category: 'weapon', rarity: 'rare', damage: 40 },
  { uid: 'vest', category: 'armor', rarity: 'rare', damage: 0 },
  { uid: 'axe', category: 'weapon', rarity: 'rare', damage: 100 },
];
const enemies = [{ id: 72, distance: 3, canPull: true }, { id: 94, distance: 1, canPull: false }, { id: 8, distance: 3, canPull: true }];
function view(rows: readonly unknown[] = items, foes: readonly unknown[] = enemies): SelectorView<unknown> {
  return { domain, id: 5, rows: { item: rows, enemy: foes, cell: [{ x: 1 }] },
    fact: (row, fact) => (row as Record<string, unknown>)[fact] };
}
const damage = {
  aliases: ['调整攻击力'], patterns: ['把{target}的攻击力{value}', '将{target}的攻击力{value}'],
  target: { domain, kind: 'item', parameter: 'itemId', maxTargets: 3 },
  parameters: { value: { type: 'number', relativeTo: 'damage', min: 0, max: 200, integer: true } },
} as const;
const catalog: readonly SemanticActionSpec[] = [
  { kind: 'set_damage', semantic: damage },
  { kind: 'pull', semantic: { aliases: ['拉近'], patterns: ['把{target}拉近'], target: { domain, kind: 'enemy', parameter: 'enemyId' } } },
  { kind: 'end_turn', semantic: { aliases: ['结束回合'] } },
  { kind: 'restart' },
];
function bind(intent: string, snapshot = view(), context?: unknown) {
  return bindSemanticAction(catalog, { intent, language, view: () => snapshot, context });
}

describe('semantic action declarations', () => {
  it('advertises only detached data for opted-in actions', () => {
    const aliases = ['转向'];
    const right = ['右'];
    const semantic = { aliases, patterns: ['转向{dir}'], parameters: { dir: { type: 'enum', values: { right } } } } as const;
    const action = { kind: 'turn', semantic, example: { state: 4 }, apply: () => 'private' };
    const publicData = describeSemanticActions([action, { kind: 'restart' }]);
    aliases.push('重新开始');
    right[0] = '左';
    expect(publicData).toEqual([{ kind: 'turn', semantic: {
      aliases: ['转向'], patterns: ['转向{dir}'], parameters: { dir: { type: 'enum', values: { right: ['右'] } } },
    } }]);
    expect(() => bind('restart')).toThrow(/UNRESOLVED/);
    expect(bind('结束回合')).toEqual({ kind: 'end_turn', actions: [{ kind: 'end_turn' }], targetIds: [] });
  });

  it('rejects executable properties, unsafe names, incomplete templates and invalid schema references before binding', () => {
    const invalid = [
      { ...damage, apply: () => 1 }, { ...damage, aliases: ['${script}'] },
      { get aliases() { throw new Error('invoked getter'); } },
      ...['{target}{value}', '把{target}设为{missing}', '把{target}设为{value}和{value}', '把{target}设为', '把{target}}设为{value}'].map(pattern => ({ ...damage, patterns: [pattern] })),
      ...['kind', 'value', '__proto__', 'constructor', 'a.b'].map(parameter => ({ ...damage, target: { ...damage.target, parameter } })),
      ...['cell', 'missing'].map(kind => ({ ...damage, target: { ...damage.target, kind } })),
      { ...damage, target: { ...damage.target, maxTargets: 0 } },
      ...[{ type: 'string' }, { type: 'enum', values: {} }, { type: 'boolean', min: 0 },
        { type: 'number', relativeTo: 'rarity' }, { type: 'number', relativeTo: 'unknown' }, { type: 'number', min: NaN },
        { type: 'number', min: 2, max: 1 }].map(value => ({ ...damage, parameters: { value } })),
    ];
    for (const semantic of invalid) {
      expect(() => describeSemanticActions([{ kind: 'bad', semantic: semantic as SemanticBinding }], language)).toThrow(/INVALID|UNSUPPORTED/);
    }
  });

  it('asks for a declared action or enum choice, then binds canonical scalars', () => {
    const shared = { aliases: ['移动'], patterns: ['向{dir}移动并设为{active}'], parameters: {
      dir: { type: 'enum', values: { right: ['右', '前'], up: ['上', '前'] } }, active: { type: 'boolean' },
    } } as const;
    const specs = [{ kind: 'ram', semantic: shared }, { kind: 'walk', semantic: shared }];
    const intent = '向前移动并设为关闭';
    expect(() => bindSemanticAction(specs, { intent })).toThrow(expect.objectContaining({ code: 'AMBIGUOUS',
      clarification: expect.objectContaining({ term: 'action', options: [{ label: 'ram', value: 'ram' }, { label: 'walk', value: 'walk' }] }) }));
    expect(() => bindSemanticAction(specs, { intent, choices: { action: 'walk', 前: 'sideways' } })).toThrow(/AMBIGUOUS.*前/);
    expect(bindSemanticAction(specs, { intent, choices: { action: 'walk', 前: 'up' } }).actions).toEqual([{ kind: 'walk', dir: 'up', active: false }]);
    for (const phrase of ['向左移动并设为开启', '向上移动并设为1']) {
      expect(() => bindSemanticAction(specs, { intent: phrase, choices: { action: 'ram' } })).toThrow(/INVALID/);
    }
  });

  it('distinguishes overlapping literal templates using typed captures and never executes a captured expression', () => {
    const coordinate = { type: 'number', integer: true, min: -4, max: 4 } as const;
    const specs = [{ kind: 'move', semantic: { aliases: ['移动到'], patterns: ['移动到{x},{y}', '移动到({x},{y})'], parameters: { x: coordinate, y: coordinate } } }];
    for (const intent of ['移动到(1,4)', '移动到1,4']) {
      expect(bindSemanticAction(specs, { intent }).actions).toEqual([{ kind: 'move', x: 1, y: 4 }]);
    }
    expect(bindSemanticAction(specs, { intent: '移动到-2,0' }).actions).toEqual([{ kind: 'move', x: -2, y: 0 }]);
    for (const intent of ['移动到(1,4);结束回合', '移动到1,2+2', '移动到1,1e999', '移动到提高1%,2']) {
      expect(() => bindSemanticAction(specs, { intent })).toThrow(/INVALID/);
    }
  });
});

describe('semantic action target identities', () => {
  it('keeps a blocked nearest enemy unless an explicit predicate filters it before ranking', () => {
    for (const rows of [enemies, [...enemies].reverse()]) {
      const snapshot = view(items, rows);
      for (const intent of ['把距离玩家最近的一个敌人拉近', '拉近距离玩家最近的敌人']) {
        expect(bind(intent, snapshot).actions).toEqual([{ kind: 'pull', enemyId: 94 }]);
      }
      expect(bind('拉近可拉取的敌人中最近的一个', snapshot).targetIds).toEqual([8]);
    }
    expect(() => bind('拉近可击退的敌人中最近的一个')).toThrow(/UNRESOLVED.*可击退/);
    expect(() => bind('拉近敌人')).toThrow(/LIMIT/);
    expect(() => bind('拉近所有最近的敌人')).toThrow(/LIMIT/);
    expect(() => bind('拉近最近的两个敌人')).toThrow(/LIMIT/);
    expect(() => bind('拉近最近的两个敌人', view(items, [enemies[0]]))).toThrow(/LIMIT/);
    expect(() => bind('把攻击力最高的三件稀有武器的攻击力设为1')).toThrow(/INCOMPLETE/);
    expect(() => bind('拉近格子')).toThrow(/INTENT_MISMATCH/);
    expect(() => bindSemanticAction(catalog, { intent: '拉近敌人' })).toThrow(/UNSUPPORTED/);
    expect(() => bind('拉近敌人', { ...view(), domain: 'wrong' })).toThrow(/UNSUPPORTED/);
    expect(() => bind('拉近敌人', view(items, []))).toThrow(/EMPTY/);
  });

  it('rejects missing, mistyped and colliding keys even when only one of the duplicates matches', () => {
    for (const id of [undefined, '94', NaN, Infinity, 8]) {
      expect(() => bind('拉近不可拉取的敌人', view(items, [{ id, distance: 1, canPull: false }, enemies[2]]))).toThrow(/DATA/);
    }
    expect(() => bind('拉近可拉取的敌人中最近的一个', view(items, [{ id: 1, distance: 1 }]))).toThrow(/INCOMPLETE/);
  });

  it('replays verified context and refuses unverified or stale scopes', () => {
    const snapshot = view();
    const prior = selectInContext(language, snapshot, { intent: '攻击力最高的一件武器' });
    const intent = '把其中的攻击力减半';
    expect(bind(intent, snapshot, prior.context).actions).toEqual([{ kind: 'set_damage', itemId: 'axe', value: 50 }]);
    expect(() => bind(intent, { ...snapshot, id: 6 }, prior.context)).toThrow(/STALE/);
    const proposal = { domain, view: 5, turns: [{ intent: '酷炫的物品', candidate: 'select item where true' }] };
    expect(() => bind(intent, snapshot, proposal)).toThrow(/UNVERIFIED/);
  });
});

describe('per-item number binding', () => {
  it('adjusts each selected damage fact once and preserves selection order and original values', () => {
    const before = structuredClone(items);
    expect(bind('把所有稀有武器的攻击力提高 10%')).toMatchObject({ targetIds: ['bow', 'axe'], actions: [
      { kind: 'set_damage', itemId: 'bow', value: 44 }, { kind: 'set_damage', itemId: 'axe', value: 110 },
    ] });
    expect(bind('将攻击力最高的两件稀有武器的攻击力设置上限 60').actions).toEqual([
      { kind: 'set_damage', itemId: 'axe', value: 60 }, { kind: 'set_damage', itemId: 'bow', value: 40 },
    ]);
    expect(items).toEqual(before);
  });

  it.each([
    ['提高10%', 44, 110], ['+10%', 44, 110], ['-25%', 30, 75], ['降低 10％', 36, 90],
    ['减少一半', 20, 50], ['减半', 20, 50], ['不超过75', 40, 75], ['设置上限为80', 40, 80],
    ['加3', 43, 103], ['减去4', 36, 96], ['乘以1.5', 60, 150], ['除以4', 10, 25], ['设为0', 0, 0], ['12', 12, 12],
  ])('applies %s independently', (op, first, second) => {
    expect(bind(`把所有稀有武器的攻击力${op}`).actions.map(action => action.value)).toEqual([first, second]);
  });

  it('rejects the whole batch for fractional integers, bounds, missing facts, overflow or arbitrary code', () => {
    for (const op of ['除以0', '提高1%', '减50', '加101', '乘1e308', '设为1.5', 'NaN', 'Infinity', '+=10', '减半+3', 'globalThis.x=1']) {
      expect(() => bind(`把所有稀有武器的攻击力${op}`)).toThrow(/INVALID/);
    }
    for (const damage of [undefined, '40', Infinity]) {
      const snapshot = view([items[1], { ...items[3], damage }]);
      expect(() => bind('把所有稀有武器的攻击力提高10%', snapshot)).toThrow(/DATA/);
    }
  });
});
