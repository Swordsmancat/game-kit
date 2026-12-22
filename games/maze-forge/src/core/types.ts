/**
 * Pure deterministic types for 《折路熔阵》(Maze Forge) — DOM-free / Node-free.
 */

export const GRID_COLS = 15;
export const GRID_ROWS = 10;
export const TILE_SIZE = 56;
export const FIXED_DT = 1 / 60;

export type TileTerrain = 'empty' | 'spawn' | 'core' | 'rock' | 'brazier';

export type StructureKind = 'wall' | 'tar' | 'rail' | 'mortar' | 'tesla';

export type TargetingMode = 'first' | 'strong' | 'oiled';

export type ToolMode = StructureKind | 'sunflare' | 'inspect';

export type TowerBranch =
  | 'base'
  | 'gravity_tar'
  | 'volatile_oil'
  | 'prism_rail'
  | 'thermal_rail'
  | 'cluster_mortar'
  | 'inferno_mortar'
  | 'storm_tesla'
  | 'amp_tesla';

export interface StructureSpec {
  readonly kind: StructureKind;
  readonly name: string;
  readonly cost: number;
  readonly rangeTiles: number;
  readonly cooldown: number;
  readonly damageText: string;
  readonly specialText: string;
  readonly shortDesc: string;
  readonly branches: readonly [BranchSpec, BranchSpec] | null;
}

export interface BranchSpec {
  readonly id: Exclude<TowerBranch, 'base'>;
  readonly name: string;
  readonly cost: number;
  readonly damageText: string;
  readonly statDelta: string;
  readonly shortDesc: string;
}

export const STRUCTURE_SPECS: Readonly<Record<StructureKind, StructureSpec>> = {
  wall: {
    kind: 'wall',
    name: '折路石墙',
    cost: 10,
    rangeTiles: 0,
    cooldown: 0,
    damageText: '—',
    specialText: '原地补差价升任意塔',
    shortDesc: '极低造价改写怪物路径，可随时原地升成任意炮塔（零浪费）',
    branches: null,
  },
  tar: {
    kind: 'tar',
    name: '焦油罐塔',
    cost: 35,
    rangeTiles: 3.5,
    cooldown: 1.3,
    damageText: '6 溅射',
    specialText: '50%减速 + 5s【浸油】引信',
    shortDesc: '泼洒减速焦油池并挂【浸油】，是油火多米诺连爆的引信',
    branches: [
      {
        id: 'gravity_tar',
        name: '磁吸焦油阱',
        cost: 55,
        damageText: '6 溅射 + 磁吸拉回',
        statDelta: '每 1.15s 向心拉回 42% 位置',
        shortDesc: '油池周期性将怪物向后拉回，把弯道变成走不出去的泥潭',
      },
      {
        id: 'volatile_oil',
        name: '易燃石油河',
        cost: 58,
        damageText: '6 溅射 · 双格油河',
        statDelta: '每次双格泼油 · 斜向 1.55 格连通连爆',
        shortDesc: '相邻油格自动连通成石油河，一端起火整条油河连环殉爆！',
      },
    ],
  },
  rail: {
    kind: 'rail',
    name: '穿甲磁轨',
    cost: 45,
    rangeTiles: 5.4,
    cooldown: 1.15,
    damageText: '30 直线穿透',
    specialText: '每多穿 1 怪 +35%，穿 3 怪破甲',
    shortDesc: '直线无限穿透，每多穿 1 怪伤害 +35%（专克长直走廊与重甲）',
    branches: [
      {
        id: 'prism_rail',
        name: '折射棱镜炮',
        cost: 68,
        damageText: '30 × 3次反弹破甲',
        statDelta: '弹射 3 次 · 每次反弹 +40% 破甲伤',
        shortDesc: '光束遇石墙/炮塔可反弹 3 次，在折返长廊里来回横扫！',
      },
      {
        id: 'thermal_rail',
        name: '热熔穿甲轨',
        cost: 65,
        damageText: '36 全程破甲点火',
        statDelta: '36 全程无视护甲 · 自动引爆油河',
        shortDesc: '光束无视护甲并直接点燃沿途所有浸油怪与石油河！',
      },
    ],
  },
  mortar: {
    kind: 'mortar',
    name: '烈焰迫击炮',
    cost: 50,
    rangeTiles: 4.8,
    cooldown: 1.45,
    damageText: '34 范围轰击',
    specialText: '命中浸油触发 44+ 多米诺连爆',
    shortDesc: '范围烈焰轰击；命中浸油目标触发 ×3.2 错峰油火多米诺连爆！',
    branches: [
      {
        id: 'cluster_mortar',
        name: '集束子母弹',
        cost: 70,
        damageText: '34 + 4×20 子母弹',
        statDelta: '半径 1.48 格 + 分裂 4 枚 20 伤子炸弹',
        shortDesc: '炮弹落点分裂 4 枚溅射子炸弹，覆盖整片杀阵弯道',
      },
      {
        id: 'inferno_mortar',
        name: '炼狱引爆炮',
        cost: 72,
        damageText: '42 伤 / 52 炼狱油爆',
        statDelta: '42 伤 / 52 油爆 · 燃烧死亡二次爆油',
        shortDesc: '燃烧或浸油敌人死后二次爆燃并泼油，掀起跨波次连锁！',
      },
    ],
  },
  tesla: {
    kind: 'tesla',
    name: '聚能电弧塔',
    cost: 55,
    rangeTiles: 3.9,
    cooldown: 0.85,
    damageText: '24 × 5连跳',
    specialText: '对减速/浸油双倍破甲 · 击杀促邻塔装填',
    shortDesc: '5 连跳高压电弧，对减速怪伤害翻倍，击杀加速邻塔装填',
    branches: [
      {
        id: 'storm_tesla',
        name: '风暴连锁网',
        cost: 70,
        damageText: '28 × 11连跳中继',
        statDelta: '28 伤 × 11 连跳 · 4.5 格友塔中继',
        shortDesc: '电弧跃迁增至 11 目标并可借友方电塔中继跨越整座迷宫！',
      },
      {
        id: 'amp_tesla',
        name: '易伤增幅炉',
        cost: 68,
        damageText: '24 × 5破甲 +60%易伤',
        statDelta: '破甲 + 挂 4.2s【+60%易伤】+ 充能炽日',
        shortDesc: '电弧给敌人挂 +60% 易伤标记，并急速充能主动技【炽日点火】',
      },
    ],
  },
};

