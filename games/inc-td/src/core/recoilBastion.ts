/**
 * 《熔核重炮》(Slag Bastion / Recoil Bastion) — Pure Deterministic Core (Phase 1.2 Peak-Moment Overhaul)
 *
 * Chassis × Twist:
 *   realtime-overdrive × physics-momentum-chain × domino chain-detonation
 *   - Beat 1 (Paint Slag & Bowl): Aim 360° & hold Left Click to Overclock. Heavy kinetic slugs
 *     knock enemies backward into billiard collisions and ignite them with glowing MOLTEN SLAG stacks.
 *     Red Zone (70%–99% heat) supercharges slugs (+85% knockback, 2× slag, live Combo Multiplier,
 *     and at Tier 3 morphs the cannon into a full-screen piercing Magma Rail-Laser!).
 *   - Beat 2 (Risk the Edge): Hitting 100% triggers a 2.4s Overheat Meltdown that jams guns AND
 *     snuffs out all active Slag Marks — real tension!
 *   - Beat 3 (Signature "HELL YEAH!" Payoff — THERMAL DETONATE on Right-Click / Space in Red Zone):
 *     Triggers hitstop + 360° Molten Blast Ring + STAGGERED DOMINO DETONATION of EVERY Slag-Marked
 *     enemy across the entire arena (0.055s cascade per target!), blasting survivors into Volatile
 *     Gold Ore Clusters that explode in secondary golden blasts and shower magnetic alloy fountains!
 */
import { ARENA_HALF_H, ARENA_HALF_W, clamp, dist, distSq, FIXED_DT, nextRand, pointToSegmentDist } from './math';

export type RecoilUpgradeId =
  | 'heavy_slug'
  | 'slag_blast'
  | 'pierce_rail'
  | 'ore_bomb'
  | 'chain_ignite'
  | 'magma_laser'
  | 'vortex_siphon'
  | 'jackpot_forge';

export interface RecoilUpgradeSpec {
  readonly id: RecoilUpgradeId;
  readonly tier: 1 | 2 | 3;
  readonly requires?: RecoilUpgradeId;
  readonly name: string;
  readonly shortDesc: string;
  readonly maxLevel: number;
  readonly costs: readonly number[];
}

export const RECOIL_UPGRADES: readonly RecoilUpgradeSpec[] = [
  // Tier 1 (Root nodes available from Run 1)
  {
    id: 'heavy_slug',
    tier: 1,
    name: '重锤保龄球',
    shortDesc: '击退动量 +45%、撞击伤害 +60%，撞飞敌人会沿途传染【熔火烙印】',
    maxLevel: 4,
    costs: [68, 195, 520, 1300],
  },
  {
    id: 'slag_blast',
    tier: 1,
    name: '熔核扩爆炉',
    shortDesc: '堡垒血量 +28，红区【熔核引爆】爆破半径与威力激增，连爆倍率递增',
    maxLevel: 4,
    costs: [78, 225, 600, 1500],
  },
  // Tier 2 (Unlocked step-by-step from Tier 1)
  {
    id: 'pierce_rail',
    tier: 2,
    requires: 'heavy_slug',
    name: '贯通穿甲轨',
    shortDesc: '主炮穿透 +1（1→4），一炮串烧整排敌人挂满熔火直撞金矿',
    maxLevel: 3,
    costs: [145, 390, 980],
  },
  {
    id: 'ore_bomb',
    tier: 2,
    requires: 'heavy_slug',
    name: '高能金矿爆破',
    shortDesc: '外圈金矿增至 6/8/10 座；撞碎金矿时引发金色二次大爆炸并双倍喷金',
    maxLevel: 3,
    costs: [125, 340, 860],
  },
  {
    id: 'chain_ignite',
    tier: 2,
    requires: 'slag_blast',
    name: '二段连锁引燃',
    shortDesc: '熔核爆炸波及的敌人会被瞬间引燃并在 0.18s 后二次连锁爆破',
    maxLevel: 3,
    costs: [135, 365, 920],
  },
  // Tier 3 (Fogged exponential morphological payoffs!)
  {
    id: 'magma_laser',
    tier: 3,
    requires: 'pierce_rail',
    name: '红区熔岩轨道激光',
    shortDesc: '进入 70%+ 红区时，主炮变形为贯通全屏的炽白熔岩光束横扫挂熔火！',
    maxLevel: 3,
    costs: [380, 960, 2200],
  },
  {
    id: 'vortex_siphon',
    tier: 3,
    requires: 'chain_ignite',
    name: '热浪磁暴虹吸',
    shortDesc: '引爆泄压时喷射 6/10/14 发破矿碎弹，并卷起全屏吸金磁暴',
    maxLevel: 3,
    costs: [345, 880, 2000],
  },
  {
    id: 'jackpot_forge',
    tier: 3,
    requires: 'ore_bomb',
    name: '连爆熔炼倍增',
    shortDesc: '每次 ≥3 连熔爆或破矿收益再乘 +45%/级，大幅抬高连爆倍率上限',
    maxLevel: 3,
    costs: [315, 800, 1850],
  },
];

export type RecoilEnemyKind = 'grunt' | 'bruiser' | 'rammer';

export interface RecoilEnemy {
  id: number;
  kind: RecoilEnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  mass: number;
  hp: number;
  maxHp: number;
  speed: number;
  reward: number;
  knockbackTimer: number;
  slagStacks: number; // 0..3 molten slag marks waiting to be chain-detonated!
  slagTimer: number; // decays slowly if ignored, snuffed on Overheat!
  shieldActive: boolean;
  shieldBrokenTimer: number;
  hitFlash: number;
  telegraphTimer: number;
  dashTimer: number;
  dashVx: number;
  dashVy: number;
  telegraphCompleted: boolean;
}

export interface OreVein {
  id: number;
  angle: number;
  orbitRadius: number;
  orbitSpeed: number;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  respawnTimer: number;
  hitFlash: number;
}

export interface RecoilProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  knockback: number;
  pierceLeft: number;
  isRedZone: boolean;
  isShrapnel: boolean;
  hitIds: number[];
  ttl: number;
}

export interface AlloyChunk {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  age: number;
}

export interface PendingDetonation {
  enemyId: number;
  fallbackX: number;
  fallbackY: number;
  stacks: number;
  delay: number;
  chainStep: number; // 1, 2, 3... for escalating pitch & jackpot multiplier!
  generation: number; // 0 = direct vent, 1 = secondary chain_ignite!
}

export interface RecoilBeamFx {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  width: number;
  ttl: number;
  maxTtl: number;
}

export interface RecoilFx {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  kind: 'vent' | 'slag_boom' | 'crash' | 'ore_shatter' | 'overheat' | 'core_hit';
  ttl: number;
  maxTtl: number;
}

export interface FloatingCallout {
  x: number;
  y: number;
  text: string;
  color: string;
  ttl: number;
  maxTtl: number;
  big?: boolean;
}

