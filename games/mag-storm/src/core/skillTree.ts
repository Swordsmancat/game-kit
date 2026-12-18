import type { SectorId, StormNodeId, StormSkillSpec } from './types';

export const SKILL_BOARD_W = 1280;
export const SKILL_BOARD_H = 920;
export const SKILL_HUB_X = 640;
export const SKILL_HUB_Y = 460;

export const STORM_NODE_IDS: readonly StormNodeId[] = [
  // Left branch: Laser & Arc (8)
  'beam_dmg',
  'multi_beam',
  'armor_pierce',
  'chain_arc',
  'arc_bounce',
  'crit_nova',
  'thermal_burn',
  'arc_time',
  // Middle branch: MagStorm & Overdrive (8)
  'ring_size',
  'magnet_pull',
  'overdrive_core',
  'combo_amp',
  'gold_nodes',
  'bit_value',
  'fusion_resonance',
  'vacuum_well',
  // Right branch: Fleet & Harvest (8)
  'run_time',
  'spawn_rate',
  'auto_drone',
  'drone_focus',
  'shield_breaker',
  'ram_drone',
  'auto_overdrive',
  'fleet_overclock',
  // Spine: Sector Contracts & Milestones (6)
  'boss_s1',
  'boss_s2',
  'twin_cannon',
  'boss_s3',
  'sector_dividend',
  'boss_s4',
];

