/**
 * Toy Slice A: 《电弧熔炉》(Arc Relay) — Pure Deterministic Core (Rebalanced Incremental Curve)
 *
 * Chassis × Twist:
 *   recursive-combinator × push-your-luck-extraction
 *   - Progressive 3-Tier Tech Tree (8 nodes): Run 1 starts with weak core & only Prism unlocked (cap 2),
 *     collapsing under Wave 2 pressure with ~18-32 crystals (enough for 1-2 starter nodes), unlocking
 *     Capacitor, Vortex, Closed-Loop Hops, Tri-Prism, and Cascade Arcs across Runs 1 -> 5!
 */
import { ARENA_HALF_H, ARENA_HALF_W, clamp, dist, distSq, FIXED_DT, nextRand, pointToSegmentDist } from './math';

export type RelayKind = 'prism' | 'capacitor' | 'vortex';
export type ArcUpgradeId =
  | 'node_cap'
  | 'pulse_cadence'
  | 'unlock_capacitor'
  | 'unlock_vortex'
  | 'chain_hops'
  | 'tri_prism'
  | 'nova_cascade'
  | 'magnet_harvest';

export interface ArcUpgradeSpec {
  readonly id: ArcUpgradeId;
  readonly tier: 1 | 2 | 3;
  readonly requires?: ArcUpgradeId;
  readonly name: string;
  readonly shortDesc: string;
  readonly maxLevel: number;
  readonly costs: readonly number[];
}

export const ARC_UPGRADES: readonly ArcUpgradeSpec[] = [
  // Tier 1 (Root nodes available from Run 1)
  {
    id: 'node_cap',
    tier: 1,
    name: '导能槽扩容',
    shortDesc: '节点上限 +1（2→6）且核心护甲 +20，搭建更长拓扑光网',
    maxLevel: 4,
    costs: [14, 42, 115, 280],
  },
  {
    id: 'pulse_cadence',
    tier: 1,
    name: '核心超频',
    shortDesc: '核心射速加快且脉冲威力 +18%，3 级解锁双路同步发射',
    maxLevel: 4,
    costs: [18, 48, 128, 310],
  },
  // Tier 2 (Unlocked step-by-step from Tier 1)
  {
    id: 'unlock_capacitor',
    tier: 2,
    requires: 'node_cap',
    name: '聚能电容协议',
    shortDesc: '1 级解锁【聚能电容】节点（×2.0 增幅+爆震破盾），后续扩大爆震',
    maxLevel: 3,
    costs: [24, 76, 195],
  },
  {
    id: 'unlock_vortex',
    tier: 2,
    requires: 'node_cap',
    name: '涡旋引力协议',
    shortDesc: '1 级解锁【涡旋引力】节点（聚怪+打断巨像冲锋），后续扩大引力场',
    maxLevel: 3,
    costs: [28, 88, 220],
  },
  {
    id: 'chain_hops',
    tier: 2,
    requires: 'pulse_cadence',
    name: '多跳闭环折射',
    shortDesc: '光束折射跳数 +2（2→10），支持三角形闭环连射',
    maxLevel: 4,
    costs: [26, 82, 205, 450],
  },
  // Tier 3 (Exponential morphological payoffs)
  {
    id: 'tri_prism',
    tier: 3,
    requires: 'chain_hops',
    name: '三棱分光矩阵',
    shortDesc: '棱镜每次分裂额外 +1 束光路（2→5 束星爆激光网）',
    maxLevel: 3,
    costs: [78, 195, 460],
  },
  {
    id: 'nova_cascade',
    tier: 3,
    requires: 'unlock_capacitor',
    name: '电容连锁电弧',
    shortDesc: '电容 2 次即爆震并向外自动引爆 3/6/10 道连锁闪电',
    maxLevel: 3,
    costs: [85, 215, 490],
  },
  {
    id: 'magnet_harvest',
    tier: 3,
    requires: 'unlock_vortex',
    name: '光网磁吸提纯',
    shortDesc: '光束沿途自动吸晶 + 磁吸圈大增 + 晶体价值 +40%/级',
    maxLevel: 3,
    costs: [68, 170, 380],
  },
];

export interface RelayNode {
  id: number;
  kind: RelayKind;
  x: number;
  y: number;
  charge: number;
  disruptedTimer: number;
  pulseFlash: number;
}

export type ArcEnemyKind = 'swarmer' | 'runner' | 'crusher';

export interface ArcEnemy {
  id: number;
  kind: ArcEnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  speed: number;
  reward: number;
  slowTimer: number;
  hitFlash: number;
  telegraphTargetNodeId: number | null;
  telegraphTimer: number;
  dashTimer: number;
  dashVx: number;
  dashVy: number;
  telegraphCompleted: boolean;
}

export interface ArcCrystal {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  age: number;
}

export interface ArcBeamEffect {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  color: 'core' | 'prism' | 'capacitor' | 'vortex' | 'cascade';
  width: number;
  ttl: number;
  maxTtl: number;
}

export interface ArcRingEffect {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  kind: 'nova' | 'vortex' | 'overdrive' | 'shield_break' | 'core_hit';
  ttl: number;
  maxTtl: number;
}

export interface PendingHop {
  fromX: number;
  fromY: number;
  fromNodeId: number | null;
  targetNodeId: number | null;
  targetX: number;
  targetY: number;
  power: number;
  hopsLeft: number;
  delay: number;
  color: 'core' | 'prism' | 'capacitor' | 'vortex';
  visited: number[];
}