export interface RecoilMetaState {
  alloy: number;
  lifetimeAlloy: number;
  runNumber: number;
  bestWave: number;
  bestSurvivalSec: number;
  bestChainBurst: number;
  upgrades: Record<RecoilUpgradeId, number>;
}

export interface RecoilTelemetry {
  totalKills: number;
  bowlingKills: number;
  ventKills: number;
  slagChainKills: number;
  bulletKills: number;
  bowlingCrashes: number;
  slagDetonations: number;
  maxSingleVentChain: number;
  oreShatters: number;
  redZoneVents: number;
  weakVents: number;
  overheatLockouts: number;
  ticksInRedZone: number;
  ticksOverheated: number;
  ticksTotal: number;
  rammersSpawned: number;
  rammerTelegraphsStarted: number;
  rammerTelegraphsCompleted: number;
  rammerShieldsBroken: number;
  firstVentAtMs: number | null;
  firstSlagChainAtMs: number | null;
  firstBowlingAtMs: number | null;
  minTelegraphMs: number | null;
  alloyCollected: number;
  events: Array<{
    tier: 'input_ack' | 'micro_success' | 'state_impact' | 'power_shift' | 'climax';
    atMs: number;
    stepIndex: number;
    tag: string;
  }>;
}

export interface RecoilBastionState {
  phase: 'playing' | 'upgrade';
  seed: number;
  rng: number;
  time: number;
  stepIndex: number;
  runDuration: number;
  coreHp: number;
  coreMaxHp: number;
  coreFlash: number;
  turretAngle: number;
  recoilOffset: number;
  heat: number; // 0..100
  overheatTimer: number;
  overclockHeld: boolean;
  fireCooldown: number;
  siphonTimer: number; // >0 global magnetic gold vacuum after Vent!
  hitstopTimer: number; // crisp 50-70ms freeze-frame on big detonations!
  activeChainCount: number; // tracks live chain burst during a Vent cascade
  activeChainAlloy: number;
  waveIndex: number;
  subWaveTimer: number;
  spawnBudget: number;
  spawnCooldown: number;
  nextEntityId: number;
  aimX: number;
  aimY: number;
  runAlloy: number;
  runWon: boolean | null;
  ablateKineticAndVent: boolean;
  enemies: RecoilEnemy[];
  ores: OreVein[];
  projectiles: RecoilProjectile[];
  chunks: AlloyChunk[];
  pendingDetonations: PendingDetonation[];
  beams: RecoilBeamFx[];
  fx: RecoilFx[];
  callouts: FloatingCallout[];
  meta: RecoilMetaState;
  telemetry: RecoilTelemetry;
  sfxQueue: Array<
    | { kind: 'shot' | 'shot_red' | 'laser' | 'crash' | 'ore' | 'vent' | 'overheat' | 'alloy' | 'hit' | 'shield_break' }
    | { kind: 'chain_boom'; step: number }
  >;
}

export type RecoilBastionAction =
  | { kind: 'tick'; dt?: number }
  | { kind: 'aim'; x: number; y: number }
  | { kind: 'set_overclock'; held: boolean }
  | { kind: 'vent' }
  | { kind: 'buy_upgrade'; upgradeId: RecoilUpgradeId }
  | { kind: 'start_next_run'; seed?: number };

export const BASTION_RADIUS = 30;
export const RED_ZONE_THRESHOLD = 70; // 70..99% Red Zone gives generous 1.0s+ greed window!
export const OVERHEAT_LOCKOUT_S = 2.4;
export const RAMMER_TELEGRAPH_S = 0.9;

export function isRecoilUpgradeUnlocked(meta: RecoilMetaState, id: RecoilUpgradeId): boolean {
  const spec = RECOIL_UPGRADES.find((u) => u.id === id);
  if (!spec) return false;
  if (!spec.requires) return true;
  return meta.upgrades[spec.requires] >= 1;
}

export function getRecoilStats(meta: RecoilMetaState) {
  const u = meta.upgrades;
  return {
    knockbackForce: 175 * (1 + u.heavy_slug * 0.42),
    bowlingDamageMult: 1 + u.heavy_slug * 0.55,
    bowlingSpreadsSlag: u.heavy_slug >= 1,
    coreMaxHp: 56 + u.slag_blast * 28,
    overheatLockout: Math.max(1.3, OVERHEAT_LOCKOUT_S - u.slag_blast * 0.22),
    overclockInterval: Math.max(0.145, 0.235 - u.slag_blast * 0.02),
    ventRadius: 132 + u.slag_blast * 36 + u.vortex_siphon * 26,
    ventBlastBase: 285 + u.slag_blast * 65 + u.heavy_slug * 65,
    slagBoomRadius: 64 + u.slag_blast * 18,
    slagBoomDamage: 16 + u.slag_blast * 11,
    chainBonusPerPop: 0.14 + u.slag_blast * 0.08 + u.jackpot_forge * 0.12,
    pierceCount: 1 + u.pierce_rail,
    hasMagmaLaser: u.magma_laser >= 1,
    laserWidth: 14 + u.magma_laser * 8,
    laserDamage: 24 + u.magma_laser * 16,
    oreCount: 4 + u.ore_bomb * 2,
    oreExplosionRadius: u.ore_bomb === 0 ? 64 : 108 + u.ore_bomb * 24,
    oreExplosionDamage: u.ore_bomb === 0 ? 16 : 44 + u.ore_bomb * 22,
    oreRespawnSec: Math.max(3.0, 7.8 - u.ore_bomb * 1.4),
    chainIgniteDepth: u.chain_ignite,
    ventShrapnel: u.vortex_siphon === 0 ? 0 : u.vortex_siphon === 1 ? 6 : u.vortex_siphon === 2 ? 10 : 14,
    siphonDuration: u.vortex_siphon === 0 ? 0.45 : 1.4 + u.vortex_siphon * 0.5,
    magnetRadius: 100 + u.ore_bomb * 55 + u.vortex_siphon * 70,
    alloyMult: 1 + u.jackpot_forge * 0.45 + u.ore_bomb * 0.18,
  };
}

export function createInitialRecoilMeta(): RecoilMetaState {
  return {
    alloy: 0,
    lifetimeAlloy: 0,
    runNumber: 1,
    bestWave: 1,
    bestSurvivalSec: 0,
    bestChainBurst: 0,
    upgrades: {
      heavy_slug: 0,
      slag_blast: 0,
      pierce_rail: 0,
      ore_bomb: 0,
      chain_ignite: 0,
      magma_laser: 0,
      vortex_siphon: 0,
      jackpot_forge: 0,
    },
  };
}