export const STORM_SKILL_SPECS: Readonly<Record<StormNodeId, StormSkillSpec>> = {
  // --- NW Quadrant: Laser & Arc (8) ---
  beam_dmg: {
    id: 'beam_dmg',
    branch: 'beam',
    tier: 'core',
    name: '激光超频',
    desc: '主激光与副炮伤害大幅提升。',
    baseCost: 8,
    costGrowth: 2.2,
    maxLevel: 5,
    requires: [],
    tx: 520,
    ty: 395,
    accent: '#22b8cf',
  },
  multi_beam: {
    id: 'multi_beam',
    branch: 'beam',
    tier: 'keystone',
    name: '多联射线',
    desc: '浮标同时锁定并切割更多矿簇。',
    baseCost: 28,
    costGrowth: 2.6,
    maxLevel: 4,
    requires: ['beam_dmg'],
    tx: 395,
    ty: 345,
    accent: '#22b8cf',
  },
  armor_pierce: {
    id: 'armor_pierce',
    branch: 'beam',
    tier: 'core',
    name: '穿甲聚焦',
    desc: '削弱重甲钨矿与装甲 Boss 的减伤护甲。',
    baseCost: 160,
    costGrowth: 2.5,
    maxLevel: 4,
    requires: ['beam_dmg'],
    tx: 485,
    ty: 275,
    accent: '#7cecf8',
  },
  chain_arc: {
    id: 'chain_arc',
    branch: 'beam',
    tier: 'keystone',
    name: '连锁电弧',
    desc: '击碎矿簇时向周边弹射高压连锁电弧。',
    baseCost: 65,
    costGrowth: 2.5,
    maxLevel: 4,
    requires: ['multi_beam'],
    tx: 275,
    ty: 305,
    accent: '#60a5fa',
  },
  crit_nova: {
    id: 'crit_nova',
    branch: 'beam',
    tier: 'keystone',
    name: '过载爆星',
    desc: '击碎矿簇触发破甲范围震荡波。',
    baseCost: 420,
    costGrowth: 2.6,
    maxLevel: 4,
    requires: ['chain_arc', 'armor_pierce'],
    tx: 365,
    ty: 215,
    accent: '#ff4d6d',
  },
  arc_bounce: {
    id: 'arc_bounce',
    branch: 'beam',
    tier: 'core',
    name: '高压跳弹',
    desc: '电弧支持二次跳弹并大幅提高传导伤害。',
    baseCost: 950,
    costGrowth: 2.8,
    maxLevel: 3,
    requires: ['chain_arc'],
    tx: 160,
    ty: 245,
    accent: '#60a5fa',
  },
  thermal_burn: {
    id: 'thermal_burn',
    branch: 'beam',
    tier: 'keystone',
    name: '热熔残焰',
    desc: '击碎矿簇留下 3 秒灼烧区，持续融化周边矿石。',
    baseCost: 6_500,
    costGrowth: 2.9,
    maxLevel: 3,
    requires: ['crit_nova'],
    tx: 280,
    ty: 125,
    accent: '#f97316',
  },
  arc_time: {
    id: 'arc_time',
    branch: 'beam',
    tier: 'keystone',
    name: '电弧回充',
    desc: '每 4 次连锁击杀延长单局采矿倒计时。',
    baseCost: 28_000,
    costGrowth: 3.0,
    maxLevel: 3,
    requires: ['arc_bounce', 'thermal_burn'],
    tx: 150,
    ty: 125,
    accent: '#7cecf8',
  },

  // --- NE Quadrant: MagStorm & Overdrive (8) ---
  ring_size: {
    id: 'ring_size',
    branch: 'storm',
    tier: 'core',
    name: '磁暴扩圈',
    desc: '扩大激光采集环与磁吸覆盖范围。',
    baseCost: 10,
    costGrowth: 2.2,
    maxLevel: 4,
    requires: [],
    tx: 760,
    ty: 395,
    accent: '#a855f7',
  },
  magnet_pull: {
    id: 'magnet_pull',
    branch: 'storm',
    tier: 'core',
    name: '超导磁吸',
    desc: '大幅提升矿晶碎屑吸附速度与远程牵引半径。',
    baseCost: 24,
    costGrowth: 2.25,
    maxLevel: 4,
    requires: ['ring_size'],
    tx: 865,
    ty: 325,
    accent: '#c084fc',
  },
  overdrive_core: {
    id: 'overdrive_core',
    branch: 'storm',
    tier: 'keystone',
    name: '磁暴过载槽',
    desc: '满槽按左键 / Space 启动双倍射速与扩圈过载。',
    baseCost: 90,
    costGrowth: 2.5,
    maxLevel: 4,
    requires: ['magnet_pull'],
    tx: 820,
    ty: 205,
    accent: '#f5b82e',
  },
  gold_nodes: {
    id: 'gold_nodes',
    branch: 'storm',
    tier: 'core',
    name: '黄金分裂矿',
    desc: '提升高价金矿刷新率，击碎后分裂出 3 枚小矿。',
    baseCost: 55,
    costGrowth: 2.4,
    maxLevel: 4,
    requires: ['magnet_pull'],
    tx: 985,
    ty: 315,
    accent: '#f5b82e',
  },
  combo_amp: {
    id: 'combo_amp',
    branch: 'storm',
    tier: 'core',
    name: '连击倍率仪',
    desc: '连续吸矿叠加连击倍率，显著放大碎屑收益。',
    baseCost: 420,
    costGrowth: 2.6,
    maxLevel: 4,
    requires: ['overdrive_core'],
    tx: 940,
    ty: 140,
    accent: '#fbbf24',
  },
  bit_value: {
    id: 'bit_value',
    branch: 'storm',
    tier: 'core',
    name: '晶矿提纯',
    desc: '全局提升所有矿簇与碎屑的晶矿价值。',
    baseCost: 180,
    costGrowth: 2.7,
    maxLevel: 5,
    requires: ['gold_nodes'],
    tx: 1085,
    ty: 245,
    accent: '#fbbf24',
  },
  fusion_resonance: {
    id: 'fusion_resonance',
    branch: 'storm',
    tier: 'keystone',
    name: '聚变共振',
    desc: '击碎雷晶或聚变核立即回复大量过载充能。',
    baseCost: 9_500,
    costGrowth: 2.8,
    maxLevel: 3,
    requires: ['combo_amp', 'bit_value'],
    tx: 1065,
    ty: 125,
    accent: '#f5b82e',
  },
  vacuum_well: {
    id: 'vacuum_well',
    branch: 'storm',
    tier: 'keystone',
    name: '真空引力井',
    desc: '过载结束瞬吸全屏碎屑，并附带额外提纯加成。',
    baseCost: 42_000,
    costGrowth: 3.0,
    maxLevel: 3,
    requires: ['fusion_resonance'],
    tx: 1185,
    ty: 125,
    accent: '#c084fc',
  },

  // --- SW Quadrant: Fleet & Harvest (8) ---
  run_time: {
    id: 'run_time',
    branch: 'fleet',
    tier: 'core',
    name: '电池扩容',
    desc: '延长每局深空采矿作业的续航时长。',
    baseCost: 12,
    costGrowth: 2.2,
    maxLevel: 4,
    requires: [],
    tx: 520,
    ty: 535,
    accent: '#34d399',
  },
  spawn_rate: {
    id: 'spawn_rate',
    branch: 'fleet',
    tier: 'core',
    name: '矿脉富集',
    desc: '提高场上矿簇上限密度与再生速度。',
    baseCost: 32,
    costGrowth: 2.35,
    maxLevel: 4,
    requires: ['run_time'],
    tx: 405,
    ty: 585,
    accent: '#34d399',
  },
  auto_drone: {
    id: 'auto_drone',
    branch: 'fleet',
    tier: 'keystone',
    name: '巡航无人机',
    desc: '部署自动追击并切割矿簇的伴随无人机编队。',
    baseCost: 110,
    costGrowth: 2.6,
    maxLevel: 4,
    requires: ['spawn_rate'],
    tx: 300,
    ty: 640,
    accent: '#2dd4bf',
  },
  drone_focus: {
    id: 'drone_focus',
    branch: 'fleet',
    tier: 'core',
    name: '集火信标',
    desc: '无人机优先锁定 Boss 与高价矿，伤害大幅增强。',
    baseCost: 780,
    costGrowth: 2.7,
    maxLevel: 3,
    requires: ['auto_drone'],
    tx: 380,
    ty: 750,
    accent: '#2dd4bf',
  },
  ram_drone: {
    id: 'ram_drone',
    branch: 'fleet',
    tier: 'keystone',
    name: '自爆采矿机',
    desc: '定期派出冲锋矿机撞击高血量目标造成爆伤。',
    baseCost: 2_400,
    costGrowth: 2.8,
    maxLevel: 3,
    requires: ['auto_drone'],
    tx: 175,
    ty: 650,
    accent: '#f97316',
  },
  auto_overdrive: {
    id: 'auto_overdrive',
    branch: 'fleet',
    tier: 'keystone',
    name: '自动过载模块',
    desc: '过载槽蓄满自动瞬发，彻底解放双手。',
    baseCost: 4_200,
    costGrowth: 1,
    maxLevel: 1,
    requires: ['overdrive_core', 'drone_focus'],
    tx: 520,
    ty: 785,
    accent: '#f5b82e',
  },
  shield_breaker: {
    id: 'shield_breaker',
    branch: 'fleet',
    tier: 'core',
    name: '护盾破拆臂',
    desc: '对护盾晶簇与母核能量护盾造成巨额额外破盾伤害。',
    baseCost: 5_400,
    costGrowth: 2.6,
    maxLevel: 4,
    requires: ['drone_focus'],
    tx: 285,
    ty: 835,
    accent: '#34d399',
  },
  fleet_overclock: {
    id: 'fleet_overclock',
    branch: 'fleet',
    tier: 'keystone',
    name: '舰队超频',
    desc: '过载期间无人机射速翻倍并附带高压电弧。',
    baseCost: 36_000,
    costGrowth: 3.0,
    maxLevel: 3,
    requires: ['shield_breaker', 'ram_drone'],
    tx: 150,
    ty: 790,
    accent: '#2dd4bf',
  },

  // --- SE Quadrant: Sector Contracts & Milestones (6) ---
  boss_s1: {
    id: 'boss_s1',
    branch: 'sector',
    tier: 'boss',
    name: '契约 I · 钻探母岩',
    desc: '在 I 区召唤钻探母岩，击破后解锁 II 区磁暴裂谷。',
    baseCost: 190,
    costGrowth: 1,
    maxLevel: 1,
    requires: ['beam_dmg', 'ring_size', 'run_time'],
    tx: 760,
    ty: 535,
    accent: '#ff4d6d',
  },
  boss_s2: {
    id: 'boss_s2',
    branch: 'sector',
    tier: 'boss',
    name: '契约 II · 磁暴发生器',
    desc: '在 II 区召唤磁暴发生器，击破后解锁 III 区晶核深渊。',
    baseCost: 9_500,
    costGrowth: 1,
    maxLevel: 1,
    requires: ['boss_s1', 'armor_pierce', 'overdrive_core'],
    tx: 885,
    ty: 595,
    accent: '#ff4d6d',
  },
  twin_cannon: {
    id: 'twin_cannon',
    branch: 'sector',
    tier: 'keystone',
    name: '双核副炮',
    desc: '浮标额外发射重型副炮锁定 Boss 与大型矿簇。',
    baseCost: 8_500,
    costGrowth: 2.7,
    maxLevel: 3,
    requires: ['boss_s2'],
    tx: 855,
    ty: 725,
    accent: '#22b8cf',
  },
  boss_s3: {
    id: 'boss_s3',
    branch: 'sector',
    tier: 'boss',
    name: '契约 III · 双子反应炉',
    desc: '在 III 区召唤双子反应炉，击破后解锁 IV 区反应堆母巢。',
    baseCost: 115_000,
    costGrowth: 1,
    maxLevel: 1,
    requires: ['boss_s2', 'crit_nova', 'drone_focus'],
    tx: 1015,
    ty: 665,
    accent: '#ff4d6d',
  },
  sector_dividend: {
    id: 'sector_dividend',
    branch: 'sector',
    tier: 'keystone',
    name: '全矿区叠加',
    desc: '每解锁一个矿区，全局矿簇产出按层数复利放大。',
    baseCost: 95_000,
    costGrowth: 2.8,
    maxLevel: 3,
    requires: ['boss_s3', 'bit_value'],
    tx: 1045,
    ty: 535,
    accent: '#f5b82e',
  },
  boss_s4: {
    id: 'boss_s4',
    branch: 'sector',
    tier: 'boss',
    name: '终极契约 · 母核反应堆',
    desc: '在 IV 区召唤终极母核反应堆，击破达成全矿区通关。',
    baseCost: 1_550_000,
    costGrowth: 1,
    maxLevel: 1,
    requires: ['boss_s3', 'shield_breaker', 'fusion_resonance'],
    tx: 1145,
    ty: 760,
    accent: '#ff4d6d',
  },
};