export interface ArcMetaState {
  crystals: number;
  lifetimeCrystals: number;
  runNumber: number;
  bestWave: number;
  bestSurvivalSec: number;
  upgrades: Record<ArcUpgradeId, number>;
  savedLayout: Array<{ kind: RelayKind; x: number; y: number }>;
}

export interface ArcTelemetry {
  totalKills: number;
  relayKills: number;
  bareCoreKills: number;
  novaCount: number;
  novaKills: number;
  vortexPullCount: number;
  overdriveCalls: number;
  crusherSpawned: number;
  crusherTelegraphsStarted: number;
  crusherTelegraphsCompleted: number;
  crusherShieldsBroken: number;
  firstNovaAtMs: number | null;
  firstTelegraphAtMs: number | null;
  crystalsCollected: number;
  minTelegraphMs: number | null;
  events: Array<{
    tier: 'input_ack' | 'micro_success' | 'state_impact' | 'power_shift' | 'climax';
    atMs: number;
    stepIndex: number;
    tag: string;
  }>;
}

export interface ArcRelayState {
  phase: 'playing' | 'upgrade';
  seed: number;
  rng: number;
  time: number;
  stepIndex: number;
  runDuration: number;
  coreHp: number;
  coreMaxHp: number;
  coreFlash: number;
  waveIndex: number;
  subWaveTimer: number;
  spawnBudget: number;
  spawnCooldown: number;
  greedMult: number;
  fireCooldown: number;
  nextEntityId: number;
  cursorX: number;
  cursorY: number;
  selectedKind: RelayKind;
  runCrystals: number;
  runWon: boolean | null;
  ablateRelays: boolean;
  nodes: RelayNode[];
  enemies: ArcEnemy[];
  crystals: ArcCrystal[];
  beams: ArcBeamEffect[];
  rings: ArcRingEffect[];
  pendingHops: PendingHop[];
  meta: ArcMetaState;
  telemetry: ArcTelemetry;
  sfxQueue: Array<'pulse' | 'prism' | 'nova' | 'vortex' | 'crystal' | 'overdrive' | 'shield_break' | 'hit' | 'place'>;
}

export type ArcRelayAction =
  | { kind: 'tick'; dt?: number }
  | { kind: 'move_cursor'; x: number; y: number }
  | { kind: 'select_kind'; relayKind: RelayKind }
  | { kind: 'place_node'; relayKind: RelayKind; x: number; y: number }
  | { kind: 'move_node'; nodeId: number; x: number; y: number }
  | { kind: 'remove_node'; nodeId: number }
  | { kind: 'overdrive_wave' }
  | { kind: 'buy_upgrade'; upgradeId: ArcUpgradeId }
  | { kind: 'start_next_run'; seed?: number };

export const CORE_RADIUS = 28;
export const LINK_RANGE = 265;
export const MIN_CORE_DIST = 66;
export const MIN_NODE_DIST = 50;
export const MAX_BUILD_RADIUS = 275;
export const CRUSHER_TELEGRAPH_S = 0.9;

export function isArcUpgradeUnlocked(meta: ArcMetaState, id: ArcUpgradeId): boolean {
  const spec = ARC_UPGRADES.find((u) => u.id === id);
  if (!spec) return false;
  if (!spec.requires) return true;
  return meta.upgrades[spec.requires] >= 1;
}

export function isRelayKindUnlocked(meta: ArcMetaState, kind: RelayKind): boolean {
  if (kind === 'prism') return true;
  if (kind === 'capacitor') return meta.upgrades.unlock_capacitor >= 1;
  return meta.upgrades.unlock_vortex >= 1;
}

export function getArcStats(meta: ArcMetaState) {
  const u = meta.upgrades;
  return {
    nodeCap: 2 + u.node_cap,
    maxHops: 2 + u.chain_hops * 2,
    prismSplits: 2 + u.tri_prism,
    fireInterval: Math.max(0.28, 0.92 - u.pulse_cadence * 0.16),
    pulsePowerMult: 1 + u.pulse_cadence * 0.18,
    dualEmitter: u.pulse_cadence >= 3,
    capacitorUnlocked: u.unlock_capacitor >= 1,
    vortexUnlocked: u.unlock_vortex >= 1,
    novaRadius: 118 + Math.max(0, u.unlock_capacitor - 1) * 28,
    novaDamageMult: 1 + Math.max(0, u.unlock_capacitor - 1) * 0.45,
    vortexRadius: 150 + Math.max(0, u.unlock_vortex - 1) * 32,
    novaThreshold: u.nova_cascade >= 1 ? 2 : 3,
    novaCascadeTargets: u.nova_cascade === 0 ? 0 : u.nova_cascade === 1 ? 3 : u.nova_cascade === 2 ? 6 : 10,
    magnetRadius: 86 + u.magnet_harvest * 75,
    beamHarvest: u.magnet_harvest >= 1,
    crystalValueMult: 1 + u.magnet_harvest * 0.4,
    coreMaxHp: 65 + u.node_cap * 20 + u.pulse_cadence * 12,
  };
}

export function createInitialArcMeta(): ArcMetaState {
  return {
    crystals: 0,
    lifetimeCrystals: 0,
    runNumber: 1,
    bestWave: 1,
    bestSurvivalSec: 0,
    upgrades: {
      node_cap: 0,
      pulse_cadence: 0,
      unlock_capacitor: 0,
      unlock_vortex: 0,
      chain_hops: 0,
      tri_prism: 0,
      nova_cascade: 0,
      magnet_harvest: 0,
    },
    // Run 1 starts with 1 starter Prism placed & 1 open slot (cap 2) so the player feels immediate
    // beam splitting AND real survival pressure from Wave 2 until they unlock more slots & protocols!
    savedLayout: [{ kind: 'prism', x: 108, y: -24 }],
  };
}