function emptyRecoilTelemetry(): RecoilTelemetry {
  return {
    totalKills: 0,
    bowlingKills: 0,
    ventKills: 0,
    slagChainKills: 0,
    bulletKills: 0,
    bowlingCrashes: 0,
    slagDetonations: 0,
    maxSingleVentChain: 0,
    oreShatters: 0,
    redZoneVents: 0,
    weakVents: 0,
    overheatLockouts: 0,
    ticksInRedZone: 0,
    ticksOverheated: 0,
    ticksTotal: 0,
    rammersSpawned: 0,
    rammerTelegraphsStarted: 0,
    rammerTelegraphsCompleted: 0,
    rammerShieldsBroken: 0,
    firstVentAtMs: null,
    firstSlagChainAtMs: null,
    firstBowlingAtMs: null,
    minTelegraphMs: null,
    alloyCollected: 0,
    events: [],
  };
}

export function createRecoilBastionState(
  seed = 202,
  options?: { meta?: RecoilMetaState; ablateKineticAndVent?: boolean },
): RecoilBastionState {
  const meta: RecoilMetaState = options?.meta
    ? { ...options.meta, upgrades: { ...options.meta.upgrades } }
    : createInitialRecoilMeta();
  const stats = getRecoilStats(meta);

  let rng = seed >>> 0;
  let nextId = 1;
  const ores: OreVein[] = [];
  for (let i = 0; i < stats.oreCount; i++) {
    let r: number;
    [r, rng] = nextRand(rng);
    const angle = (i / stats.oreCount) * Math.PI * 2 + r * 0.35;
    const orbitRadius = 212 + (i % 2) * 34;
    ores.push({
      id: nextId++,
      angle,
      orbitRadius,
      orbitSpeed: (i % 2 === 0 ? 1 : -1) * 0.14,
      x: Math.cos(angle) * orbitRadius,
      y: Math.sin(angle) * orbitRadius * 0.78,
      radius: 22,
      hp: 40,
      maxHp: 40,
      respawnTimer: 0,
      hitFlash: 0,
    });
  }

  return {
    phase: 'playing',
    seed,
    rng,
    time: 0,
    stepIndex: 0,
    runDuration: 36,
    coreHp: stats.coreMaxHp,
    coreMaxHp: stats.coreMaxHp,
    coreFlash: 0,
    turretAngle: 0,
    recoilOffset: 0,
    heat: 0,
    overheatTimer: 0,
    overclockHeld: false,
    fireCooldown: 0.14,
    siphonTimer: 0,
    hitstopTimer: 0,
    activeChainCount: 0,
    activeChainAlloy: 0,
    waveIndex: 1,
    subWaveTimer: 8.5,
    spawnBudget: 13,
    spawnCooldown: 0.35,
    nextEntityId: nextId,
    aimX: 160,
    aimY: 0,
    runAlloy: 0,
    runWon: null,
    ablateKineticAndVent: Boolean(options?.ablateKineticAndVent),
    enemies: [],
    ores,
    projectiles: [],
    chunks: [],
    pendingDetonations: [],
    beams: [],
    fx: [],
    callouts: [],
    meta,
    telemetry: emptyRecoilTelemetry(),
    sfxQueue: [],
  };
}

function recordRecoilEvent(
  s: RecoilBastionState,
  tier: RecoilTelemetry['events'][number]['tier'],
  tag: string,
): void {
  if (s.telemetry.events.length < 3000) {
    s.telemetry.events.push({ tier, atMs: Math.round(s.time * 1000), stepIndex: s.stepIndex, tag });
  }
}

function addCallout(s: RecoilBastionState, x: number, y: number, text: string, color: string, big = false): void {
  if (s.callouts.length > 24) s.callouts.shift();
  s.callouts.push({ x, y, text, color, ttl: big ? 1.05 : 0.72, maxTtl: big ? 1.05 : 0.72, big });
}

function spawnAlloy(s: RecoilBastionState, x: number, y: number, totalValue: number, count: number): void {
  const actualCount = Math.min(count, Math.max(1, totalValue));
  const basePer = Math.floor(totalValue / actualCount);
  const rem = totalValue - basePer * actualCount;
  for (let i = 0; i < actualCount; i++) {
    let rA: number;
    let rS: number;
    [rA, s.rng] = nextRand(s.rng);
    [rS, s.rng] = nextRand(s.rng);
    const ang = rA * Math.PI * 2;
    const spd = 70 + rS * 105;
    const val = basePer + (i < rem ? 1 : 0);
    if (val <= 0) continue;
    s.chunks.push({
      id: s.nextEntityId++,
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      value: val,
      age: 0,
    });
  }
}

function applySlagMark(s: RecoilBastionState, enemy: RecoilEnemy, stacks: number): void {
  if (s.ablateKineticAndVent || enemy.hp <= 0) return;
  enemy.slagStacks = Math.min(3, enemy.slagStacks + stacks);
  enemy.slagTimer = 5.5;
}

function spawnRecoilEnemy(s: RecoilBastionState, kind: RecoilEnemyKind): void {
  let r1: number;
  let r2: number;
  [r1, s.rng] = nextRand(s.rng);
  [r2, s.rng] = nextRand(s.rng);
  const angle = r1 * Math.PI * 2;
  const x = Math.cos(angle) * (ARENA_HALF_W - 18);
  const y = Math.sin(angle) * (ARENA_HALF_H - 18);
  const waveScale = Math.pow(1.94, s.waveIndex - 1);

  if (kind === 'rammer') {
    const hp = Math.round(165 * waveScale);
    s.enemies.push({
      id: s.nextEntityId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: 20,
      mass: 2.3,
      hp,
      maxHp: hp,
      speed: 58 + (s.waveIndex - 1) * 5,
      reward: 3 + s.waveIndex,
      knockbackTimer: 0,
      slagStacks: 0,
      slagTimer: 0,
      shieldActive: true,
      shieldBrokenTimer: 0,
      hitFlash: 0,
      telegraphTimer: 0,
      dashTimer: 0,
      dashVx: 0,
      dashVy: 0,
      telegraphCompleted: false,
    });
    s.telemetry.rammersSpawned += 1;
    return;
  }

  if (kind === 'bruiser') {
    const hp = Math.round(92 * waveScale);
    s.enemies.push({
      id: s.nextEntityId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: 15,
      mass: 1.6,
      hp,
      maxHp: hp,
      speed: 58 + r2 * 12 + (s.waveIndex - 1) * 5,
      reward: 1 + Math.floor(s.waveIndex * 0.7),
      knockbackTimer: 0,
      slagStacks: 0,
      slagTimer: 0,
      shieldActive: false,
      shieldBrokenTimer: 0,
      hitFlash: 0,
      telegraphTimer: 0,
      dashTimer: 0,
      dashVx: 0,
      dashVy: 0,
      telegraphCompleted: false,
    });
    return;
  }

  const hp = Math.round(44 * waveScale);
  s.enemies.push({
    id: s.nextEntityId++,
    kind: 'grunt',
    x,
    y,
    vx: 0,
    vy: 0,
    radius: 11,
    mass: 1.0,
    hp,
    maxHp: hp,
    speed: 82 + r2 * 16 + (s.waveIndex - 1) * 6,
    reward: s.waveIndex >= 3 ? 2 : 1,
    knockbackTimer: 0,
    slagStacks: 0,
    slagTimer: 0,
    shieldActive: false,
    shieldBrokenTimer: 0,
    hitFlash: 0,
    telegraphTimer: 0,
    dashTimer: 0,
    dashVx: 0,
    dashVy: 0,
    telegraphCompleted: false,
  });
}

