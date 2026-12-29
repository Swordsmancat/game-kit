import { createSelectorLanguage, type SelectorView } from '@game-kit/plugin-selector/pure';
import { computeBoardAffordances } from '../core/railBreach';
import { GRID_SIZE, type RailBreachState } from '../core/types';

export function createRailSelectors() {
  return createSelectorLanguage({ domains: {
    'rail-breach/v1': {
      enemy: {
        key: 'id', facts: { id: 'number', role: 'string', hp: 'number', shield: 'number', distance: 'number', threatens: 'boolean', canPull: 'boolean' },
        relations: { targets: 'cell' },
        terms: {
          names: ['敌人', '敌方单位'],
          facts: {
            role: { names: ['兵种'], values: { laser: ['激光兵'], shield: ['盾兵'], pusher: ['推进兵'] } },
            hp: { names: ['生命值', '血量'], asc: ['血量最低'], desc: ['血量最高'] },
            shield: { names: ['护盾', '护盾值'] },
            distance: { names: ['距离玩家', '距玩家', '距离'], unit: '格', asc: ['最近', '距离玩家最近', '距玩家最近'], desc: ['最远', '距离玩家最远', '距玩家最远'], derived: '与玩家的曼哈顿距离' },
            canPull: { names: ['可拉取', '可以拉取'], derived: '当前磁能足够且拉取落点可用' },
            threatens: { names: ['威胁玩家'], derived: '攻击意图范围包含玩家所在格' },
          },
          relations: { targets: ['瞄准', '攻击范围包含'] },
        },
      },
      cell: {
        facts: { x: 'number', y: 'number', player: 'boolean' },
        terms: { names: ['格子'], facts: { player: { names: ['玩家所在格'], derived: '格子坐标与玩家位置相同' } } },
      },
    },
  } });
}

export function railSelectorView(state: RailBreachState, domain: string, revision: string): SelectorView<unknown> {
  const cells = Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, i) => {
    const x = i % GRID_SIZE, y = Math.floor(i / GRID_SIZE);
    return { x, y, player: x === state.playerX && y === state.playerY };
  });
  const { pullTargets } = computeBoardAffordances(state);
  const enemies = state.enemies.map(e => {
    const targets = e.intentCells.map(({ x, y }) => cells[y * GRID_SIZE + x]!);
    return { id: e.id, role: e.role, hp: e.hp, shield: e.shield, targets, canPull: pullTargets.includes(e),
      distance: Math.abs(e.x - state.playerX) + Math.abs(e.y - state.playerY), threatens: targets.some(c => c.player) };
  });
  return {
    id: revision, domain, rows: { enemy: enemies, cell: cells },
    fact(row, name) {
      // Both projections store only declared facts and the targets relation.
      const facts = row as Record<string, unknown>;
      return facts[name];
    },
    links: { targets(row) {
      // The schema permits this traversal only from an enemy.
      const enemy = row as typeof enemies[number];
      return enemy.targets;
    } },
  };
}
