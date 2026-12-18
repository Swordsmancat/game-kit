import type { GeoNodeKind, SectorId, StormNodeId } from './types';

export interface SectorSpec {
  readonly id: SectorId;
  readonly code: string;
  readonly name: string;
  readonly subtitle: string;
  readonly oreHp: number;
  readonly oreValue: number;
  readonly bossKind: GeoNodeKind;
  readonly bossName: string;
  readonly bossHp: number;
  readonly bossShield: number;
  readonly bossValue: number;
  readonly bossCount: number;
  readonly bossSkillId: StormNodeId;
  readonly specialWeights: readonly { readonly kind: GeoNodeKind; readonly weight: number }[];
}

export const SECTOR_IDS: readonly SectorId[] = [1, 2, 3, 4];

export const SECTOR_SPECS: Readonly<Record<SectorId, SectorSpec>> = {
  1: {
    id: 1,
    code: 'SEC-01',
    name: '碎石外环',
    subtitle: '钴青晶矿 · 黄金分裂矿 · 关底：钻探母岩',
    oreHp: 28,
    oreValue: 6,
    bossKind: 'boss_drill',
    bossName: '钻探母岩',
    bossHp: 1_750,
    bossShield: 0,
    bossValue: 180,
    bossCount: 1,
    bossSkillId: 'boss_s1',
    specialWeights: [],
  },
  2: {
    id: 2,
    code: 'SEC-02',
    name: '磁暴裂谷',
    subtitle: '重甲钨矿(60%减伤) · 充能雷晶 · 关底：磁暴发生器',
    oreHp: 230,
    oreValue: 12,
    bossKind: 'boss_storm',
    bossName: '磁暴发生器',
    bossHp: 36_000,
    bossShield: 0,
    bossValue: 1_100,
    bossCount: 1,
    bossSkillId: 'boss_s2',
    specialWeights: [
      { kind: 'armor', weight: 28 },
      { kind: 'volt', weight: 20 },
    ],
  },
  3: {
    id: 3,
    code: 'SEC-03',
    name: '晶核深渊',
    subtitle: '裂变母矿 · 聚变核心 · 关底：双子反应炉',
    oreHp: 1_850,
    oreValue: 36,
    bossKind: 'boss_twin',
    bossName: '双子反应炉',
    bossHp: 240_000,
    bossShield: 0,
    bossValue: 6_500,
    bossCount: 2,
    bossSkillId: 'boss_s3',
    specialWeights: [
      { kind: 'brood', weight: 24 },
      { kind: 'fusion', weight: 18 },
      { kind: 'armor', weight: 16 },
      { kind: 'volt', weight: 14 },
    ],
  },
  4: {
    id: 4,
    code: 'SEC-04',
    name: '反应堆母巢',
    subtitle: '护盾晶簇 · 全矿混编 · 终极：母核反应堆',
    oreHp: 16_000,
    oreValue: 110,
    bossKind: 'boss_core',
    bossName: '终极母核反应堆',
    bossHp: 4_200_000,
    bossShield: 1_300_000,
    bossValue: 95_000,
    bossCount: 1,
    bossSkillId: 'boss_s4',
    specialWeights: [
      { kind: 'shield', weight: 28 },
      { kind: 'fusion', weight: 18 },
      { kind: 'brood', weight: 18 },
      { kind: 'armor', weight: 14 },
      { kind: 'volt', weight: 14 },
    ],
  },
};