function damageRecoilEnemy(
  s: RecoilBastionState,
  enemy: RecoilEnemy,
  rawDamage: number,
  source: 'bullet' | 'bowling' | 'vent' | 'slag',
  hitFromX?: number,
  hitFromY?: number,
  chainMultiplier = 1.0,
): void {
  if (enemy.hp <= 0) return;
  let dmg = rawDamage;

  if (enemy.kind === 'rammer' && enemy.shieldActive && enemy.shieldBrokenTimer <= 0 && source === 'bullet') {
    if (hitFromX !== undefined && hitFromY !== undefined) {
      const faceLen = Math.max(1, Math.hypot(enemy.x, enemy.y));
      const fx = -enemy.x / faceLen;
      const fy = -enemy.y / faceLen;
      const incLen = Math.max(1, dist(enemy.x, enemy.y, hitFromX, hitFromY));
      const ix = (hitFromX - enemy.x) / incLen;
      const iy = (hitFromY - enemy.y) / incLen;
      if (fx * ix + fy * iy > 0.25) dmg *= 0.2;
    } else {
      dmg *= 0.2;
    }
  }

  if (
    enemy.kind === 'rammer' &&
    enemy.shieldActive &&
    enemy.shieldBrokenTimer <= 0 &&
    (source === 'bowling' || source === 'vent' || source === 'slag')
  ) {
    enemy.shieldBrokenTimer = 3.5;
    enemy.telegraphTimer = 0;
    enemy.dashTimer = 0;
    s.telemetry.rammerShieldsBroken += 1;
    s.sfxQueue.push({ kind: 'shield_break' });
    addCallout(s, enemy.x, enemy.y - 24, '破盾！', '#6ef4ff');
    recordRecoilEvent(s, 'climax', 'rammer_shield_broken');
  }

  enemy.hp -= dmg;
  enemy.hitFlash = 0.14;
  if (enemy.hp <= 0) {
    s.telemetry.totalKills += 1;
    if (source === 'bowling') s.telemetry.bowlingKills += 1;
    else if (source === 'vent') s.telemetry.ventKills += 1;
    else if (source === 'slag') s.telemetry.slagChainKills += 1;
    else s.telemetry.bulletKills += 1;

    const stats = getRecoilStats(s.meta);
    const redBonus = s.heat >= RED_ZONE_THRESHOLD || source === 'vent' || source === 'slag' ? 1.5 : 1.0;
    const styleBonus =
      source === 'slag'
        ? Math.min(2.6, 1.35 * chainMultiplier) * stats.alloyMult
        : source === 'bowling'
          ? 1.25 * stats.alloyMult
          : 1.0;
    const reward = Math.max(1, Math.round(enemy.reward * redBonus * styleBonus));
    if (source === 'slag' || source === 'vent') s.activeChainAlloy += reward;
    spawnAlloy(s, enemy.x, enemy.y, reward, enemy.kind === 'rammer' ? 4 : source === 'slag' ? 2 : 1);
    recordRecoilEvent(s, enemy.kind === 'rammer' || source === 'slag' ? 'climax' : 'state_impact', `kill_${source}`);
  } else {
    recordRecoilEvent(s, 'micro_success', `hit_${source}`);
  }
}

function damageOre(s: RecoilBastionState, ore: OreVein, dmg: number): void {
  if (ore.respawnTimer > 0) return;
  const stats = getRecoilStats(s.meta);
  ore.hp -= dmg;
  ore.hitFlash = 0.16;
  if (ore.hp <= 0) {
    ore.respawnTimer = stats.oreRespawnSec;
    s.telemetry.oreShatters += 1;
    const redMult = s.heat >= RED_ZONE_THRESHOLD ? 1.6 : 1.0;
    const val = Math.max(4, Math.round((4 + s.meta.upgrades.ore_bomb * 2) * redMult * stats.alloyMult));
    spawnAlloy(s, ore.x, ore.y, val, 4);
    s.fx.push({ x: ore.x, y: ore.y, radius: 12, maxRadius: stats.oreExplosionRadius, kind: 'ore_shatter', ttl: 0.38, maxTtl: 0.38 });
    s.sfxQueue.push({ kind: 'ore' });
    addCallout(s, ore.x, ore.y - 18, `金矿炸裂 +${val}`, '#ffd859', true);
    recordRecoilEvent(s, 'climax', 'ore_shatter');

    // VOLATILE ORE BLAST: blasts & ignites nearby enemies when shattered!
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      const d = dist(ore.x, ore.y, e.x, e.y);
      if (d <= stats.oreExplosionRadius + e.radius) {
        const nx = d > 1 ? (e.x - ore.x) / d : 1;
        const ny = d > 1 ? (e.y - ore.y) / d : 0;
        e.vx += nx * 360;
        e.vy += ny * 360;
        e.knockbackTimer = 0.55;
        applySlagMark(s, e, 2);
        damageRecoilEnemy(s, e, stats.oreExplosionDamage, 'bowling');
      }
    }
  } else {
    s.sfxQueue.push({ kind: 'ore' });
  }
}