function emptyTelemetry(): ArcTelemetry {
  return {
    totalKills: 0,
    relayKills: 0,
    bareCoreKills: 0,
    novaCount: 0,
    novaKills: 0,
    vortexPullCount: 0,
    overdriveCalls: 0,
    crusherSpawned: 0,
    crusherTelegraphsStarted: 0,
    crusherTelegraphsCompleted: 0,
    crusherShieldsBroken: 0,
    firstNovaAtMs: null,
    firstTelegraphAtMs: null,
    crystalsCollected: 0,
    minTelegraphMs: null,
    events: [],
  };
}

export function createArcRelayState(
  seed = 101,
  options?: { meta?: ArcMetaState; ablateRelays?: boolean; emptyStart?: boolean },
): ArcRelayState {
  const meta: ArcMetaState = options?.meta
    ? {
        ...options.meta,
        upgrades: { ...options.meta.upgrades },
        savedLayout: options.meta.savedLayout.map((n) => ({ ...n })),
      }
    : createInitialArcMeta();

  const stats = getArcStats(meta);
  const nodes: RelayNode[] = [];
  let nextId = 1;
  if (!options?.emptyStart) {
    for (const item of meta.savedLayout) {
      if (nodes.length >= stats.nodeCap) break;
      if (!isRelayKindUnlocked(meta, item.kind)) continue;
      nodes.push({
        id: nextId++,
        kind: item.kind,
        x: item.x,
        y: item.y,
        charge: 0,
        disruptedTimer: 0,
        pulseFlash: 0,
      });
    }
  }

  return {
    phase: 'playing',
    seed,
    rng: seed >>> 0,
    time: 0,
    stepIndex: 0,
    runDuration: 36,
    coreHp: stats.coreMaxHp,
    coreMaxHp: stats.coreMaxHp,
    coreFlash: 0,
    waveIndex: 1,
    subWaveTimer: 8.5,
    spawnBudget: 12,
    spawnCooldown: 0.35,
    greedMult: 1.0,
    fireCooldown: 0.28,
    nextEntityId: nextId,
    cursorX: 0,
    cursorY: 0,
    selectedKind: stats.capacitorUnlocked ? 'capacitor' : 'prism',
    runCrystals: 0,
    runWon: null,
    ablateRelays: Boolean(options?.ablateRelays),
    nodes,
    enemies: [],
    crystals: [],
    beams: [],
    rings: [],
    pendingHops: [],
    meta,
    telemetry: emptyTelemetry(),
    sfxQueue: [],
  };
}

function recordEvent(
  s: ArcRelayState,
  tier: ArcTelemetry['events'][number]['tier'],
  tag: string,
): void {
  if (s.telemetry.events.length < 3000) {
    s.telemetry.events.push({ tier, atMs: Math.round(s.time * 1000), stepIndex: s.stepIndex, tag });
  }
}

function canPlaceAt(s: ArcRelayState, x: number, y: number, ignoreNodeId?: number): boolean {
  const r = Math.hypot(x, y);
  if (r < MIN_CORE_DIST || r > MAX_BUILD_RADIUS) return false;
  if (Math.abs(x) > ARENA_HALF_W - 40 || Math.abs(y) > ARENA_HALF_H - 40) return false;
  for (const n of s.nodes) {
    if (n.id === ignoreNodeId) continue;
    if (dist(x, y, n.x, n.y) < MIN_NODE_DIST) return false;
  }
  return true;
}

function spawnEnemy(s: ArcRelayState, kind: ArcEnemyKind): void {
  let r1: number;
  let r2: number;
  [r1, s.rng] = nextRand(s.rng);
  [r2, s.rng] = nextRand(s.rng);

  const angle = r1 * Math.PI * 2;
  const x = Math.cos(angle) * (ARENA_HALF_W - 18);
  const y = Math.sin(angle) * (ARENA_HALF_H - 18);
  // Fixed escalating chapter difficulty (NOT scaled with runNumber!) so buying upgrades visibly breaks the wall!
  const waveScale = Math.pow(1.38, s.waveIndex - 1);

  if (kind === 'crusher') {
    const hp = Math.round(78 * waveScale);
    const shield = Math.round(64 * waveScale);
    s.enemies.push({
      id: s.nextEntityId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: 19,
      hp,
      maxHp: hp,
      shield,
      maxShield: shield,
      speed: 52 + (s.waveIndex - 1) * 4,
      reward: Math.max(3, Math.round((3 + s.waveIndex * 1.5) * s.greedMult)),
      slowTimer: 0,
      hitFlash: 0,
      telegraphTargetNodeId: null,
      telegraphTimer: 0,
      dashTimer: 0,
      dashVx: 0,
      dashVy: 0,
      telegraphCompleted: false,
    });
    s.telemetry.crusherSpawned += 1;
    return;
  }

  if (kind === 'runner') {
    const hp = Math.round(24 * waveScale);
    s.enemies.push({
      id: s.nextEntityId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: 10,
      hp,
      maxHp: hp,
      shield: 0,
      maxShield: 0,
      speed: 96 + r2 * 18 + (s.waveIndex - 1) * 7,
      reward: Math.max(1, Math.round((0.8 + s.waveIndex * 0.45) * s.greedMult)),
      slowTimer: 0,
      hitFlash: 0,
      telegraphTargetNodeId: null,
      telegraphTimer: 0,
      dashTimer: 0,
      dashVx: 0,
      dashVy: 0,
      telegraphCompleted: false,
    });
    return;
  }

  const hp = Math.round(36 * waveScale);
  s.enemies.push({
    id: s.nextEntityId++,
    kind: 'swarmer',
    x,
    y,
    vx: 0,
    vy: 0,
    radius: 12,
    hp,
    maxHp: hp,
    shield: 0,
    maxShield: 0,
    speed: 64 + r2 * 12 + (s.waveIndex - 1) * 5,
    reward: Math.max(1, Math.round((1.0 + s.waveIndex * 0.45) * s.greedMult)),
    slowTimer: 0,
    hitFlash: 0,
    telegraphTargetNodeId: null,
    telegraphTimer: 0,
    dashTimer: 0,
    dashVx: 0,
    dashVy: 0,
    telegraphCompleted: false,
  });
}