export interface TowerEntity {
  id: number;
  col: number;
  row: number;
  kind: StructureKind;
  branch: TowerBranch;
  targeting: TargetingMode;
  investedGold: number;
  cooldown: number;
  angle: number;
  disruptedTimer: number;
  fireFlash: number;
  recoil: number;
  totalDamage: number;
  kills: number;
}

export interface OilPuddle {
  col: number;
  row: number;
  ttl: number;
  maxTtl: number;
  volatile: boolean;
  gravity: boolean;
  pullCooldown: number;
  ignitedFlash: number;
}

export type EnemyKind = 'grunt' | 'runner' | 'armored' | 'splitter' | 'minisplit' | 'wallbreaker' | 'leviathan';

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  x: number; // in tile coordinates (col + 0.5)
  y: number; // in tile coordinates (row + 0.5)
  hp: number;
  maxHp: number;
  armor: number; // 0..0.6 damage reduction to raw chip damage
  speed: number; // tiles per second
  radius: number; // in tiles
  reward: number;
  coreDamage: number;
  oiledTimer: number;
  burnTimer: number;
  slowTimer: number;
  vulnerableTimer: number;
  hitFlash: number;
  // Boss / Mini-boss telegraphed abilities
  abilityCooldown: number;
  telegraphTimer: number; // counts down from 0.90-0.95s -> 0
  telegraphTargetTowerId: number | null;
  summonCooldown: number;
}

export interface MortarShell {
  id: number;
  ax: number;
  ay: number;
  tx: number;
  ty: number;
  progress: number; // 0..1
  duration: number;
  damage: number;
  radius: number;
  cluster: boolean;
  inferno: boolean;
  sourceTowerId: number;
  brazierBoosted: boolean;
}

export interface PendingIgnition {
  col: number;
  row: number;
  x: number;
  y: number;
  delay: number;
  damage: number;
  radius: number;
  chainStep: number;
  inferno: boolean;
  sourceTowerId: number;
}