function resolveDetonation(s: RecoilBastionState, det: PendingDetonation): void {
  const stats = getRecoilStats(s.meta);
  const host = s.enemies.find((e) => e.id === det.enemyId && e.hp > 0);
  const cx = host ? host.x : det.fallbackX;
  const cy = host ? host.y : det.fallbackY;

  s.activeChainCount += 1;
  s.telemetry.slagDetonations += 1;
  s.telemetry.maxSingleVentChain = Math.max(s.telemetry.maxSingleVentChain, s.activeChainCount);
  if (s.telemetry.firstSlagChainAtMs === null) {
    s.telemetry.firstSlagChainAtMs = Math.round(s.time * 1000);
  }

  const chainMult = 1 + (s.activeChainCount - 1) * stats.chainBonusPerPop;
  const radius = stats.slagBoomRadius + (det.stacks - 1) * 16;
  const boomDmg = stats.slagBoomDamage * (1 + (det.stacks - 1) * 0.45) * Math.min(2.8, chainMult);

  s.fx.push({ x: cx, y: cy, radius: 10, maxRadius: radius, kind: 'slag_boom', ttl: 0.34, maxTtl: 0.34 });
  s.sfxQueue.push({ kind: 'chain_boom', step: s.activeChainCount });
  recordRecoilEvent(s, 'climax', 'slag_chain_detonation');

  if (host) {
    host.slagStacks = 0;
    host.slagTimer = 0;
    damageRecoilEnemy(s, host, boomDmg * 1.15, 'slag', undefined, undefined, chainMult);
  }

  // Blast & knockback nearby enemies (and trigger secondary chain_ignite wave!)
  let nextSubDelay = 0.085;
  for (const e of s.enemies) {
    if (e.hp <= 0 || e.id === det.enemyId) continue;
    const d = dist(cx, cy, e.x, e.y);
    if (d <= radius + e.radius) {
      const nx = d > 1 ? (e.x - cx) / d : 1;
      const ny = d > 1 ? (e.y - cy) / d : 0;
      const blast = (360 + s.meta.upgrades.heavy_slug * 60) / Math.sqrt(e.mass);
      e.vx += nx * blast;
      e.vy += ny * blast;
      e.knockbackTimer = Math.max(e.knockbackTimer, 0.58);
      damageRecoilEnemy(s, e, boomDmg * 0.85, 'slag', undefined, undefined, chainMult);

      // Secondary domino chain_ignite upgrade!
      if (
        e.hp > 0 &&
        det.generation < stats.chainIgniteDepth &&
        !s.pendingDetonations.some((p) => p.enemyId === e.id)
      ) {
        e.slagStacks = Math.max(1, e.slagStacks);
        s.pendingDetonations.push({
          enemyId: e.id,
          fallbackX: e.x,
          fallbackY: e.y,
          stacks: e.slagStacks,
          delay: nextSubDelay,
          chainStep: s.activeChainCount + 1,
          generation: det.generation + 1,
        });
        nextSubDelay += 0.055;
      }
    }
  }

  // Detonation shockwave also cracks nearby Gold Ore Veins!
  for (const ore of s.ores) {
    if (ore.respawnTimer <= 0 && dist(cx, cy, ore.x, ore.y) <= radius + ore.radius) {
      damageOre(s, ore, 26 + s.meta.upgrades.slag_blast * 8);
    }
  }

  if (s.activeChainCount >= 2) {
    addCallout(
      s,
      cx,
      cy - 22,
      `🔥 ${s.activeChainCount}连熔爆！×${chainMult.toFixed(1)}`,
      s.activeChainCount >= 5 ? '#fff080' : '#ff9d3b',
      s.activeChainCount >= 4,
    );
  }
}

function triggerVent(s: RecoilBastionState): void {
  if (s.phase !== 'playing' || s.overheatTimer > 0) return;
  recordRecoilEvent(s, 'input_ack', 'vent');
  if (s.ablateKineticAndVent) {
    s.heat = Math.max(0, s.heat - 35);
    return;
  }

  const stats = getRecoilStats(s.meta);
  if (s.heat < RED_ZONE_THRESHOLD) {
    // Weak cool puff outside Red Zone (encourages pushing into 70%+ Red Zone!)
    s.heat = Math.max(0, s.heat - 28);
    s.telemetry.weakVents += 1;
    s.fx.push({ x: 0, y: 0, radius: 24, maxRadius: 72, kind: 'vent', ttl: 0.2, maxTtl: 0.2 });
    return;
  }

  // FULL RED-ZONE THERMAL DETONATION!
  s.heat = 0;
  s.hitstopTimer = 0.06; // Visceral 60ms freeze-frame punch!
  s.siphonTimer = stats.siphonDuration;
  s.activeChainCount = 0;
  s.activeChainAlloy = 0;
  s.telemetry.redZoneVents += 1;
  if (s.telemetry.firstVentAtMs === null) {
    s.telemetry.firstVentAtMs = Math.round(s.time * 1000);
  }
  s.fx.push({ x: 0, y: 0, radius: 32, maxRadius: stats.ventRadius, kind: 'vent', ttl: 0.42, maxTtl: 0.42 });
  s.sfxQueue.push({ kind: 'vent' });
  recordRecoilEvent(s, 'climax', 'red_zone_vent');

  // 1. Collect all Slag-Marked targets + enemies inside Vent blast BEFORE dealing shockwave damage,
  //    so enemies killed by the initial Vent ring STILL erupt in the staggered Slag domino chain!
  const toDetonate = new Map<number, { enemyId: number; x: number; y: number; stacks: number; distSq: number }>();
  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    const d = Math.max(1, Math.hypot(e.x, e.y));
    const inRing = d <= stats.ventRadius + e.radius;
    if (inRing) {
      const blastSpd = stats.ventBlastBase / Math.sqrt(e.mass);
      e.vx += (e.x / d) * blastSpd;
      e.vy += (e.y / d) * blastSpd;
      e.knockbackTimer = 0.78;
      applySlagMark(s, e, 1);
    }
    if (e.slagStacks > 0) {
      toDetonate.set(e.id, { enemyId: e.id, x: e.x, y: e.y, stacks: e.slagStacks, distSq: d * d });
    }
    if (inRing) {
      damageRecoilEnemy(s, e, 18 * stats.bowlingDamageMult, 'vent');
    }
  }

  // 2. QUEUE STAGGERED DOMINO DETONATION OF EVERY SLAG-MARKED TARGET (closest -> farthest!)
  const marked = [...toDetonate.values()].sort((a, b) => a.distSq - b.distSq);

  marked.forEach((m, idx) => {
    if (!s.pendingDetonations.some((p) => p.enemyId === m.enemyId)) {
      s.pendingDetonations.push({
        enemyId: m.enemyId,
        fallbackX: m.x,
        fallbackY: m.y,
        stacks: m.stacks,
        delay: 0.035 + idx * 0.055,
        chainStep: idx + 1,
        generation: 0,
      });
    }
  });

  if (marked.length === 0) {
    addCallout(s, 0, -56, '热浪冲击！', '#ffaa44');
  } else {
    addCallout(s, 0, -56, `💥 引爆 ${marked.length} 处熔核！`, '#fff078', true);
  }

  // 3. Optional Vortex Siphon shrapnel bolts
  if (stats.ventShrapnel > 0) {
    for (let i = 0; i < stats.ventShrapnel; i++) {
      const ang = (i / stats.ventShrapnel) * Math.PI * 2 + s.turretAngle;
      s.projectiles.push({
        id: s.nextEntityId++,
        x: Math.cos(ang) * (BASTION_RADIUS + 4),
        y: Math.sin(ang) * (BASTION_RADIUS + 4),
        vx: Math.cos(ang) * 580,
        vy: Math.sin(ang) * 580,
        damage: 24,
        knockback: stats.knockbackForce * 0.9,
        pierceLeft: 2,
        isRedZone: true,
        isShrapnel: true,
        hitIds: [],
        ttl: 0.85,
      });
    }
  }
}

