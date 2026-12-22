/**
 * Pure deterministic types for 《抽刃弹穹》(Slapblade) — DOM-free / Node-free.
 * Real-time top-down kinetic arena where you wield ONE single physical ricocheting blade:
 * Slap-Boost it in midair (Tier 1 -> 4), Mag-Recall skewer it back, and Parry-Counter
 * hostile crimson blades reflected by Shielders or hurled back by the Blade Tyrant Boss!
 */

export const ARENA_W = 900;
export const ARENA_H = 580;
export const FIXED_DT = 1 / 60;
export const TOTAL_WAVES = 6;
export const PLAYER_MAX_HP = 5;

export type ModId =
  | 'tether_arc'
  | 'prism_split'
  | 'gravity_pin'
  | 'overdrive_nova'
  | 'parry_dash'
  | 'bumper_forge';

export interface ModSpec {
  readonly id: ModId;
  readonly name: string;
  readonly cost: number;
  readonly tag: string;
  readonly desc: string;
}

export const MOD_SPECS: Readonly<Record<ModId, ModSpec>> = {
  tether_arc: {
    id: 'tether_arc',
    name: '磁链高压弧',
    cost: 4,
    tag: '人刃拉线实时电切',
    desc: '主角与飞行中的飞刃之间拉出持续高压电链，穿过连线的敌人持续受高额破甲电击！',
  },
  prism_split: {
    id: 'prism_split',
    name: '折光残影刃',
    cost: 4,
    tag: '撞墙/抽击分裂弹球刃',
    desc: '2 阶以上飞刃每次抽击或撞击墙壁/棱柱时，额外分裂出 1 道高速弹跳残影刃！',
  },
  gravity_pin: {
    id: 'gravity_pin',
    name: '引力穿串强拉',
    cost: 4,
    tag: '右键强拉吸怪 + 伤害翻倍',
    desc: '右键磁力强拉时沿途卷入 95px 内所有敌人强行穿串，强拉贯穿伤害翻倍并缩减冷却！',
  },
  overdrive_nova: {
    id: 'overdrive_nova',
    name: '超频熔火尾迹',
    cost: 4,
    tag: '3-4 阶爆燃尾迹 + 连锁殉爆',
    desc: '3–4 阶飞刃沿途留下炽热熔火场，击杀敌人引发范围爆燃并引爆周围熔桶怪！',
  },
  parry_dash: {
    id: 'parry_dash',
    name: '瞬步抽刃斩',
    cost: 4,
    tag: '抽刃扩大判定 + 无敌滑步',
    desc: '抽击环半径大幅扩张（88 → 118px），每次成功抽刃瞬间触发无敌瞬步并额外提速！',
  },
  bumper_forge: {
    id: 'bumper_forge',
    name: '棱柱铸造师',
    cost: 4,
    tag: '抽刃现造弹跳棱柱 + 反弹增伤',
    desc: '成功抽刃时在场中铸造临时动能棱柱（最多 2 座），飞刃撞击棱柱伤害 +45% 并恢复弹跳！',
  },
};

export type BladeMode = 'held' | 'flying' | 'recalling' | 'stolen' | 'boss_held' | 'hostile';

export interface BladeState {
  mode: BladeMode;
  x: number;
  y: number;
  vx: number;
  vy: number;
  tier: 1 | 2 | 3 | 4;
  radius: number;
  spin: number;
  bouncesLeft: number;
  launchGrace: number;
  parryCounter: boolean;
  holderEnemyId: number | null;
  bossHoldTimer: number; // 0.75s telegraph before Boss hurls hostile crimson blade!
  hostileTelegraphMs: number;
  hitCooldowns: Record<number, number>;
  trail: Array<{ x: number; y: number; tier: number; hostile: boolean }>;
}

export interface EchoBlade {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  ttl: number;
  maxTtl: number;
  spin: number;
  hitCooldowns: Record<number, number>;
}

export interface Bumper {
  id: number;
  x: number;
  y: number;
  radius: number;
  temporary: boolean;
  ttl: number;
  hitFlash: number;
}

export interface FirePatch {
  x: number;
  y: number;
  radius: number;
  ttl: number;
  maxTtl: number;
}

export type EnemyKind = 'chaser' | 'shielder' | 'magnet_thief' | 'bomber' | 'blade_tyrant';

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  speed: number;
  facing: number;
  hitFlash: number;
  stunTimer: number;
  // Boss / Thief cooldowns
  catchCooldown: number;
  dashCooldown: number;
  dashTelegraph: number;
  dashTargetX: number;
  dashTargetY: number;
}

export interface RingFx {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  ttl: number;
  maxTtl: number;
}

export interface PopFx {
  x: number;
  y: number;
  text: string;
  color: string;
  ttl: number;
  maxTtl: number;
  big?: boolean;
}

export interface SlapTelemetry {
  totalKills: number;
  kineticKills: number; // Tier >= 2 slap kills + recall skewer + hostile parry + tether + bomber chains
  tier1ChipKills: number;
  slapBoosts: number;
  maxTierReached: number;
  tier3PlusSlaps: number;
  hostileParries: number;
  recallsUsed: number;
  bomberChains: number;
  bossCatchesStarted: number;
  bossHostileHurls: number;
  minHostileWindowMs: number | null;
  firstTier3AtMs: number | null;
  firstParryAtMs: number | null;
  firstBossCatchAtMs: number | null;
  playerHitsTaken: number;
  minEnemyDistRatio: number; // closest danger ratio [0..1] where 1 = enemies reached player!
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

export interface SlapbladeInput {
  moveX: number; // -1..1
  moveY: number; // -1..1
  aimX: number;
  aimY: number;
  primaryPressed: boolean; // Throw when held, Slap-Boost / Parry when blade in ring!
  recallPressed: boolean; // Right-click Mag-Recall!
}

export interface SlapbladeState {
  phase: 'wave' | 'shop' | 'won' | 'lost';
  seed: number;
  rng: number;
  time: number;
  stepIndex: number;
  waveIndex: number; // 1..6
  totalWaves: number;
  hitstopTimer: number;
  overdriveFlash: number;
  player: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    hp: number;
    maxHp: number;
    radius: number;
    aimAngle: number;
    invulnTimer: number;
    recallCooldown: number;
    slapBufferTimer: number;
    recallBufferTimer: number;
    slapSwingFlash: number;
  };
  cores: number;
  totalCoresEarned: number;
  totalCoresSpent: number;
  installedMods: ModId[];
  ablateKinetic: boolean;
  nextEntityId: number;
  blade: BladeState;
  echoBlades: EchoBlade[];
  bumpers: Bumper[];
  firePatches: FirePatch[];
  enemies: EnemyEntity[];
  spawnQueue: Array<{ kind: EnemyKind; delay: number }>;
  rings: RingFx[];
  pops: PopFx[];
  telemetry: SlapTelemetry;
  sfxQueue: Array<
    | { kind: 'throw' | 'bounce' | 'recall' | 'shield_deflect' | 'steal' | 'boss_catch' | 'bomber' | 'hit' | 'player_hit' | 'shop' | 'wave' }
    | { kind: 'slap'; tier: number; parry?: boolean }
  >;
}

export type SlapbladeAction =
  | { kind: 'tick'; input: SlapbladeInput; dt?: number }
  | { kind: 'buy_mod'; mod: ModId }
  | { kind: 'repair_hp' }
  | { kind: 'next_wave' };