function damageEnemy(
  s: ArcRelayState,
  enemy: ArcEnemy,
  rawDamage: number,
  source: 'bare' | 'relay' | 'nova',
  supercharged: boolean,
): void {
  if (enemy.hp <= 0) return;
  let dmg = rawDamage;
  if (enemy.shield > 0) {
    const shieldMult = source === 'bare' && !supercharged ? 0.2 : supercharged || source === 'nova' ? 2.4 : 0.75;
    const shieldDmg = dmg * shieldMult;
    if (shieldDmg >= enemy.shield) {
      const overflow = (shieldDmg - enemy.shield) / shieldMult;
      enemy.shield = 0;
      s.telemetry.crusherShieldsBroken += 1;
      s.rings.push({
        x: enemy.x,
        y: enemy.y,
        radius: 14,
        maxRadius: 56,
        kind: 'shield_break',
        ttl: 0.35,
        maxTtl: 0.35,
      });
      s.sfxQueue.push('shield_break');
      recordEvent(s, 'climax', 'shield_break');
      dmg = overflow;
    } else {
      enemy.shield -= shieldDmg;
      enemy.hitFlash = 0.12;
      recordEvent(s, 'micro_success', 'shield_hit');
      return;
    }
  }

  enemy.hp -= dmg;
  enemy.hitFlash = 0.14;
  if (enemy.hp <= 0) {
    s.telemetry.totalKills += 1;
    if (source === 'bare') s.telemetry.bareCoreKills += 1;
    else {
      s.telemetry.relayKills += 1;
      if (source === 'nova') s.telemetry.novaKills += 1;
    }
    recordEvent(s, enemy.kind === 'crusher' ? 'climax' : 'state_impact', `kill_${source}`);
    const stats = getArcStats(s.meta);
    const totalDrop = Math.max(1, Math.round(enemy.reward * stats.crystalValueMult));
    const shards = enemy.kind === 'crusher' ? 3 : 1;
    const basePer = Math.floor(totalDrop / shards);
    const rem = totalDrop - basePer * shards;
    for (let i = 0; i < shards; i++) {
      let rA: number;
      let rS: number;
      [rA, s.rng] = nextRand(s.rng);
      [rS, s.rng] = nextRand(s.rng);
      const ang = rA * Math.PI * 2;
      const spd = 42 + rS * 68;
      const val = basePer + (i < rem ? 1 : 0);
      if (val <= 0) continue;
      s.crystals.push({
        id: s.nextEntityId++,
        x: enemy.x,
        y: enemy.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        value: val,
        age: 0,
      });
    }
  } else {
    recordEvent(s, 'micro_success', `hit_${source}`);
  }
}

function resolveBeamSegment(
  s: ArcRelayState,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  damage: number,
  color: ArcBeamEffect['color'],
  width: number,
  source: 'bare' | 'relay',
  supercharged: boolean,
): void {
  s.beams.push({ ax, ay, bx, by, color, width, ttl: 0.24, maxTtl: 0.24 });
  const hitMargin = width * 0.7 + 8;
  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    if (pointToSegmentDist(e.x, e.y, ax, ay, bx, by) <= e.radius + hitMargin) {
      damageEnemy(s, e, damage, source, supercharged);
    }
  }
  const stats = getArcStats(s.meta);
  if (stats.beamHarvest) {
    for (const c of s.crystals) {
      if (pointToSegmentDist(c.x, c.y, ax, ay, bx, by) <= 44) {
        c.vx += (0 - c.x) * 3.5;
        c.vy += (0 - c.y) * 3.5;
      }
    }
  }
}

function findNearestEnemies(s: ArcRelayState, x: number, y: number, count: number): ArcEnemy[] {
  return s.enemies
    .filter((e) => e.hp > 0)
    .sort((a, b) => distSq(x, y, a.x, a.y) - distSq(x, y, b.x, b.y))
    .slice(0, count);
}