export function createEmptySkills(): Record<StormNodeId, number> {
  const out = {} as Record<StormNodeId, number>;
  for (const id of STORM_NODE_IDS) out[id] = 0;
  return out;
}

export function getSkillCost(nodeId: StormNodeId, currentLevel: number): number {
  const spec = STORM_SKILL_SPECS[nodeId];
  return Math.round(spec.baseCost * Math.pow(spec.costGrowth, currentLevel));
}

export function isSkillUnlocked(skills: Readonly<Record<StormNodeId, number>>, nodeId: StormNodeId): boolean {
  const spec = STORM_SKILL_SPECS[nodeId];
  return spec.requires.every((req) => skills[req] >= 1);
}

export function isSkillVisible(skills: Readonly<Record<StormNodeId, number>>, nodeId: StormNodeId): boolean {
  const spec = STORM_SKILL_SPECS[nodeId];
  if (spec.requires.length === 0) return true;
  return spec.requires.some((req) => skills[req] >= 1);
}

export function getRingRadius(skills: Readonly<Record<StormNodeId, number>>, overdriveActive = false): number {
  const base = 68 * (1 + skills.ring_size * 0.22);
  return Math.round(overdriveActive ? base * 1.35 : base);
}

export function getMagnetRadius(skills: Readonly<Record<StormNodeId, number>>, overdriveActive = false): number {
  const base = getRingRadius(skills, overdriveActive) * (1.25 + skills.magnet_pull * 0.5);
  return Math.round(overdriveActive ? base * 1.35 : base);
}