export interface BeamFx {
  points: Array<{ x: number; y: number }>;
  color: 'rail' | 'thermal' | 'prism' | 'tesla' | 'storm' | 'sunflare';
  width: number;
  ttl: number;
  maxTtl: number;
}

export interface RingFx {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  kind: 'oil_boom' | 'mortar' | 'sunflare' | 'gravity' | 'emp' | 'core_hit';
  ttl: number;
  maxTtl: number;
}

export interface FloatingPop {
  x: number;
  y: number;
  text: string;
  color: string;
  ttl: number;
  maxTtl: number;
  big?: boolean;
}

export interface MazeTelemetry {
  totalKills: number;
  synergyKills: number; // oil ignition + pierces >1 + slowed-tesla + inferno chain + sunflare
  rawChipKills: number;
  oilIgnitionChains: number;
  maxSingleChain: number;
  maxPathLength: number;
  baselinePathLength: number;
  prismRicochetHits: number;
  railMultiPierceShots: number;
  earlyWaveCalls: number;
  sunflareUses: number;
  bossSpawned: number;
  bossTelegraphsStarted: number;
  bossTelegraphsCompleted: number;
  minTelegraphMs: number | null;
  firstSynergyAtMs: number | null;
  firstBossTelegraphAtMs: number | null;
  climaxSamples: Array<{
    id: string;
    baselineOutput: number;
    climaxOutput: number;
    cascadeDepth: number;
    setupCount: number;
  }>;
  events: Array<{
    tier: 'input_ack' | 'micro_success' | 'state_impact' | 'power_shift' | 'climax';
    atMs: number;
    stepIndex: number;
    tag: string;
  }>;
}

export interface MazeForgeState {
  phase: 'build' | 'wave' | 'won' | 'lost';
  seed: number;
  rng: number;
  time: number;
  stepIndex: number;
  hitstopTimer: number;
  gold: number;
  totalGoldEarned: number;
  lives: number;
  maxLives: number;
  waveIndex: number; // 0 before wave 1, 1..8
  totalWaves: number;
  waveTotalEnemies: number;
  wildfireFlash: number;
  sunflareCharge: number; // 0..100
  selectedTool: ToolMode;
  selectedTowerId: number | null;
  ablateSynergies: boolean;
  nextEntityId: number;
  /** Static terrain grid [row * GRID_COLS + col] */
  terrain: TileTerrain[];
  /** BFS distance-to-core field [row * GRID_COLS + col], Infinity if blocked */
  distField: number[];
  /** Spawn points (tiles) */
  spawns: Array<{ col: number; row: number }>;
  /** Hearth Core tile */
  core: { col: number; row: number };
  /** Active spawn queue for current / stacked waves */
  spawnQueue: Array<{ kind: EnemyKind; spawnIdx: number; delay: number; waveNum: number }>;
  towers: TowerEntity[];
  puddles: OilPuddle[];
  enemies: EnemyEntity[];
  shells: MortarShell[];
  pendingIgnitions: PendingIgnition[];
  beams: BeamFx[];
  rings: RingFx[];
  pops: FloatingPop[];
  telemetry: MazeTelemetry;
  sfxQueue: Array<
    | { kind: 'place' | 'upgrade' | 'sell' | 'rail' | 'prism' | 'mortar' | 'tar' | 'tesla' | 'sunflare' | 'wave' | 'emp' | 'core_hit' | 'gold' }
    | { kind: 'oil_chain'; step: number }
  >;
}

export type MazeForgeAction =
  | { kind: 'tick'; dt?: number }
  | { kind: 'place'; col: number; row: number; structure: StructureKind }
  | { kind: 'upgrade_wall'; towerId: number; structure: Exclude<StructureKind, 'wall'> }
  | { kind: 'branch'; towerId: number; branch: Exclude<TowerBranch, 'base'> }
  | { kind: 'set_targeting'; towerId: number; targeting: TargetingMode }
  | { kind: 'sell'; towerId: number }
  | { kind: 'start_wave' }
  | { kind: 'cast_sunflare'; col: number; row: number };