function processArrivalAtNode(s: ArcRelayState, hop: PendingHop, node: RelayNode): void {
  const stats = getArcStats(s.meta);
  node.pulseFlash = 0.24;
  let outPower = hop.power;
  let outColor: PendingHop['color'] = hop.color;

  if (node.kind === 'capacitor') {
    outPower = hop.power * 1.95;
    outColor = 'capacitor';
    node.charge += 1;
    if (node.charge >= stats.novaThreshold) {
      node.charge = 0;
      s.telemetry.novaCount += 1;
      if (s.telemetry.firstNovaAtMs === null) {
        s.telemetry.firstNovaAtMs = Math.round(s.time * 1000);
      }
      const novaRadius = stats.novaRadius;
      const novaDmg = 46 * stats.novaDamageMult * Math.min(3.5, outPower);
      s.rings.push({
        x: node.x,
        y: node.y,
        radius: 12,
        maxRadius: novaRadius,
        kind: 'nova',
        ttl: 0.34,
        maxTtl: 0.34,
      });
      s.sfxQueue.push('nova');
      recordEvent(s, 'power_shift', 'capacitor_nova');

      const hitEnemies: ArcEnemy[] = [];
      for (const e of s.enemies) {
        if (e.hp > 0 && dist(node.x, node.y, e.x, e.y) <= novaRadius + e.radius) {
          damageEnemy(s, e, novaDmg, 'nova', true);
          hitEnemies.push(e);
        }
      }
      if (stats.novaCascadeTargets > 0) {
        const extra = s.enemies
          .filter((e) => e.hp > 0 && !hitEnemies.includes(e) && dist(node.x, node.y, e.x, e.y) <= novaRadius + 165)
          .slice(0, stats.novaCascadeTargets);
        for (const target of extra) {
          s.beams.push({
            ax: node.x,
            ay: node.y,
            bx: target.x,
            by: target.y,
            color: 'cascade',
            width: 3.6,
            ttl: 0.22,
            maxTtl: 0.22,
          });
          damageEnemy(s, target, novaDmg * 0.72, 'nova', true);
        }
      }
    }
  } else if (node.kind === 'vortex') {
    outPower = hop.power * 1.25;
    outColor = 'vortex';
    const pullRadius = stats.vortexRadius;
    let pulledAny = false;
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      const d = dist(node.x, node.y, e.x, e.y);
      if (d > 14 && d <= pullRadius) {
        const pull = (1 - d / pullRadius) * 185 + 65;
        e.vx += ((node.x - e.x) / d) * pull;
        e.vy += ((node.y - e.y) / d) * pull;
        e.slowTimer = Math.max(e.slowTimer, 1.35);
        if (e.kind === 'crusher' && e.telegraphTimer > 0) {
          e.telegraphTimer = 0;
          e.telegraphTargetNodeId = null;
        }
        pulledAny = true;
      }
    }
    if (pulledAny) {
      s.telemetry.vortexPullCount += 1;
      recordEvent(s, 'state_impact', 'vortex_pull');
    }
    s.rings.push({
      x: node.x,
      y: node.y,
      radius: pullRadius,
      maxRadius: 16,
      kind: 'vortex',
      ttl: 0.28,
      maxTtl: 0.28,
    });
    s.sfxQueue.push('vortex');
  } else if (node.kind === 'prism') {
    outColor = 'prism';
    s.sfxQueue.push('prism');
  }

  if (hop.hopsLeft <= 0) return;

  const branches = node.kind === 'prism' ? stats.prismSplits : 1;
  const nextVisited = [...hop.visited, node.id];

  const candidates = s.nodes
    .filter((n) => n.id !== node.id && n.disruptedTimer <= 0 && dist(node.x, node.y, n.x, n.y) <= LINK_RANGE)
    .sort((a, b) => {
      const aVis = nextVisited.includes(a.id) ? 1 : 0;
      const bVis = nextVisited.includes(b.id) ? 1 : 0;
      if (aVis !== bVis) return aVis - bVis;
      return distSq(node.x, node.y, a.x, a.y) - distSq(node.x, node.y, b.x, b.y);
    });

  const usableNodes = candidates.filter((n) => !nextVisited.includes(n.id) || (nextVisited.length >= 3 && hop.hopsLeft >= 2));

  let emitted = 0;
  for (const nextNode of usableNodes) {
    if (emitted >= branches) break;
    s.pendingHops.push({
      fromX: node.x,
      fromY: node.y,
      fromNodeId: node.id,
      targetNodeId: nextNode.id,
      targetX: nextNode.x,
      targetY: nextNode.y,
      power: outPower,
      hopsLeft: hop.hopsLeft - 1,
      delay: 0.08,
      color: outColor,
      visited: nextVisited,
    });
    emitted += 1;
  }

  const remaining = branches - emitted;
  if (remaining > 0) {
    const targets = findNearestEnemies(s, node.x, node.y, remaining);
    for (const enemy of targets) {
      const d = Math.max(1, dist(node.x, node.y, enemy.x, enemy.y));
      const extLen = Math.max(d + 70, 220);
      const ex = node.x + ((enemy.x - node.x) / d) * extLen;
      const ey = node.y + ((enemy.y - node.y) / d) * extLen;
      s.pendingHops.push({
        fromX: node.x,
        fromY: node.y,
        fromNodeId: node.id,
        targetNodeId: null,
        targetX: ex,
        targetY: ey,
        power: outPower,
        hopsLeft: 0,
        delay: 0.045,
        color: outColor,
        visited: nextVisited,
      });
    }
  }
}

function fireCorePulse(s: ArcRelayState): void {
  const stats = getArcStats(s.meta);
  const activeNodes = s.ablateRelays
    ? []
    : s.nodes.filter((n) => n.disruptedTimer <= 0 && dist(0, 0, n.x, n.y) <= LINK_RANGE);

  s.sfxQueue.push('pulse');

  if (activeNodes.length === 0) {
    const target = findNearestEnemies(s, 0, 0, 1)[0];
    if (!target) return;
    resolveBeamSegment(s, 0, 0, target.x, target.y, 10, 'core', 2.2, 'bare', false);
    return;
  }

  const emitCount = stats.dualEmitter ? Math.min(2, activeNodes.length) : 1;
  for (let i = 0; i < emitCount; i++) {
    const entry = activeNodes[i]!;
    s.pendingHops.push({
      fromX: 0,
      fromY: 0,
      fromNodeId: null,
      targetNodeId: entry.id,
      targetX: entry.x,
      targetY: entry.y,
      power: stats.pulsePowerMult,
      hopsLeft: stats.maxHops,
      delay: 0.02,
      color: 'core',
      visited: [],
    });
  }
}

