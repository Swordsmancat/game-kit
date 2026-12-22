/**
 * 4 Escalating Tactical Sectors for 《移阵反杀》(Vector Breach) — DOM-free.
 * Authentic Into-the-Breach enemy density (3-5 active threats vs 3 Mechs):
 * tight enough that every single push, bump, magma drop, and friendly-fire redirect counts!
 */
import { BOARD_SIZE, type EnemyKind, type TileKind } from './types';

export interface SectorBlueprint {
  readonly index: number;
  readonly name: string;
  readonly subtitle: string;
  readonly turnsToHold: number;
  readonly baseScrapReward: number;
  readonly layout: readonly string[];
  readonly mechSpawns: readonly [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
  readonly initialEnemies: readonly { kind: EnemyKind; x: number; y: number }[];
  readonly waveReinforcements: readonly (readonly { kind: EnemyKind; x: number; y: number }[])[];
}

/**
 * Legend:
 *  '.' ground, '~' magma pit (instant kill!), 'B' City Power Building,
 *  'c' cracked floor (collapses to magma), 'm' seismic mine, '#' obsidian mountain
 */
export const SECTOR_BLUEPRINTS: readonly SectorBlueprint[] = [
  {
    index: 1,
    name: '熔岩前哨',
    subtitle: '把甲虫与蜂兵顶进熔岩坑，或侧推改道制造首杀友伤！',
    turnsToHold: 3,
    baseScrapReward: 4,
    layout: [
      '..~..~..',
      '.B....m.',
      '....#...',
      '..c..~..',
      '...m....',
      '.B...c..',
      '..~..B..',
      '........',
    ],
    mechSpawns: [
      { x: 1, y: 2 },
      { x: 1, y: 4 },
      { x: 2, y: 6 },
    ],
    initialEnemies: [
      { kind: 'beetle', x: 4, y: 1 },
      { kind: 'hornet', x: 5, y: 4 },
      { kind: 'spore', x: 4, y: 5 },
    ],
    waveReinforcements: [
      [
        { kind: 'beetle', x: 6, y: 2 },
        { kind: 'hornet', x: 6, y: 5 },
      ],
      [
        { kind: 'spore', x: 5, y: 3 },
      ],
    ],
  },
  {
    index: 2,
    name: '裂隙矿场',
    subtitle: '迫击酸虫会隔空轰炸电网——把它推偏 1 格轰死它自己的孢子与队友！',
    turnsToHold: 3,
    baseScrapReward: 4,
    layout: [
      '...~....',
      '.B..c.m.',
      '..#...~.',
      '....m...',
      '.B..c...',
      '..~...#.',
      '...B..~.',
      '........',
    ],
    mechSpawns: [
      { x: 1, y: 2 },
      { x: 2, y: 4 },
      { x: 1, y: 6 },
    ],
    initialEnemies: [
      { kind: 'mortar_bug', x: 5, y: 1 },
      { kind: 'spore', x: 4, y: 3 },
      { kind: 'beetle', x: 5, y: 4 },
      { kind: 'hornet', x: 6, y: 6 },
    ],
    waveReinforcements: [
      [
        { kind: 'beetle', x: 6, y: 3 },
        { kind: 'spore', x: 5, y: 5 },
      ],
      [
        { kind: 'hornet', x: 6, y: 2 },
      ],
    ],
  },
  {
    index: 3,
    name: '铁壁要塞',
    subtitle: '5 血重甲犀虫免疫常规刮痧——借地雷、熔岩、自爆孢子与友伤瞬间破甲！',
    turnsToHold: 3,
    baseScrapReward: 4,
    layout: [
      '..~..~..',
      '.B..m...',
      '...c..#.',
      '..~..c..',
      '.B..m...',
      '..#..~..',
      '.B..c...',
      '........',
    ],
    mechSpawns: [
      { x: 1, y: 2 },
      { x: 2, y: 4 },
      { x: 1, y: 5 },
    ],
    initialEnemies: [
      { kind: 'juggernaut', x: 4, y: 1 },
      { kind: 'mortar_bug', x: 6, y: 3 },
      { kind: 'spore', x: 4, y: 4 },
      { kind: 'hornet', x: 5, y: 6 },
    ],
    waveReinforcements: [
      [
        { kind: 'beetle', x: 6, y: 2 },
        { kind: 'spore', x: 5, y: 4 },
      ],
      [
        { kind: 'juggernaut', x: 6, y: 5 },
      ],
      [
        { kind: 'hornet', x: 6, y: 1 },
      ],
    ],
  },
  {
    index: 4,
    name: '巨像熔核 · 最终战',
    subtitle: '钢铁巨像每回合双轴齐射！利用孢子连爆、地雷熔岩与友伤击溃巨像或坚守 4 回合！',
    turnsToHold: 4,
    baseScrapReward: 4,
    layout: [
      '..~..~..',
      '.B..m...',
      '...c..~.',
      '.B....m.',
      '...c....',
      '..~..#..',
      '.B..m..~',
      '........',
    ],
    mechSpawns: [
      { x: 1, y: 2 },
      { x: 1, y: 4 },
      { x: 2, y: 6 },
    ],
    initialEnemies: [
      { kind: 'colossus', x: 5, y: 3 },
      { kind: 'mortar_bug', x: 6, y: 1 },
      { kind: 'spore', x: 4, y: 4 },
      { kind: 'hornet', x: 5, y: 6 },
    ],
    waveReinforcements: [
      [
        { kind: 'spore', x: 5, y: 2 },
        { kind: 'beetle', x: 6, y: 4 },
      ],
      [
        { kind: 'hornet', x: 7, y: 2 },
        { kind: 'spore', x: 4, y: 5 },
      ],
      [
        { kind: 'beetle', x: 6, y: 5 },
      ],
    ],
  },
];

export function parseSectorTiles(layout: readonly string[]): { tiles: TileKind[]; mountainHp: number[] } {
  const tiles = new Array<TileKind>(BOARD_SIZE * BOARD_SIZE).fill('ground');
  const mountainHp = new Array<number>(BOARD_SIZE * BOARD_SIZE).fill(0);
  for (let y = 0; y < BOARD_SIZE; y++) {
    const row = layout[y] ?? '........';
    for (let x = 0; x < BOARD_SIZE; x++) {
      const ch = row[x] ?? '.';
      const idx = y * BOARD_SIZE + x;
      if (ch === '~') tiles[idx] = 'magma';
      else if (ch === 'B') tiles[idx] = 'building';
      else if (ch === 'c') tiles[idx] = 'cracked';
      else if (ch === 'm') tiles[idx] = 'mine';
      else if (ch === '#') {
        tiles[idx] = 'mountain';
        mountainHp[idx] = 2;
      }
    }
  }
  return { tiles, mountainHp };
}