function fireMainCannon(s: RecoilBastionState): void {
  const stats = getRecoilStats(s.meta);
  const inRed = s.heat >= RED_ZONE_THRESHOLD;
  const ang = s.turretAngle;
  const dirX = Math.cos(ang);
  const dirY = Math.sin(ang);

  // TIER 3 MORPHOLOGICAL PAYOFF: Full-screen piercing Magma Rail-Laser while in Red Zone!
  if (inRed && stats.hasMagmaLaser && !s.ablateKineticAndVent) {
    const endX = dirX * 540;
    const endY = dirY * 540;
    s.beams.push({ ax: dirX * 34, ay: dirY * 34, bx: endX, by: endY, width: stats.laserWidth, ttl: 0.2, maxTtl: 0.2 });
    s.recoilOffset = 13;
    s.sfxQueue.push({ kind: 'laser' });

    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      if (pointToSegmentDist(e.x, e.y, 0, 0, endX, endY) <= e.radius + stats.laserWidth * 0.7) {
        applySlagMark(s, e, 2);
        const kbSpd = (stats.knockbackForce * 1.85) / e.mass;
        e.vx += dirX * kbSpd;
        e.vy += dirY * kbSpd;
        e.knockbackTimer = Math.max(e.knockbackTimer, 0.58);
        damageRecoilEnemy(s, e, stats.laserDamage, 'bullet', 0, 0);
      }
    }
    for (const ore of s.ores) {
      if (ore.respawnTimer <= 0 && pointToSegmentDist(ore.x, ore.y, 0, 0, endX, endY) <= ore.radius + stats.laserWidth * 0.6) {
        damageOre(s, ore, 18);
      }
    }
  } else {
    const kb = s.ablateKineticAndVent ? 0 : stats.knockbackForce * (inRed ? 1.85 : 1.0);
    const dmg = inRed ? 19 : 10;
    s.projectiles.push({
      id: s.nextEntityId++,
      x: dirX * (BASTION_RADIUS + 8),
      y: dirY * (BASTION_RADIUS + 8),
      vx: dirX * (inRed ? 760 : 650),
      vy: dirY * (inRed ? 760 : 650),
      damage: dmg,
      knockback: kb,
      pierceLeft: stats.pierceCount,
      isRedZone: inRed,
      isShrapnel: false,
      hitIds: [],
      ttl: 0.9,
    });
    s.recoilOffset = inRed ? 11 : 6;
    s.sfxQueue.push({ kind: inRed ? 'shot_red' : 'shot' });
  }

  const heatGain = s.overclockHeld ? 5.2 : 1.7;
  s.heat = Math.min(100, s.heat + heatGain);
  if (s.heat >= 100) {
    s.heat = 100;
    s.overheatTimer = stats.overheatLockout;
    s.telemetry.overheatLockouts += 1;
    // REAL STAKES: Overheating snuffs out all painted Slag Marks!
    for (const e of s.enemies) {
      e.slagStacks = 0;
      e.slagTimer = 0;
    }
    s.fx.push({ x: 0, y: 0, radius: 24, maxRadius: 96, kind: 'overheat', ttl: 0.45, maxTtl: 0.45 });
    s.sfxQueue.push({ kind: 'overheat' });
    addCallout(s, 0, -56, '过热熔毁！烙印熄灭', '#ff5666', true);
    recordRecoilEvent(s, 'state_impact', 'overheat_lockout');
  }
}

function finishRecoilRun(s: RecoilBastionState, won: boolean): void {
  s.phase = 'upgrade';
  s.runWon = won;
  for (const c of s.chunks) {
    const gain = won ? c.value : Math.max(1, Math.round(c.value * 0.5));
    s.runAlloy += gain;
    s.meta.alloy += gain;
    s.meta.lifetimeAlloy += gain;
    s.telemetry.alloyCollected += gain;
  }
  s.chunks = [];
  s.pendingDetonations = [];
  s.meta.bestWave = Math.max(s.meta.bestWave, s.waveIndex);
  s.meta.bestSurvivalSec = Math.max(s.meta.bestSurvivalSec, Number(s.time.toFixed(1)));
  s.meta.bestChainBurst = Math.max(s.meta.bestChainBurst, s.telemetry.maxSingleVentChain);
}