function finishRun(s: ArcRelayState, won: boolean): void {
  s.phase = 'upgrade';
  s.runWon = won;
  // Auto-collect remaining shards on run end (half on collapse, full on victory) so players feel rewarded cleanly
  for (const c of s.crystals) {
    const gain = won ? c.value : Math.max(1, Math.round(c.value * 0.5));
    s.runCrystals += gain;
    s.meta.crystals += gain;
    s.meta.lifetimeCrystals += gain;
    s.telemetry.crystalsCollected += gain;
  }
  s.crystals = [];
  s.meta.bestWave = Math.max(s.meta.bestWave, s.waveIndex);
  s.meta.bestSurvivalSec = Math.max(s.meta.bestSurvivalSec, Number(s.time.toFixed(1)));
  s.meta.savedLayout = s.nodes.map((n) => ({ kind: n.kind, x: n.x, y: n.y }));
}

function triggerSubWave(s: ArcRelayState, byOverdrive: boolean): void {
  s.waveIndex += 1;
  s.subWaveTimer = 8.5;
  s.spawnBudget += 11 + s.waveIndex * 4;
  if (byOverdrive) {
    s.greedMult = Number(Math.min(3.0, s.greedMult + 0.5).toFixed(2));
    s.telemetry.overdriveCalls += 1;
    s.rings.push({ x: 0, y: 0, radius: 28, maxRadius: 340, kind: 'overdrive', ttl: 0.45, maxTtl: 0.45 });
    s.sfxQueue.push('overdrive');
    recordEvent(s, 'power_shift', 'overdrive_wave');
    for (let i = 0; i < 4; i++) spawnEnemy(s, i % 2 === 0 ? 'runner' : 'swarmer');
  }
  // Escalating Aegis Crusher walls: Wave 2 = 1, Wave 3 = 2, Wave 4+ = 3!
  if (s.waveIndex >= 2) {
    const crushers = Math.min(3, s.waveIndex - 1);
    for (let i = 0; i < crushers; i++) spawnEnemy(s, 'crusher');
  }
}

