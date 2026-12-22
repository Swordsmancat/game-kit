/**
 * Pure deterministic types for 《移阵反杀》(Vector Breach) — DOM-free / Node-free.
 * Turn-based 8x8 telegraphed displacement tactics with momentum dominoes & friendly-fire redirection.
 */

export const BOARD_SIZE = 8;
export const MAX_GRID_HP = 7;
export const TOTAL_SECTORS = 4;

export type TileKind = 'ground' | 'magma' | 'building' | 'cracked' | 'mine' | 'mountain';

export type Dir4 = { readonly dx: -1 | 0 | 1; readonly dy: -1 | 0 | 1 };

export const ORTHO_DIRS: readonly Dir4[] = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

export type MechRole = 'vanguard' | 'weaver' | 'prism';

export type ModId =
  | 'quake_slam'
  | 'chain_ram'
  | 'phase_swap'
  | 'gravity_vortex'
  | 'force_fire'
  | 'cryo_lock';

export interface ModSpec {
  readonly id: ModId;
  readonly mech: MechRole;
  readonly name: string;
  readonly cost: number;
  readonly shortTag: string;
  readonly desc: string;
}

export const MOD_SPECS: Readonly<Record<ModId, ModSpec>> = {
  quake_slam: {
    id: 'quake_slam',
    mech: 'vanguard',
    name: '地震着陆模块',
    cost: 4,
    shortTag: '着陆十字震退全邻格',
    desc: '先锋冲撞停止时释放十字震波，将自身周围 4 格单位全部震退 1 格！',
  },
  chain_ram: {
    id: 'chain_ram',
    mech: 'vanguard',
    name: '惯性链撞引擎',
    cost: 4,
    shortTag: '碰撞动量传递多米诺',
    desc: '冲撞撞击其他单位时将滑行惯性传给后方目标，连环顶入熔岩/地雷！',
  },
  phase_swap: {
    id: 'phase_swap',
    mech: 'weaver',
    name: '相位换位掉头器',
    cost: 4,
    shortTag: '换位 + 180° 反向射友军',
    desc: '解锁技能 [2]：与直线上任意单位瞬移换位，并令敌方瞄准方向直接 180° 掉头！',
  },
  gravity_vortex: {
    id: 'gravity_vortex',
    mech: 'weaver',
    name: '引力聚爆漩涡',
    cost: 4,
    shortTag: '4 格向心拉撞 + 拉入险地',
    desc: '解锁技能 [2]：在目标格引爆引力奇点，将周围 4 格单位同时拉向中心互撞或拉进熔岩！',
  },
  force_fire: {
    id: 'force_fire',
    mech: 'prism',
    name: '神经诱发扳机',
    cost: 4,
    shortTag: '侧推后强迫目标立刻开火',
    desc: '折光侧推命中后强制目标当下立刻按新朝向开火，当场射杀友军或引爆孢子！',
  },
  cryo_lock: {
    id: 'cryo_lock',
    mech: 'prism',
    name: '极寒折射棱镜',
    cost: 4,
    shortTag: '侧推 + 冻结取消敌方攻击',
    desc: '折光侧推附加 1 回合冻结，彻底取消目标本回合攻击（对 Boss 仍造成 +1 破甲寒伤）！',
  },
};

export type SkillId =
  | 'rocket_ram'
  | 'mag_grapple'
  | 'phase_swap_cast'
  | 'vortex_cast'
  | 'prism_left'
  | 'prism_right';

export interface SkillSpec {
  readonly id: SkillId;
  readonly name: string;
  readonly range: number;
  readonly summary: string;
}

export const SKILL_SPECS: Readonly<Record<SkillId, SkillSpec>> = {
  rocket_ram: {
    id: 'rocket_ram',
    name: '火箭冲撞',
    range: 4,
    summary: '直线冲锋撞击目标：2 伤 + 击退 2 格（撞墙/撞怪额外 +1 破甲撞击伤）',
  },
  mag_grapple: {
    id: 'mag_grapple',
    name: '磁力钩索',
    range: 6,
    summary: '将直线上目标拉至身前（可拉进熔岩/地雷），或钩住山体/建筑将自己拉过去',
  },
  phase_swap_cast: {
    id: 'phase_swap_cast',
    name: '相位换位',
    range: 6,
    summary: '与直线上任意单位瞬移换位，并令敌人攻击方向 180° 掉头反杀友军！',
  },
  vortex_cast: {
    id: 'vortex_cast',
    name: '引力漩涡',
    range: 5,
    summary: '在目标格生成奇点，将周围 4 格全部向心拉扯 1 格互撞/落坑！',
  },
  prism_left: {
    id: 'prism_left',
    name: '左折光束',
    range: 7,
    summary: '直线激光 1 伤，并将目标向射线左侧垂直侧推 1 格（精准改道敌方弹道！）',
  },
  prism_right: {
    id: 'prism_right',
    name: '右折光束',
    range: 7,
    summary: '直线激光 1 伤，并将目标向射线右侧垂直侧推 1 格（精准改道敌方弹道！）',
  },
};