function stepRecoilSimulation(s: RecoilBastionState, dt: number): void {
  s.sfxQueue = [];
  if (s.phase !== 'playing') return;

  // Brief visceral hitstop freezes motion while letting FX shimmer
  if (s.hitstopTimer > 0) {
    s.hitstopTimer = Math.max(0, s.hitstopTimer - dt);
    return;
  }

  s.time += dt;
  s.stepIndex += 1;
  s.telemetry.ticksTotal += 1;
  if (s.coreFlash > 0) s.coreFlash = Math.max(0, s.coreFlash - dt);
  if (s.recoilOffset > 0) s.recoilOffset = Math.max(0, s.recoilOffset - dt * 44);
  if (s.siphonTimer > 0) s.siphonTimer = Math.max(0, s.siphonTimer - dt);

  const stats = getRecoilStats(s.meta);
  s.turretAngle = Math.atan2(s.aimY, s.aimX);

  // Decay FX, beams & callouts
  s.fx = s.fx.filter((f) => {
    f.ttl -= dt;
    f.radius = f.maxRadius * (1 - f.ttl / f.maxTtl);
    return f.ttl > 0;
  });
  s.beams = s.beams.filter((b) => {
    b.ttl -= dt;
    return b.ttl > 0;
  });
  s.callouts = s.callouts.filter((c) => {
    c.ttl -= dt;
    c.y -= dt * 26;
    return c.ttl > 0;
  });

  // Process staggered domino Slag Detonations!
  if (s.pendingDetonations.length > 0) {
    const ready: PendingDetonation[] = [];
    const waiting: PendingDetonation[] = [];
    for (const det of s.pendingDetonations) {
      det.delay -= dt;
      if (det.delay <= 0) ready.push(det);
      else waiting.push(det);
    }
    s.pendingDetonations = waiting;
    for (const det of ready) {
      resolveDetonation(s, det);
    }
  }

  for (const ore of s.ores) {
    if (ore.hitFlash > 0) ore.hitFlash = Math.max(0, ore.hitFlash - dt);
    if (ore.respawnTimer > 0) {
      ore.respawnTimer -= dt;
      if (ore.respawnTimer <= 0) ore.hp = ore.maxHp;
    }
    ore.angle += ore.orbitSpeed * dt;
    ore.x = Math.cos(ore.angle) * ore.orbitRadius;
    ore.y = Math.sin(ore.angle) * ore.orbitRadius * 0.78;
  }

  s.subWaveTimer -= dt;
  if (s.subWaveTimer <= 0 && s.time < s.runDuration - 4) {
    s.waveIndex += 1;
    s.subWaveTimer = 8.2;
    s.spawnBudget += 17 + s.waveIndex * 6;
    const rammers = s.waveIndex === 2 ? 1 : s.waveIndex === 3 ? 2 : 4;
    for (let i = 0; i < rammers; i++) spawnRecoilEnemy(s, 'rammer');
  }

  s.spawnCooldown -= dt;
  if (s.spawnBudget > 0 && s.spawnCooldown <= 0) {
    s.spawnBudget -= 1;
    let r: number;
    [r, s.rng] = nextRand(s.rng);
    const kind: RecoilEnemyKind = s.waveIndex >= 2 && r < 0.4 ? 'bruiser' : 'grunt';
    spawnRecoilEnemy(s, kind);
    s.spawnCooldown = Math.max(0.13, 0.44 - (s.waveIndex - 1) * 0.095);
  }

  if (s.overheatTimer > 0) {
    s.overheatTimer -= dt;
    s.telemetry.ticksOverheated += 1;
    s.heat = Math.max(0, (s.overheatTimer / stats.overheatLockout) * 100);
  } else {
    if (s.heat >= RED_ZONE_THRESHOLD) s.telemetry.ticksInRedZone += 1;
    if (!s.overclockHeld) {
      s.heat = Math.max(0, s.heat - 10.5 * dt);
    }
    s.fireCooldown -= dt;
    if (s.fireCooldown <= 0) {
      s.fireCooldown = s.overclockHeld ? stats.overclockInterval : 0.48;
      fireMainCannon(s);
    }
  }

  const nextProjectiles: RecoilProjectile[] = [];
  for (const p of s.projectiles) {
    p.ttl -= dt;
    if (p.ttl <= 0) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (Math.abs(p.x) > ARENA_HALF_W + 20 || Math.abs(p.y) > ARENA_HALF_H + 20) continue;

    for (const ore of s.ores) {
      if (ore.respawnTimer <= 0 && dist(p.x, p.y, ore.x, ore.y) <= ore.radius + 7) {
        damageOre(s, ore, p.isShrapnel ? 28 : p.isRedZone ? 18 : 12);
        if (!p.isShrapnel) p.pierceLeft -= 1;
        break;
      }
    }
    if (p.pierceLeft <= 0) continue;

    const speed = Math.max(1, Math.hypot(p.vx, p.vy));
    const dirX = p.vx / speed;
    const dirY = p.vy / speed;
    for (const e of s.enemies) {
      if (e.hp <= 0 || p.hitIds.includes(e.id)) continue;
      if (dist(p.x, p.y, e.x, e.y) <= e.radius + 7) {
        p.hitIds.push(e.id);
        // Overclocked / Red-Zone shots paint glowing Molten Slag onto enemies!
        if (p.isRedZone || s.overclockHeld) {
          applySlagMark(s, e, p.isRedZone ? 2 : 1);
        }
        damageRecoilEnemy(s, e, p.damage, 'bullet', p.x - dirX * 20, p.y - dirY * 20);
        if (p.knockback > 0) {
          const kbSpd = p.knockback / e.mass;
          e.vx += dirX * kbSpd;
          e.vy += dirY * kbSpd;
          e.knockbackTimer = Math.max(e.knockbackTimer, 0.54);
        }
        p.pierceLeft -= 1;
        if (p.pierceLeft <= 0) break;
      }
    }
    if (p.pierceLeft > 0) nextProjectiles.push(p);
  }
  s.projectiles = nextProjectiles;

  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.shieldBrokenTimer > 0) e.shieldBrokenTimer = Math.max(0, e.shieldBrokenTimer - dt);
    if (e.knockbackTimer > 0) e.knockbackTimer = Math.max(0, e.knockbackTimer - dt);
    if (e.slagTimer > 0) {
      e.slagTimer -= dt;
      if (e.slagTimer <= 0) e.slagStacks = 0;
    }

    if (e.kind === 'rammer' && e.knockbackTimer <= 0.05) {
      if (e.dashTimer > 0) {
        e.dashTimer -= dt;
        e.x += e.dashVx * dt;
        e.y += e.dashVy * dt;
      } else if (e.telegraphTimer > 0) {
        e.telegraphTimer -= dt;
        if (e.telegraphTimer <= 0) {
          e.telegraphCompleted = true;
          s.telemetry.rammerTelegraphsCompleted += 1;
          const d = Math.max(1, Math.hypot(e.x, e.y));
          e.dashVx = (-e.x / d) * 320;
          e.dashVy = (-e.y / d) * 320;
          e.dashTimer = 0.55;
        }
        continue;
      } else if (!e.telegraphCompleted && e.shieldBrokenTimer <= 0 && Math.hypot(e.x, e.y) <= 215) {
        e.telegraphTimer = RAMMER_TELEGRAPH_S;
        s.telemetry.rammerTelegraphsStarted += 1;
        const tMs = Math.round(RAMMER_TELEGRAPH_S * 1000);
        s.telemetry.minTelegraphMs = s.telemetry.minTelegraphMs === null ? tMs : Math.min(s.telemetry.minTelegraphMs, tMs);
        recordRecoilEvent(s, 'power_shift', 'rammer_telegraph');
        continue;
      }
    }

    const d = Math.max(1, Math.hypot(e.x, e.y));
    const walkScale = e.knockbackTimer > 0.12 ? 0.12 : 1.0;
    e.x += (-e.x / d) * e.speed * walkScale * dt + e.vx * dt;
    e.y += (-e.y / d) * e.speed * walkScale * dt + e.vy * dt;
    e.vx *= Math.pow(0.08, dt);
    e.vy *= Math.pow(0.08, dt);

    const maxX = ARENA_HALF_W - e.radius;
    const maxY = ARENA_HALF_H - e.radius;
    if (Math.abs(e.x) > maxX) {
      e.x = clamp(e.x, -maxX, maxX);
      e.vx *= -0.5;
    }
    if (Math.abs(e.y) > maxY) {
      e.y = clamp(e.y, -maxY, maxY);
      e.vy *= -0.5;
    }

    const spd = Math.hypot(e.vx, e.vy);
    if (!s.ablateKineticAndVent && e.knockbackTimer > 0.06 && spd > 125) {
      for (const ore of s.ores) {
        if (ore.respawnTimer <= 0 && dist(e.x, e.y, ore.x, ore.y) <= e.radius + ore.radius) {
          damageRecoilEnemy(s, e, 36 * stats.bowlingDamageMult, 'bowling');
          damageOre(s, ore, 26 * stats.bowlingDamageMult);
          e.vx *= -0.45;
          e.vy *= -0.45;
          s.telemetry.bowlingCrashes += 1;
          if (s.telemetry.firstBowlingAtMs === null) s.telemetry.firstBowlingAtMs = Math.round(s.time * 1000);
          s.fx.push({ x: (e.x + ore.x) * 0.5, y: (e.y + ore.y) * 0.5, radius: 6, maxRadius: 42, kind: 'crash', ttl: 0.24, maxTtl: 0.24 });
          s.sfxQueue.push({ kind: 'crash' });
          break;
        }
      }
    }

    if (e.hp > 0 && Math.hypot(e.x, e.y) <= BASTION_RADIUS + e.radius) {
      const dmg = e.kind === 'rammer' ? 32 : e.kind === 'bruiser' ? 20 : 14;
      s.coreHp = Math.max(0, s.coreHp - dmg);
      s.coreFlash = 0.25;
      e.hp = 0;
      s.fx.push({ x: 0, y: 0, radius: 20, maxRadius: 72, kind: 'core_hit', ttl: 0.28, maxTtl: 0.28 });
      s.sfxQueue.push({ kind: 'hit' });
      recordRecoilEvent(s, 'state_impact', 'core_damaged');
    }
  }

  // Enemy-to-Enemy Kinetic Bowling Collisions (+ Slag Contagion!)
  if (!s.ablateKineticAndVent) {
    const n = s.enemies.length;
    for (let i = 0; i < n; i++) {
      const a = s.enemies[i]!;
      if (a.hp <= 0) continue;
      const spdA = Math.hypot(a.vx, a.vy);
      if (a.knockbackTimer <= 0.06 || spdA < 135) continue;

      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const b = s.enemies[j]!;
        if (b.hp <= 0) continue;
        const d = dist(a.x, a.y, b.x, b.y);
        if (d <= a.radius + b.radius + 4) {
          const nx = d > 1e-4 ? (b.x - a.x) / d : 1;
          const ny = d > 1e-4 ? (b.y - a.y) / d : 0;
          const transfer = (spdA * 0.8 * a.mass) / b.mass;
          b.vx += nx * transfer;
          b.vy += ny * transfer;
          b.knockbackTimer = Math.max(b.knockbackTimer, 0.48);
          a.vx *= 0.42;
          a.vy *= 0.42;

          // Bowling spreads glowing Slag onto collided enemies!
          if (a.slagStacks > 0 || stats.bowlingSpreadsSlag) {
            applySlagMark(s, b, 1);
            applySlagMark(s, a, 1);
          }

          const crashDmg = (22 + spdA * 0.08) * stats.bowlingDamageMult;
          damageRecoilEnemy(s, a, crashDmg * 0.6, 'bowling');
          damageRecoilEnemy(s, b, crashDmg, 'bowling');

          s.telemetry.bowlingCrashes += 1;
          if (s.telemetry.firstBowlingAtMs === null) s.telemetry.firstBowlingAtMs = Math.round(s.time * 1000);
          const mx = (a.x + b.x) * 0.5;
          const my = (a.y + b.y) * 0.5;
          s.fx.push({ x: mx, y: my, radius: 6, maxRadius: 46, kind: 'crash', ttl: 0.24, maxTtl: 0.24 });
          s.sfxQueue.push({ kind: 'crash' });
          recordRecoilEvent(s, 'power_shift', 'bowling_crash');
          break;
        }
      }
    }
  }

  s.enemies = s.enemies.filter((e) => e.hp > 0);

  // Magnetic alloy hurricane (strong global vacuum during siphonTimer!)
  const keptChunks: AlloyChunk[] = [];
  for (const c of s.chunks) {
    c.age += dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vx *= Math.pow(0.16, dt);
    c.vy *= Math.pow(0.16, dt);

    const dCore = Math.hypot(c.x, c.y);
    const dCursor = dist(c.x, c.y, s.aimX, s.aimY);
    if (s.siphonTimer > 0 || dCursor <= stats.magnetRadius || dCore <= stats.magnetRadius * 0.85 || c.age > 2.6) {
      const d = Math.max(1, dCore);
      const pull = s.siphonTimer > 0 ? 920 : 520;
      c.vx += (-c.x / d) * pull * dt * 6;
      c.vy += (-c.y / d) * pull * dt * 6;
    }

    if (dCore <= BASTION_RADIUS + 14) {
      s.runAlloy += c.value;
      s.meta.alloy += c.value;
      s.meta.lifetimeAlloy += c.value;
      s.telemetry.alloyCollected += c.value;
      s.sfxQueue.push({ kind: 'alloy' });
      recordRecoilEvent(s, 'state_impact', 'alloy_collect');
    } else {
      keptChunks.push(c);
    }
  }
  s.chunks = keptChunks;

  if (s.coreHp <= 0) {
    finishRecoilRun(s, false);
  } else if (s.time >= s.runDuration && s.enemies.length === 0 && s.pendingDetonations.length === 0) {
    finishRecoilRun(s, true);
  } else if (s.time >= s.runDuration + 10) {
    // Only win if the final wave is actually cleared (no free wins while swarmed!)
    finishRecoilRun(s, s.enemies.length === 0);
  }
}