function stepArcSimulation(s: ArcRelayState, dt: number): void {
  s.sfxQueue = [];
  if (s.phase !== 'playing') return;

  s.time += dt;
  s.stepIndex += 1;
  if (s.coreFlash > 0) s.coreFlash = Math.max(0, s.coreFlash - dt);

  const stats = getArcStats(s.meta);

  for (const n of s.nodes) {
    if (n.disruptedTimer > 0) n.disruptedTimer = Math.max(0, n.disruptedTimer - dt);
    if (n.pulseFlash > 0) n.pulseFlash = Math.max(0, n.pulseFlash - dt);
  }
  s.beams = s.beams.filter((b) => {
    b.ttl -= dt;
    return b.ttl > 0;
  });
  s.rings = s.rings.filter((r) => {
    r.ttl -= dt;
    const prog = 1 - r.ttl / r.maxTtl;
    r.radius = r.kind === 'vortex' ? r.maxRadius + (1 - prog) * 160 : r.maxRadius * prog;
    return r.ttl > 0;
  });

  s.subWaveTimer -= dt;
  if (s.subWaveTimer <= 0 && s.time < s.runDuration - 4) {
    triggerSubWave(s, false);
  }

  s.spawnCooldown -= dt;
  if (s.spawnBudget > 0 && s.spawnCooldown <= 0) {
    s.spawnBudget -= 1;
    let r: number;
    [r, s.rng] = nextRand(s.rng);
    const kind: ArcEnemyKind = s.waveIndex >= 2 && r < 0.42 ? 'runner' : 'swarmer';
    spawnEnemy(s, kind);
    s.spawnCooldown = Math.max(0.18, 0.62 - (s.waveIndex - 1) * 0.13);
  }

  s.fireCooldown -= dt;
  if (s.fireCooldown <= 0) {
    s.fireCooldown = stats.fireInterval;
    fireCorePulse(s);
  }

  const readyHops: PendingHop[] = [];
  const stillPending: PendingHop[] = [];
  for (const h of s.pendingHops) {
    h.delay -= dt;
    if (h.delay <= 0) readyHops.push(h);
    else stillPending.push(h);
  }
  s.pendingHops = stillPending;

  for (const h of readyHops) {
    const targetNode =
      h.targetNodeId !== null ? s.nodes.find((n) => n.id === h.targetNodeId && n.disruptedTimer <= 0) : null;
    const bx = targetNode ? targetNode.x : h.targetX;
    const by = targetNode ? targetNode.y : h.targetY;
    const baseDmg = 18 * h.power;
    const supercharged = h.power >= 1.75 || h.color === 'capacitor';
    const width = clamp(2.6 + h.power * 1.9, 2.6, 10.5);
    resolveBeamSegment(s, h.fromX, h.fromY, bx, by, baseDmg, h.color, width, 'relay', supercharged);
    if (targetNode) {
      processArrivalAtNode(s, h, targetNode);
    }
  }

  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);

    if (e.kind === 'crusher') {
      if (e.dashTimer > 0) {
        e.dashTimer -= dt;
        e.x += e.dashVx * dt;
        e.y += e.dashVy * dt;
        for (const n of s.nodes) {
          if (n.disruptedTimer <= 0 && dist(e.x, e.y, n.x, n.y) <= e.radius + 18) {
            n.disruptedTimer = 2.4;
            e.dashTimer = 0;
            s.rings.push({ x: n.x, y: n.y, radius: 10, maxRadius: 52, kind: 'core_hit', ttl: 0.3, maxTtl: 0.3 });
            recordEvent(s, 'climax', 'node_disrupted');
          }
        }
        continue;
      }

      if (e.telegraphTimer > 0) {
        e.telegraphTimer -= dt;
        if (e.telegraphTimer <= 0) {
          const targetNode = s.nodes.find((n) => n.id === e.telegraphTargetNodeId);
          e.telegraphTargetNodeId = null;
          e.telegraphCompleted = true;
          s.telemetry.crusherTelegraphsCompleted += 1;
          const tx = targetNode ? targetNode.x : 0;
          const ty = targetNode ? targetNode.y : 0;
          const d = Math.max(1, dist(e.x, e.y, tx, ty));
          e.dashVx = ((tx - e.x) / d) * 320;
          e.dashVy = ((ty - e.y) / d) * 320;
          e.dashTimer = 0.45;
        }
        continue;
      }

      if (!e.telegraphCompleted) {
        const nearestNode = s.nodes
          .filter((n) => n.disruptedTimer <= 0)
          .sort((a, b) => distSq(e.x, e.y, a.x, a.y) - distSq(e.x, e.y, b.x, b.y))[0];
        const distToTarget = nearestNode ? dist(e.x, e.y, nearestNode.x, nearestNode.y) : dist(e.x, e.y, 0, 0);
        if (distToTarget <= 245) {
          e.telegraphTargetNodeId = nearestNode ? nearestNode.id : null;
          e.telegraphTimer = CRUSHER_TELEGRAPH_S;
          s.telemetry.crusherTelegraphsStarted += 1;
          const telegraphMs = Math.round(CRUSHER_TELEGRAPH_S * 1000);
          s.telemetry.minTelegraphMs =
            s.telemetry.minTelegraphMs === null ? telegraphMs : Math.min(s.telemetry.minTelegraphMs, telegraphMs);
          if (s.telemetry.firstTelegraphAtMs === null) {
            s.telemetry.firstTelegraphAtMs = Math.round(s.time * 1000);
          }
          recordEvent(s, 'power_shift', 'crusher_telegraph');
          continue;
        }
      }
    }

    const d = Math.max(1, Math.hypot(e.x, e.y));
    const spd = e.speed * (e.slowTimer > 0 ? 0.55 : 1.0);
    e.x += (-e.x / d) * spd * dt + e.vx * dt;
    e.y += (-e.y / d) * spd * dt + e.vy * dt;
    e.vx *= Math.pow(0.06, dt);
    e.vy *= Math.pow(0.06, dt);

    if (Math.hypot(e.x, e.y) <= CORE_RADIUS + e.radius) {
      const hitDmg = e.kind === 'crusher' ? 32 : e.kind === 'runner' ? 14 : 18;
      s.coreHp = Math.max(0, s.coreHp - hitDmg);
      s.coreFlash = 0.25;
      e.hp = 0;
      s.rings.push({ x: 0, y: 0, radius: 18, maxRadius: 72, kind: 'core_hit', ttl: 0.28, maxTtl: 0.28 });
      s.sfxQueue.push('hit');
      recordEvent(s, 'state_impact', 'core_damaged');
    }
  }
  s.enemies = s.enemies.filter((e) => e.hp > 0);

  const remainingCrystals: ArcCrystal[] = [];
  for (const c of s.crystals) {
    c.age += dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vx *= Math.pow(0.18, dt);
    c.vy *= Math.pow(0.18, dt);

    const dCursor = dist(c.x, c.y, s.cursorX, s.cursorY);
    const dCore = Math.hypot(c.x, c.y);
    if (dCursor <= stats.magnetRadius) {
      const d = Math.max(1, dCursor);
      c.vx += ((s.cursorX - c.x) / d) * 460 * dt * 8;
      c.vy += ((s.cursorY - c.y) / d) * 460 * dt * 8;
    } else if (dCore <= 72 || c.age > 3.6) {
      const d = Math.max(1, dCore);
      c.vx += (-c.x / d) * 320 * dt * 6;
      c.vy += (-c.y / d) * 320 * dt * 6;
    }

    if (dCursor <= 26 || dCore <= CORE_RADIUS + 14) {
      s.runCrystals += c.value;
      s.meta.crystals += c.value;
      s.meta.lifetimeCrystals += c.value;
      s.telemetry.crystalsCollected += c.value;
      s.sfxQueue.push('crystal');
      recordEvent(s, 'state_impact', 'crystal_collect');
    } else {
      remainingCrystals.push(c);
    }
  }
  s.crystals = remainingCrystals;

  if (s.coreHp <= 0) {
    finishRun(s, false);
  } else if (s.time >= s.runDuration && s.enemies.length === 0) {
    finishRun(s, true);
  } else if (s.time >= s.runDuration + 6) {
    finishRun(s, s.coreHp > 0);
  }
}