export function getRunDuration(skills: Readonly<Record<StormNodeId, number>>): number {
  return 16 + skills.run_time * 3.5;
}

export function getBeamDps(skills: Readonly<Record<StormNodeId, number>>, unlockedSector: SectorId): number {
  // Base DPS scales with beam_dmg + sector tech baseline so deeper sectors remain snappy when upgraded
  const sectorTech = Math.pow(2.15, unlockedSector - 1);
  return 26 * sectorTech * Math.pow(1.56, skills.beam_dmg);
}

export function getMaxBeams(skills: Readonly<Record<StormNodeId, number>>): number {
  return 1 + skills.multi_beam;
}

export function getBitMultiplier(skills: Readonly<Record<StormNodeId, number>>, unlockedSector: SectorId): number {
  const base = Math.pow(1.38, skills.bit_value);
  const dividend = 1 + skills.sector_dividend * 0.2 * unlockedSector;
  return base * dividend;
}

export function getOverdriveDuration(skills: Readonly<Record<StormNodeId, number>>): number {
  if (skills.overdrive_core <= 0) return 0;
  return 3.5 + skills.overdrive_core * 0.85;
}

export function getArmorDamageFactor(skills: Readonly<Record<StormNodeId, number>>, armor: number): number {
  if (armor <= 0) return 1;
  // armor=0.6 means 40% damage without pierce; armor_pierce overcomes armor and grants bonus
  const effectiveArmor = Math.max(0, armor - skills.armor_pierce * 0.22);
  const bonus = skills.armor_pierce >= 3 ? 1 + (skills.armor_pierce - 2) * 0.28 : 1;
  return (1 - effectiveArmor) * bonus;
}

export function getShieldDamageMult(skills: Readonly<Record<StormNodeId, number>>): number {
  return 1 + skills.shield_breaker * 0.95;
}