export function applyRecoilBastionAction(state: RecoilBastionState, action: RecoilBastionAction): RecoilBastionState {
  const s: RecoilBastionState = {
    ...state,
    enemies: state.enemies.map((e) => ({ ...e })),
    ores: state.ores.map((o) => ({ ...o })),
    projectiles: state.projectiles.map((p) => ({ ...p, hitIds: [...p.hitIds] })),
    chunks: state.chunks.map((c) => ({ ...c })),
    pendingDetonations: state.pendingDetonations.map((d) => ({ ...d })),
    beams: state.beams.map((b) => ({ ...b })),
    fx: state.fx.map((f) => ({ ...f })),
    callouts: state.callouts.map((c) => ({ ...c })),
    meta: { ...state.meta, upgrades: { ...state.meta.upgrades } },
    telemetry: { ...state.telemetry, events: state.telemetry.events },
    sfxQueue: [],
  };

  switch (action.kind) {
    case 'tick':
      stepRecoilSimulation(s, action.dt ?? FIXED_DT);
      return s;

    case 'aim':
      s.aimX = clamp(action.x, -ARENA_HALF_W, ARENA_HALF_W);
      s.aimY = clamp(action.y, -ARENA_HALF_H, ARENA_HALF_H);
      return s;

    case 'set_overclock':
      if (action.held && !s.overclockHeld) recordRecoilEvent(s, 'input_ack', 'overclock_start');
      s.overclockHeld = action.held;
      return s;

    case 'vent':
      triggerVent(s);
      return s;

    case 'buy_upgrade': {
      const spec = RECOIL_UPGRADES.find((u) => u.id === action.upgradeId);
      if (!spec || !isRecoilUpgradeUnlocked(s.meta, action.upgradeId)) return s;
      const curLv = s.meta.upgrades[action.upgradeId];
      if (curLv >= spec.maxLevel) return s;
      const cost = spec.costs[curLv]!;
      if (s.meta.alloy < cost) return s;
      s.meta.alloy -= cost;
      s.meta.upgrades[action.upgradeId] = curLv + 1;
      s.sfxQueue.push({ kind: 'alloy' });
      recordRecoilEvent(s, 'power_shift', `upgrade_${action.upgradeId}`);
      return s;
    }

    case 'start_next_run': {
      const nextMeta: RecoilMetaState = {
        ...s.meta,
        runNumber: s.meta.runNumber + 1,
      };
      return createRecoilBastionState(action.seed ?? (s.seed + 41), {
        meta: nextMeta,
        ablateKineticAndVent: s.ablateKineticAndVent,
      });
    }
  }
}