export function applyArcRelayAction(state: ArcRelayState, action: ArcRelayAction): ArcRelayState {
  const s: ArcRelayState = {
    ...state,
    nodes: state.nodes.map((n) => ({ ...n })),
    enemies: state.enemies.map((e) => ({ ...e })),
    crystals: state.crystals.map((c) => ({ ...c })),
    beams: state.beams.map((b) => ({ ...b })),
    rings: state.rings.map((r) => ({ ...r })),
    pendingHops: state.pendingHops.map((h) => ({ ...h, visited: [...h.visited] })),
    meta: {
      ...state.meta,
      upgrades: { ...state.meta.upgrades },
      savedLayout: state.meta.savedLayout.map((n) => ({ ...n })),
    },
    telemetry: {
      ...state.telemetry,
      events: state.telemetry.events,
    },
    sfxQueue: [],
  };

  switch (action.kind) {
    case 'tick':
      stepArcSimulation(s, action.dt ?? FIXED_DT);
      return s;

    case 'move_cursor':
      s.cursorX = clamp(action.x, -ARENA_HALF_W, ARENA_HALF_W);
      s.cursorY = clamp(action.y, -ARENA_HALF_H, ARENA_HALF_H);
      return s;

    case 'select_kind':
      if (!isRelayKindUnlocked(s.meta, action.relayKind)) return s;
      s.selectedKind = action.relayKind;
      return s;

    case 'place_node': {
      if (!isRelayKindUnlocked(s.meta, action.relayKind)) return s;
      const stats = getArcStats(s.meta);
      if (s.nodes.length >= stats.nodeCap) return s;
      if (!canPlaceAt(s, action.x, action.y)) return s;
      s.nodes.push({
        id: s.nextEntityId++,
        kind: action.relayKind,
        x: Math.round(action.x),
        y: Math.round(action.y),
        charge: 0,
        disruptedTimer: 0,
        pulseFlash: 0.3,
      });
      s.sfxQueue.push('place');
      recordEvent(s, 'input_ack', `place_${action.relayKind}`);
      recordEvent(s, 'state_impact', 'topology_changed');
      return s;
    }

    case 'move_node': {
      const node = s.nodes.find((n) => n.id === action.nodeId);
      if (!node) return s;
      if (!canPlaceAt(s, action.x, action.y, node.id)) return s;
      node.x = Math.round(action.x);
      node.y = Math.round(action.y);
      node.pulseFlash = 0.25;
      recordEvent(s, 'input_ack', 'move_node');
      return s;
    }

    case 'remove_node': {
      const before = s.nodes.length;
      s.nodes = s.nodes.filter((n) => n.id !== action.nodeId);
      if (s.nodes.length !== before) recordEvent(s, 'input_ack', 'remove_node');
      return s;
    }

    case 'overdrive_wave':
      if (s.phase !== 'playing' || s.greedMult >= 3.0) return s;
      recordEvent(s, 'input_ack', 'overdrive_wave');
      triggerSubWave(s, true);
      return s;

    case 'buy_upgrade': {
      const spec = ARC_UPGRADES.find((u) => u.id === action.upgradeId);
      if (!spec || !isArcUpgradeUnlocked(s.meta, action.upgradeId)) return s;
      const curLv = s.meta.upgrades[action.upgradeId];
      if (curLv >= spec.maxLevel) return s;
      const cost = spec.costs[curLv]!;
      if (s.meta.crystals < cost) return s;
      s.meta.crystals -= cost;
      s.meta.upgrades[action.upgradeId] = curLv + 1;
      s.sfxQueue.push('place');
      recordEvent(s, 'power_shift', `upgrade_${action.upgradeId}`);
      return s;
    }

    case 'start_next_run': {
      const nextMeta: ArcMetaState = {
        ...s.meta,
        runNumber: s.meta.runNumber + 1,
      };
      return createArcRelayState(action.seed ?? (s.seed + 37), { meta: nextMeta, ablateRelays: s.ablateRelays });
    }
  }
}

export function computeArcPreviewLinks(
  nodes: readonly RelayNode[],
  meta: ArcMetaState,
  ghost?: { kind: RelayKind; x: number; y: number } | null,
): Array<{ ax: number; ay: number; bx: number; by: number; kind: 'core' | RelayKind }> {
  const stats = getArcStats(meta);
  const all: RelayNode[] = [...nodes];
  if (ghost) {
    all.push({ id: -1, kind: ghost.kind, x: ghost.x, y: ghost.y, charge: 0, disruptedTimer: 0, pulseFlash: 0 });
  }
  const active = all.filter((n) => n.disruptedTimer <= 0);
  const inCoreRange = active.filter((n) => dist(0, 0, n.x, n.y) <= LINK_RANGE);
  const links: Array<{ ax: number; ay: number; bx: number; by: number; kind: 'core' | RelayKind }> = [];
  if (inCoreRange.length === 0) return links;

  const visitedPairs = new Set<string>();
  const queue: Array<{ node: RelayNode; depth: number; path: number[] }> = [];
  const entries = inCoreRange.slice(0, stats.dualEmitter ? 2 : 1);
  for (const e of entries) {
    links.push({ ax: 0, ay: 0, bx: e.x, by: e.y, kind: 'core' });
    queue.push({ node: e, depth: stats.maxHops, path: [e.id] });
  }

  while (queue.length > 0 && links.length < 28) {
    const cur = queue.shift()!;
    if (cur.depth <= 0) continue;
    const branches = cur.node.kind === 'prism' ? stats.prismSplits : 1;
    const nexts = active
      .filter((n) => n.id !== cur.node.id && dist(cur.node.x, cur.node.y, n.x, n.y) <= LINK_RANGE)
      .sort((a, b) => {
        const av = cur.path.includes(a.id) ? 1 : 0;
        const bv = cur.path.includes(b.id) ? 1 : 0;
        if (av !== bv) return av - bv;
        return distSq(cur.node.x, cur.node.y, a.x, a.y) - distSq(cur.node.x, cur.node.y, b.x, b.y);
      })
      .filter((n) => !cur.path.includes(n.id) || (cur.path.length >= 3 && cur.depth >= 2))
      .slice(0, branches);

    for (const nxt of nexts) {
      const key = `${cur.node.id}->${nxt.id}`;
      if (visitedPairs.has(key)) continue;
      visitedPairs.add(key);
      links.push({ ax: cur.node.x, ay: cur.node.y, bx: nxt.x, by: nxt.y, kind: cur.node.kind });
      queue.push({ node: nxt, depth: cur.depth - 1, path: [...cur.path, nxt.id] });
    }
  }
  return links;
}