export type EnemyKind = 'beetle' | 'hornet' | 'mortar_bug' | 'spore' | 'juggernaut' | 'colossus';

export interface EnemyIntent {
  readonly kind: 'melee' | 'beam' | 'mortar' | 'spore_boom' | 'ram' | 'colossus_dual';
  readonly dx: -1 | 0 | 1;
  readonly dy: -1 | 0 | 1;
  /** Target tile for ranged mortar (shifts when mortar_bug is displaced!). */
  readonly targetX: number;
  readonly targetY: number;
  readonly damage: number;
  readonly push: number;
  /** Secondary axis for Sector 4 Colossus dual-telegraph! */
  readonly secondaryDx?: -1 | 0 | 1;
  readonly secondaryDy?: -1 | 0 | 1;
}

export interface UnitEntity {
  id: number;
  team: 'player' | 'enemy';
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  moveRange: number;
  armored: boolean;
  flying: boolean;
  massive: boolean;
  frozen: boolean;
  shielded?: boolean;
  // Player-only fields
  role?: MechRole;
  moved?: boolean;
  acted?: boolean;
  movedFromX?: number;
  movedFromY?: number;
  // Enemy-only fields
  enemyKind?: EnemyKind;
  intent?: EnemyIntent | null;
}

export interface SpawnRift {
  x: number;
  y: number;
  enemyKind: EnemyKind;
}

export interface ResolutionCue {
  kind:
    | 'move'
    | 'beam'
    | 'lob'
    | 'push'
    | 'bump'
    | 'magma_kill'
    | 'mine_boom'
    | 'spore_boom'
    | 'friendly_fire'
    | 'grid_hit'
    | 'freeze'
    | 'spawn_block'
    | 'swap'
    | 'vortex'
    | 'boss_attack';
  ax: number;
  ay: number;
  bx: number;
  by: number;
  label?: string;
  color?: string;
  damage?: number;
}

export interface ActionPreviewSummary {
  legal: boolean;
  kills: number;
  magmaKills: number;
  friendlyFirePredicted: number;
  gridThreatDelta: number; // negative = threats saved!
  gridDamageCaused: number; // >0 = warning, hitting own building!
  totalDamage: number;
  chainSteps: number;
  cues: ResolutionCue[];
  resultingUnits: Array<{ id: number; team: 'player' | 'enemy'; x: number; y: number; hp: number; dead: boolean; intent?: EnemyIntent | null }>;
}

export interface VectorTelemetry {
  totalKills: number;
  displacementKills: number; // magma + bump + mine + spore + friendly fire + forced fire
  rawDirectKills: number;
  friendlyFireHits: number;
  friendlyFireKills: number;
  magmaKills: number;
  sporeChainBooms: number;
  riftsBlocked: number;
  threatsNegated: number;
  gridDamageTaken: number;
  colossusTelegraphs: number;
  firstFriendlyFireAtStep: number | null;
  firstHazardKillAtStep: number | null;
  firstBossTelegraphAtStep: number | null;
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

export interface TurnSnapshot {
  tiles: TileKind[];
  mountainHp: number[];
  units: UnitEntity[];
  rifts: SpawnRift[];
  gridHp: number;
  sectorGridDamage: number;
  magmaKills: number;
  friendlyFireHits: number;
  friendlyFireKills: number;
  threatsNegated: number;
}

export interface VectorBreachState {
  phase: 'player_turn' | 'shop' | 'won' | 'lost';
  seed: number;
  rng: number;
  sectorIndex: number; // 1..4
  turnIndex: number; // 1..maxTurns
  maxTurns: number;
  stepIndex: number;
  gridHp: number;
  maxGridHp: number;
  scrap: number;
  totalScrapEarned: number;
  totalScrapSpent: number;
  sectorGridDamage: number;
  resetsLeft: number;
  nextSectorShields: boolean;
  installedMods: ModId[];
  ablateDisplacement: boolean;
  nextEntityId: number;
  /** 8x8 tile grid [y * BOARD_SIZE + x] */
  tiles: TileKind[];
  /** Remaining HP for mountains (2 -> 1 -> ground) */
  mountainHp: number[];
  units: UnitEntity[];
  rifts: SpawnRift[];
  /** Snapshot at start of player turn for 1x/battle Tactical Reset (R) */
  turnStartSnapshot: TurnSnapshot | null;
  /** Last action cues emitted for animated choreography & VFX */
  lastCues: ResolutionCue[];
  telemetry: VectorTelemetry;
}

export type VectorBreachAction =
  | { kind: 'move'; unitId: number; x: number; y: number }
  | { kind: 'undo_move'; unitId: number }
  | { kind: 'attack'; unitId: number; skill: SkillId; tx: number; ty: number }
  | { kind: 'end_turn' }
  | { kind: 'reset_turn' }
  | { kind: 'buy_mod'; mod: ModId }
  | { kind: 'repair_grid' }
  | { kind: 'buy_shields' }
  | { kind: 'next_sector' };
