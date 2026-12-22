/**
 * 《抽刃弹穹》(Slapblade) — Pure Deterministic Core Engine (DOM-free / Node-free).
 *
 * Breaks the action-arena default ("infinite auto-fire / twin-stick bullets"):
 *  - You own ONE heavy physical ricocheting blade. Throwing leaves you unarmed.
 *  - Slap-Boost it inside your glowing Strike Ring to escalate Tier 1 -> 2 -> 3 -> 4 OVERDRIVE (6.1x dmg!).
 *  - Right-Click Mag-Recall yanks it straight back through enemies (at the cost of Heat Tier + CD).
 *  - Shielders deflect Tier 1 blades back as Hostile Crimson Blades; Magnet Thieves steal your blade;
 *    Wave 6 Boss Blade Tyrant catches your blade (750ms telegraph) and hurls it back — Parry-Slap it
 *    straight into instant Tier 4 Boss-shredding counter!
 */
import {
  ARENA_H,
  ARENA_W,
  FIXED_DT,
  MOD_SPECS,
  PLAYER_MAX_HP,
  TOTAL_WAVES,
  type EnemyEntity,
  type EnemyKind,
  type ModId,
  type SlapbladeAction,
  type SlapbladeInput,
  type SlapbladeState,
  type SlapTelemetry,
} from './types';

function nextRand(seed: number): [number, number] {
  const s = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s >>> 0];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

function pointToSegDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const l2 = vx * vx + vy * vy;
  if (l2 <= 1e-6) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * vx + (py - ay) * vy) / l2, 0, 1);
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

export function hasMod(s: Pick<SlapbladeState, 'installedMods'>, mod: ModId): boolean {
  return s.installedMods.includes(mod);
}

export function getSlapRadius(s: Pick<SlapbladeState, 'installedMods'>, hostile = false): number {
  const base = hasMod(s, 'parry_dash') ? 118 : 88;
  return hostile ? base + 14 : base;
}

export function getTierStats(tier: 1 | 2 | 3 | 4): { speed: number; radius: number; damage: number } {
  switch (tier) {
    case 1:
      return { speed: 460, radius: 18, damage: 22 };
    case 2:
      return { speed: 585, radius: 22, damage: 48 };
    case 3:
      return { speed: 705, radius: 27, damage: 86 };
    case 4:
      return { speed: 830, radius: 34, damage: 142 };
  }
}

function defaultBumpers(): SlapbladeState['bumpers'] {
  return [
    { id: 1, x: 245, y: 170, radius: 26, temporary: false, ttl: 9999, hitFlash: 0 },
    { id: 2, x: 655, y: 170, radius: 26, temporary: false, ttl: 9999, hitFlash: 0 },
    { id: 3, x: 245, y: 410, radius: 26, temporary: false, ttl: 9999, hitFlash: 0 },
    { id: 4, x: 655, y: 410, radius: 26, temporary: false, ttl: 9999, hitFlash: 0 },
  ];
}

function emptyTelemetry(): SlapTelemetry {
  return {
    totalKills: 0,
    kineticKills: 0,
    tier1ChipKills: 0,
    slapBoosts: 0,
    maxTierReached: 1,
    tier3PlusSlaps: 0,
    hostileParries: 0,
    recallsUsed: 0,
    bomberChains: 0,
    bossCatchesStarted: 0,
    bossHostileHurls: 0,
    minHostileWindowMs: null,
    firstTier3AtMs: null,
    firstParryAtMs: null,
    firstBossCatchAtMs: null,
    playerHitsTaken: 0,
    minEnemyDistRatio: 0,
    climaxSamples: [],
    events: [],
  };
}

function recordEvent(s: SlapbladeState, tier: SlapTelemetry['events'][number]['tier'], tag: string): void {
  if (s.telemetry.events.length < 3600) {
    s.telemetry.events.push({ tier, atMs: Math.round(s.time * 1000), stepIndex: s.stepIndex, tag });
  }
}

function addPop(s: SlapbladeState, x: number, y: number, text: string, color: string, big = false): void {
  if (s.pops.length > 26) s.pops.shift();
  s.pops.push({ x, y, text, color, ttl: big ? 1.05 : 0.68, maxTtl: big ? 1.05 : 0.68, big });
}

function buildWaveSpawns(wave: number): Array<{ kind: EnemyKind; delay: number }> {
  const list: Array<{ kind: EnemyKind; delay: number }> = [];
  const push = (kind: EnemyKind, count: number, gap: number, start: number) => {
    for (let i = 0; i < count; i++) list.push({ kind, delay: start + i * gap });
  };
  switch (wave) {
    case 1:
      push('chaser', 6, 0.72, 0.25);
      push('bomber', 3, 1.85, 1.15);
      break;
    case 2:
      push('shielder', 3, 1.5, 0.3);
      push('chaser', 6, 0.65, 0.6);
      push('bomber', 3, 1.8, 1.8);
      break;
    case 3:
      push('magnet_thief', 2, 2.4, 0.5);
      push('shielder', 3, 1.4, 0.8);
      push('chaser', 6, 0.6, 1.2);
      push('bomber', 3, 1.7, 2.0);
      break;
    case 4:
      push('shielder', 4, 1.3, 0.3);
      push('magnet_thief', 2, 2.5, 1.1);
      push('bomber', 4, 1.5, 1.4);
      push('chaser', 8, 0.52, 0.8);
      break;
    case 5:
      push('shielder', 4, 1.2, 0.3);
      push('magnet_thief', 3, 2.2, 0.9);
      push('bomber', 5, 1.3, 1.2);
      push('chaser', 9, 0.48, 0.6);
      break;
    case 6:
    default:
      push('blade_tyrant', 1, 1.0, 0.3);
      push('shielder', 2, 3.2, 2.2);
      push('bomber', 4, 2.4, 1.8);
      push('chaser', 6, 1.4, 2.8);
      break;
  }
  list.sort((a, b) => a.delay - b.delay);
  let prev = 0;
  return list.map((e) => {
    const d = Math.max(0.05, e.delay - prev);
    prev = e.delay;
    return { kind: e.kind, delay: d };
  });
}

function spawnEnemy(s: SlapbladeState, kind: EnemyKind): void {
  const [r1, rng1] = nextRand(s.rng);
  const [r2, rng2] = nextRand(rng1);
  s.rng = rng2;

  // Spawn around arena edges away from player
  const side = Math.floor(r1 * 4);
  let x = 50;
  let y = 50;
  if (side === 0) {
    x = 50 + r2 * (ARENA_W - 100);
    y = 42;
  } else if (side === 1) {
    x = 50 + r2 * (ARENA_W - 100);
    y = ARENA_H - 42;
  } else if (side === 2) {
    x = 42;
    y = 50 + r2 * (ARENA_H - 100);
  } else {
    x = ARENA_W - 42;
    y = 50 + r2 * (ARENA_H - 100);
  }
  if (kind === 'blade_tyrant') {
    x = ARENA_W - 110;
    y = ARENA_H * 0.5;
  }

  const waveScale = 1 + (s.waveIndex - 1) * 0.16;
  const specs: Record<EnemyKind, { hp: number; radius: number; speed: number }> = {
    chaser: { hp: 40 * waveScale, radius: 17, speed: 128 + s.waveIndex * 6 },
    shielder: { hp: 82 * waveScale, radius: 22, speed: 88 + s.waveIndex * 4 },
    magnet_thief: { hp: 72 * waveScale, radius: 20, speed: 138 + s.waveIndex * 5 },
    bomber: { hp: 46 * waveScale, radius: 19, speed: 102 + s.waveIndex * 4 },
    blade_tyrant: { hp: 760, radius: 38, speed: 98 },
  };
  const cfg = specs[kind];
  const hp = Math.round(cfg.hp);
  s.enemies.push({
    id: s.nextEntityId++,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    hp,
    maxHp: hp,
    radius: cfg.radius,
    speed: cfg.speed,
    facing: Math.atan2(s.player.y - y, s.player.x - x),
    hitFlash: 0,
    stunTimer: 0,
    catchCooldown: kind === 'blade_tyrant' ? 1.8 : 0.8,
    dashCooldown: 4.0,
    dashTelegraph: 0,
    dashTargetX: s.player.x,
    dashTargetY: s.player.y,
  });
}

function loadWave(s: SlapbladeState, wave: number): void {
  s.waveIndex = wave;
  s.phase = 'wave';
  s.spawnQueue = buildWaveSpawns(wave);
  s.enemies = [];
  s.echoBlades = [];
  s.firePatches = [];
  s.bumpers = defaultBumpers();
  s.player.x = 200;
  s.player.y = ARENA_H * 0.5;
  s.player.vx = 0;
  s.player.vy = 0;
  s.player.invulnTimer = 0.6;
  s.player.recallCooldown = 0;
  s.blade = {
    mode: 'held',
    x: s.player.x + 28,
    y: s.player.y,
    vx: 0,
    vy: 0,
    tier: 1,
    radius: 18,
    spin: 0,
    bouncesLeft: 10,
    launchGrace: 0,
    parryCounter: false,
    holderEnemyId: null,
    bossHoldTimer: 0,
    hostileTelegraphMs: 0,
    hitCooldowns: {},
    trail: [],
  };
  s.sfxQueue.push({ kind: 'wave' });
}

export function createSlapbladeState(
  seed = 101,
  options?: { ablateKinetic?: boolean },
): SlapbladeState {
  const s: SlapbladeState = {
    phase: 'wave',
    seed,
    rng: seed >>> 0,
    time: 0,
    stepIndex: 0,
    waveIndex: 1,
    totalWaves: TOTAL_WAVES,
    hitstopTimer: 0,
    overdriveFlash: 0,
    player: {
      x: 200,
      y: ARENA_H * 0.5,
      vx: 0,
      vy: 0,
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      radius: 17,
      aimAngle: 0,
      invulnTimer: 0.6,
      recallCooldown: 0,
      slapBufferTimer: 0,
      recallBufferTimer: 0,
      slapSwingFlash: 0,
    },
    cores: 0,
    totalCoresEarned: 0,
    totalCoresSpent: 0,
    installedMods: [],
    ablateKinetic: Boolean(options?.ablateKinetic),
    nextEntityId: 10,
    blade: {
      mode: 'held',
      x: 228,
      y: ARENA_H * 0.5,
      vx: 0,
      vy: 0,
      tier: 1,
      radius: 18,
      spin: 0,
      bouncesLeft: 10,
      launchGrace: 0,
      parryCounter: false,
      holderEnemyId: null,
      bossHoldTimer: 0,
      hostileTelegraphMs: 0,
      hitCooldowns: {},
      trail: [],
    },
    echoBlades: [],
    bumpers: defaultBumpers(),
    firePatches: [],
    enemies: [],
    spawnQueue: [],
    rings: [],
    pops: [],
    telemetry: emptyTelemetry(),
    sfxQueue: [],
  };
  loadWave(s, 1);
  return s;
}

function spawnEchoBlade(s: SlapbladeState, x: number, y: number, angle: number, tier: number): void {
  if (s.echoBlades.length >= 6) s.echoBlades.shift();
  const spd = 560;
  s.echoBlades.push({
    id: s.nextEntityId++,
    x,
    y,
    vx: Math.cos(angle) * spd,
    vy: Math.sin(angle) * spd,
    radius: 13,
    damage: 20 + tier * 8,
    ttl: 1.5,
    maxTtl: 1.5,
    spin: 0,
    hitCooldowns: {},
  });
}

function damageEnemy(
  s: SlapbladeState,
  enemy: EnemyEntity,
  amount: number,
  options: {
    kinetic: boolean;
    armorPierce?: boolean;
    silentHit?: boolean;
    tag: string;
    knockVx?: number;
    knockVy?: number;
  },
): number {
  if (enemy.hp <= 0 || amount <= 0) return 0;
  let dmg = amount;
  // Boss heavy armored chassis resists 70% of low-Tier chip -> forces Tier 3-4 Overdrive, Parry Counter, or Mods!
  if (enemy.kind === 'blade_tyrant' && !options.armorPierce) {
    dmg *= 0.3;
  }
  const dealt = Math.min(enemy.hp, dmg);
  enemy.hp -= dmg;
  enemy.hitFlash = 0.14;
  if (options.knockVx || options.knockVy) {
    const resistance = enemy.kind === 'blade_tyrant' ? 0.18 : enemy.kind === 'shielder' ? 0.5 : 1.0;
    enemy.vx += (options.knockVx ?? 0) * resistance;
    enemy.vy += (options.knockVy ?? 0) * resistance;
  }

  if (enemy.hp <= 0) {
    // Release blade if thief or boss died while holding it!
    if ((s.blade.mode === 'stolen' || s.blade.mode === 'boss_held') && s.blade.holderEnemyId === enemy.id) {
      s.blade.mode = 'flying';
      s.blade.holderEnemyId = null;
      s.blade.vx = (s.player.x - enemy.x) * 1.4;
      s.blade.vy = (s.player.y - enemy.y) * 1.4;
    }

    s.telemetry.totalKills += 1;
    if (options.kinetic) s.telemetry.kineticKills += 1;
    else s.telemetry.tier1ChipKills += 1;
    recordEvent(s, enemy.kind === 'blade_tyrant' ? 'climax' : 'state_impact', `kill_${options.tag}`);

    // Bomber & Overdrive Nova chain explosions!
    const isBomber = enemy.kind === 'bomber';
    const isNovaDeath = hasMod(s, 'overdrive_nova') && s.blade.tier >= 3;
    if (isBomber || isNovaDeath) {
      const boomR = isBomber ? 115 : 88;
      const boomDmg = isBomber ? 72 : 42;
      s.telemetry.bomberChains += 1;
      s.rings.push({ x: enemy.x, y: enemy.y, radius: 12, maxRadius: boomR, color: '#ff8a24', ttl: 0.34, maxTtl: 0.34 });
      s.sfxQueue.push({ kind: 'bomber' });
      addPop(s, enemy.x, enemy.y - 16, isBomber ? '💥 熔桶连爆!' : '🔥 超频殉爆!', '#ffae38', true);
      let chainHits = 0;
      let chainDmg = 0;
      for (const other of s.enemies) {
        if (other.hp > 0 && other.id !== enemy.id && dist(enemy.x, enemy.y, other.x, other.y) <= boomR + other.radius) {
          const ang = Math.atan2(other.y - enemy.y, other.x - enemy.x);
          chainDmg += damageEnemy(s, other, boomDmg, {
            kinetic: true,
            armorPierce: true,
            tag: 'bomber_chain',
            knockVx: Math.cos(ang) * 240,
            knockVy: Math.sin(ang) * 240,
          });
          chainHits += 1;
        }
      }
      if (chainHits >= 1 && s.telemetry.climaxSamples.length < 40) {
        s.telemetry.climaxSamples.push({
          id: 'bomber-domino-chain',
          baselineOutput: 22,
          climaxOutput: Math.round(chainDmg + boomDmg),
          cascadeDepth: chainHits + 1,
          setupCount: 2,
        });
      }
    }
  } else if (!options.silentHit) {
    recordEvent(s, 'micro_success', `hit_${options.tag}`);
  }
  return dealt;
}

function hurtPlayer(s: SlapbladeState, sourceX: number, sourceY: number): void {
  if (s.player.invulnTimer > 0 || s.phase !== 'wave') return;
  s.player.hp = Math.max(0, s.player.hp - 1);
  s.player.invulnTimer = 0.9;
  s.telemetry.playerHitsTaken += 1;
  const ang = Math.atan2(s.player.y - sourceY, s.player.x - sourceX);
  s.player.vx += Math.cos(ang) * 240;
  s.player.vy += Math.sin(ang) * 240;
  s.rings.push({ x: s.player.x, y: s.player.y, radius: 10, maxRadius: 72, color: '#ff5666', ttl: 0.35, maxTtl: 0.35 });
  s.sfxQueue.push({ kind: 'player_hit' });
  addPop(s, s.player.x, s.player.y - 22, '-1 HP!', '#ff5666', true);
  recordEvent(s, 'state_impact', 'player_damaged');
  if (s.player.hp <= 0) {
    s.phase = 'lost';
  }
}

function executeSlapBoost(s: SlapbladeState, aimX: number, aimY: number, isHostileParry: boolean): void {
  if (s.ablateKinetic) return;
  const b = s.blade;
  const nextTier = isHostileParry ? 4 : (Math.min(4, b.tier + 1) as 1 | 2 | 3 | 4);
  const stats = getTierStats(nextTier);
  const ang = Math.atan2(aimY - b.y, aimX - b.x);

  b.mode = 'flying';
  b.holderEnemyId = null;
  b.tier = nextTier;
  b.radius = stats.radius;
  b.vx = Math.cos(ang) * stats.speed;
  b.vy = Math.sin(ang) * stats.speed;
  b.bouncesLeft = 10;
  b.launchGrace = 0.16;
  b.parryCounter = isHostileParry;
  b.hitCooldowns = {};

  s.player.slapSwingFlash = 0.22;
  s.player.slapBufferTimer = 0;
  s.telemetry.slapBoosts += 1;
  s.telemetry.maxTierReached = Math.max(s.telemetry.maxTierReached, nextTier);

  if (nextTier >= 3) {
    s.telemetry.tier3PlusSlaps += 1;
    if (s.telemetry.firstTier3AtMs === null) s.telemetry.firstTier3AtMs = Math.round(s.time * 1000);
    s.overdriveFlash = nextTier === 4 ? 0.95 : 0.45;
  }
  if (isHostileParry) {
    s.telemetry.hostileParries += 1;
    if (s.telemetry.firstParryAtMs === null) s.telemetry.firstParryAtMs = Math.round(s.time * 1000);
  }

  s.hitstopTimer = isHostileParry ? 0.068 : nextTier === 4 ? 0.058 : nextTier === 3 ? 0.045 : 0.032;
  const col = isHostileParry || nextTier === 4 ? '#fff29c' : nextTier === 3 ? '#ff6e38' : '#ffbe38';
  s.rings.push({ x: b.x, y: b.y, radius: 14, maxRadius: isHostileParry ? 128 : 74 + nextTier * 12, color: col, ttl: 0.34, maxTtl: 0.34 });
  s.sfxQueue.push({ kind: 'slap', tier: nextTier, parry: isHostileParry });
  addPop(
    s,
    b.x,
    b.y - 24,
    isHostileParry ? '⚡ 绝杀反抽 · 4阶超频!' : nextTier === 4 ? '🔥 4阶超频金刃!!' : `⚡ 抽刃 ${nextTier}阶!`,
    col,
    nextTier >= 3 || isHostileParry,
  );
  recordEvent(s, nextTier >= 3 || isHostileParry ? 'climax' : 'power_shift', isHostileParry ? 'hostile_parry_counter' : `slap_tier_${nextTier}`);

  if (s.telemetry.climaxSamples.length < 40 && (nextTier >= 3 || isHostileParry)) {
    s.telemetry.climaxSamples.push({
      id: isHostileParry ? 'hostile-parry-overdrive' : `slap-tier-${nextTier}`,
      baselineOutput: 22,
      climaxOutput: isHostileParry ? 165 : stats.damage,
      cascadeDepth: nextTier,
      setupCount: isHostileParry ? 2 : nextTier - 1,
    });
  }

  // Mod: parry_dash -> quick invulnerable dash + burst!
  if (hasMod(s, 'parry_dash')) {
    s.player.invulnTimer = Math.max(s.player.invulnTimer, 0.35);
    s.player.vx -= Math.cos(ang) * 320;
    s.player.vy -= Math.sin(ang) * 320;
  }
  // Mod: prism_split -> spawn an echoing split blade!
  if (hasMod(s, 'prism_split') && nextTier >= 2) {
    spawnEchoBlade(s, b.x, b.y, ang + 0.34, nextTier);
    spawnEchoBlade(s, b.x, b.y, ang - 0.34, nextTier);
  }
  // Mod: bumper_forge -> forge a temporary kinetic bumper!
  if (hasMod(s, 'bumper_forge')) {
    const tempBumpers = s.bumpers.filter((bm) => bm.temporary);
    if (tempBumpers.length >= 2) {
      const oldest = tempBumpers[0]!;
      s.bumpers = s.bumpers.filter((bm) => bm.id !== oldest.id);
    }
    const bx = clamp(s.player.x + Math.cos(ang) * 78, 70, ARENA_W - 70);
    const by = clamp(s.player.y + Math.sin(ang) * 78, 70, ARENA_H - 70);
    s.bumpers.push({ id: s.nextEntityId++, x: bx, y: by, radius: 22, temporary: true, ttl: 9.0, hitFlash: 0.3 });
  }
}

function stepSlapblade(s: SlapbladeState, input: SlapbladeInput, dt: number): void {
  s.sfxQueue = [];
  if (s.phase !== 'wave') return;

  if (s.hitstopTimer > 0) {
    if (input.primaryPressed) s.player.slapBufferTimer = 0.22;
    if (input.recallPressed) s.player.recallBufferTimer = 0.18;
    s.hitstopTimer = Math.max(0, s.hitstopTimer - dt);
    return;
  }

  s.time += dt;
  s.stepIndex += 1;
  if (s.overdriveFlash > 0) s.overdriveFlash = Math.max(0, s.overdriveFlash - dt * 2.2);

  // Decay FX
  s.rings = s.rings.filter((r) => {
    r.ttl -= dt;
    r.radius = r.maxRadius * (1 - r.ttl / r.maxTtl);
    return r.ttl > 0;
  });
  s.pops = s.pops.filter((p) => {
    p.ttl -= dt;
    p.y -= dt * 34;
    return p.ttl > 0;
  });
  s.bumpers = s.bumpers.filter((bm) => {
    if (bm.hitFlash > 0) bm.hitFlash = Math.max(0, bm.hitFlash - dt);
    if (bm.temporary) {
      bm.ttl -= dt;
      return bm.ttl > 0;
    }
    return true;
  });
  s.firePatches = s.firePatches.filter((fp) => {
    fp.ttl -= dt;
    return fp.ttl > 0;
  });

  // 1. Spawn enemies from wave queue
  if (s.spawnQueue.length > 0) {
    s.spawnQueue[0]!.delay -= dt;
    while (s.spawnQueue.length > 0 && s.spawnQueue[0]!.delay <= 0) {
      const next = s.spawnQueue.shift()!;
      spawnEnemy(s, next.kind);
    }
  }

  // 2. Player movement & input buffering
  const p = s.player;
  if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  if (p.recallCooldown > 0) p.recallCooldown = Math.max(0, p.recallCooldown - dt);
  if (p.slapBufferTimer > 0) p.slapBufferTimer = Math.max(0, p.slapBufferTimer - dt);
  if (p.recallBufferTimer > 0) p.recallBufferTimer = Math.max(0, p.recallBufferTimer - dt);
  if (p.slapSwingFlash > 0) p.slapSwingFlash = Math.max(0, p.slapSwingFlash - dt);

  p.aimAngle = Math.atan2(input.aimY - p.y, input.aimX - p.x);
  const mag = Math.hypot(input.moveX, input.moveY);
  const moveSpd = 270;
  const targetVx = mag > 0.01 ? (input.moveX / mag) * moveSpd : 0;
  const targetVy = mag > 0.01 ? (input.moveY / mag) * moveSpd : 0;
  p.vx += (targetVx - p.vx) * Math.min(1, dt * 14);
  p.vy += (targetVy - p.vy) * Math.min(1, dt * 14);
  p.x = clamp(p.x + p.vx * dt, p.radius + 16, ARENA_W - p.radius - 16);
  p.y = clamp(p.y + p.vy * dt, p.radius + 16, ARENA_H - p.radius - 16);

  // Push player gently out of bumpers
  for (const bm of s.bumpers) {
    const d = dist(p.x, p.y, bm.x, bm.y);
    const minD = p.radius + bm.radius;
    if (d < minD && d > 0.01) {
      p.x = bm.x + ((p.x - bm.x) / d) * minD;
      p.y = bm.y + ((p.y - bm.y) / d) * minD;
    }
  }

  if (input.primaryPressed) {
    p.slapBufferTimer = 0.22;
    recordEvent(s, 'input_ack', 'primary_action');
  }
  if (input.recallPressed) {
    p.recallBufferTimer = 0.18;
  }

  // 3. Handle Primary Throw / Slap-Boost / Hostile Parry / Recall!
  const b = s.blade;
  if (b.launchGrace > 0) b.launchGrace = Math.max(0, b.launchGrace - dt);
  for (const key of Object.keys(b.hitCooldowns)) {
    const id = Number(key);
    b.hitCooldowns[id] = (b.hitCooldowns[id] ?? 0) - dt;
    if ((b.hitCooldowns[id] ?? 0) <= 0) delete b.hitCooldowns[id];
  }

  // Right-click Mag-Recall
  if (p.recallBufferTimer > 0 && !s.ablateKinetic && p.recallCooldown <= 0 && b.mode !== 'held' && b.mode !== 'recalling' && b.mode !== 'boss_held') {
    p.recallBufferTimer = 0;
    const wasStolen = b.mode === 'stolen';
    const thiefId = b.holderEnemyId;
    b.mode = 'recalling';
    b.parryCounter = false;
    b.holderEnemyId = null;
    b.hitCooldowns = {};
    p.recallCooldown = hasMod(s, 'gravity_pin') ? 1.45 : 2.1;
    s.telemetry.recallsUsed += 1;
    s.sfxQueue.push({ kind: 'recall' });
    recordEvent(s, 'input_ack', 'mag_recall');
    if (wasStolen && thiefId !== null) {
      const thief = s.enemies.find((e) => e.id === thiefId && e.hp > 0);
      if (thief) {
        damageEnemy(s, thief, 52, { kinetic: true, armorPierce: true, tag: 'steal_rip' });
        addPop(s, thief.x, thief.y - 20, '⚡ 强拉夺刃!', '#6ef7ff', true);
      }
    }
  }

  // Primary Throw when Held
  if (b.mode === 'held') {
    b.x = p.x + Math.cos(p.aimAngle) * 28;
    b.y = p.y + Math.sin(p.aimAngle) * 28;
    b.spin += dt * 7;
    if (p.slapBufferTimer > 0) {
      p.slapBufferTimer = 0;
      const stats = getTierStats(1);
      b.mode = 'flying';
      b.tier = 1;
      b.radius = stats.radius;
      b.vx = Math.cos(p.aimAngle) * stats.speed;
      b.vy = Math.sin(p.aimAngle) * stats.speed;
      b.bouncesLeft = 10;
      b.launchGrace = 0.16;
      b.parryCounter = false;
      b.hitCooldowns = {};
      b.trail = [];
      s.sfxQueue.push({ kind: 'throw' });
    }
  } else if (b.mode === 'flying' || b.mode === 'hostile') {
    const isHostile = b.mode === 'hostile';
    const dToPlayer = dist(b.x, b.y, p.x, p.y);
    const slapR = getSlapRadius(s, isHostile);

    // Check Slap-Boost or Hostile Parry Counter!
    if (p.slapBufferTimer > 0 && b.launchGrace <= 0 && dToPlayer <= slapR + b.radius) {
      executeSlapBoost(s, input.aimX, input.aimY, isHostile);
    } else if (isHostile && dToPlayer <= p.radius + b.radius * 0.78) {
      // Unparried Hostile Crimson Blade hits player!
      hurtPlayer(s, b.x, b.y);
      b.mode = 'held';
      b.tier = 1;
      b.radius = 18;
      b.trail = [];
    } else {
      // Advance blade physics
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.spin += dt * (12 + b.tier * 6);
      b.trail.push({ x: b.x, y: b.y, tier: b.tier, hostile: isHostile });
      if (b.trail.length > 14) b.trail.shift();

      // Gentle deceleration on friendly blade so it becomes catchable after bouncing around
      if (!isHostile) {
        const drag = b.bouncesLeft <= 0 ? 1.8 : 0.12;
        b.vx *= Math.max(0, 1 - drag * dt);
        b.vy *= Math.max(0, 1 - drag * dt);
      }

      // Arena wall ricochet!
      let bounced = false;
      if (b.x - b.radius < 14) {
        b.x = 14 + b.radius;
        b.vx = Math.abs(b.vx);
        bounced = true;
      } else if (b.x + b.radius > ARENA_W - 14) {
        b.x = ARENA_W - 14 - b.radius;
        b.vx = -Math.abs(b.vx);
        bounced = true;
      }
      if (b.y - b.radius < 14) {
        b.y = 14 + b.radius;
        b.vy = Math.abs(b.vy);
        bounced = true;
      } else if (b.y + b.radius > ARENA_H - 14) {
        b.y = ARENA_H - 14 - b.radius;
        b.vy = -Math.abs(b.vy);
        bounced = true;
      }

      // Kinetic Bumper ricochet!
      let hitBumper = false;
      for (const bm of s.bumpers) {
        const d = dist(b.x, b.y, bm.x, bm.y);
        const minD = b.radius + bm.radius;
        if (d < minD && d > 0.01) {
          const nx = (b.x - bm.x) / d;
          const ny = (b.y - bm.y) / d;
          b.x = bm.x + nx * minD;
          b.y = bm.y + ny * minD;
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx -= 2 * dot * nx;
            b.vy -= 2 * dot * ny;
            if (hasMod(s, 'bumper_forge')) {
              b.vx *= 1.08;
              b.vy *= 1.08;
              b.bouncesLeft = Math.min(10, b.bouncesLeft + 2);
            }
            bm.hitFlash = 0.22;
            bounced = true;
            hitBumper = true;
          }
        }
      }

      if (bounced) {
        b.bouncesLeft = Math.max(0, b.bouncesLeft - 1);
        b.hitCooldowns = {};
        s.sfxQueue.push({ kind: 'bounce' });
        if (!isHostile) {
          // Kinetic Return-Assist: gently bend wall/pillar bank shots 26% toward the player's Strike Ring!
          const curSpd = Math.hypot(b.vx, b.vy);
          const dxP = p.x - b.x;
          const dyP = p.y - b.y;
          const dP = Math.hypot(dxP, dyP);
          if (curSpd > 80 && dP > 40) {
            const blend = 0.26;
            const nvx = (b.vx / curSpd) * (1 - blend) + (dxP / dP) * blend;
            const nvy = (b.vy / curSpd) * (1 - blend) + (dyP / dP) * blend;
            const nlen = Math.max(0.001, Math.hypot(nvx, nvy));
            b.vx = (nvx / nlen) * curSpd;
            b.vy = (nvy / nlen) * curSpd;
          }
        }
        if (isHostile && b.bouncesLeft <= 7) {
          // Hostile blade cools down back into neutral flying blade after 2 bounces!
          b.mode = 'flying';
        }
        if (!isHostile && hasMod(s, 'prism_split') && b.tier >= 2) {
          const ang = Math.atan2(b.vy, b.vx);
          spawnEchoBlade(s, b.x, b.y, ang + (hitBumper ? 0.45 : 0.28), b.tier);
        }
      }

      // Overdrive Nova fire wake!
      if (!isHostile && hasMod(s, 'overdrive_nova') && b.tier >= 3 && s.stepIndex % 7 === 0) {
        if (s.firePatches.length >= 16) s.firePatches.shift();
        s.firePatches.push({ x: b.x, y: b.y, radius: 34, ttl: 2.4, maxTtl: 2.4 });
      }

      // Passive safe catch when slow (resets tier to 1)
      const spd = Math.hypot(b.vx, b.vy);
      if (!isHostile && b.launchGrace <= 0 && spd < 220 && dToPlayer <= p.radius + b.radius + 10) {
        b.mode = 'held';
        b.tier = 1;
        b.radius = 18;
        b.trail = [];
      }
    }
  } else if (b.mode === 'recalling') {
    const dx = p.x - b.x;
    const dy = p.y - b.y;
    const d = Math.hypot(dx, dy);
    const spd = hasMod(s, 'gravity_pin') ? 980 : 840;
    if (d <= p.radius + b.radius + 14) {
      b.mode = 'held';
      b.tier = 1;
      b.radius = 18;
      b.trail = [];
    } else {
      const prevX = b.x;
      const prevY = b.y;
      b.x += (dx / d) * spd * dt;
      b.y += (dy / d) * spd * dt;
      b.spin += dt * 28;
      b.trail.push({ x: b.x, y: b.y, tier: b.tier, hostile: false });
      if (b.trail.length > 14) b.trail.shift();

      const pinMod = hasMod(s, 'gravity_pin');
      const skewerDmg = (28 + (b.tier - 1) * 14) * (pinMod ? 2.0 : 1.0);
      for (const e of s.enemies) {
        if (e.hp <= 0) continue;
        const sd = pointToSegDist(e.x, e.y, prevX, prevY, b.x, b.y);
        if (pinMod && sd <= 95 + e.radius) {
          // Vacuum pull straight into skewer line!
          e.x += (b.x - e.x) * Math.min(1, dt * 11);
          e.y += (b.y - e.y) * Math.min(1, dt * 11);
        }
        if (!b.hitCooldowns[e.id] && sd <= b.radius + e.radius + (pinMod ? 14 : 6)) {
          b.hitCooldowns[e.id] = 0.25;
          damageEnemy(s, e, skewerDmg, { kinetic: true, armorPierce: true, tag: 'recall_skewer' });
        }
      }
    }
  } else if (b.mode === 'stolen') {
    const thief = s.enemies.find((e) => e.id === b.holderEnemyId && e.hp > 0);
    if (!thief) {
      b.mode = 'flying';
      b.holderEnemyId = null;
    } else {
      b.spin += dt * 16;
      const orbitA = s.time * 5.2;
      b.x = thief.x + Math.cos(orbitA) * (thief.radius + 20);
      b.y = thief.y + Math.sin(orbitA) * (thief.radius + 20);
      // Player can walk close and Slap-Boost it straight off the thief!
      if (p.slapBufferTimer > 0 && dist(b.x, b.y, p.x, p.y) <= getSlapRadius(s, true) + b.radius) {
        damageEnemy(s, thief, 48, { kinetic: true, armorPierce: true, tag: 'steal_slap' });
        executeSlapBoost(s, input.aimX, input.aimY, false);
      }
    }
  } else if (b.mode === 'boss_held') {
    const boss = s.enemies.find((e) => e.id === b.holderEnemyId && e.hp > 0);
    if (!boss) {
      b.mode = 'flying';
      b.holderEnemyId = null;
    } else {
      const ang = Math.atan2(p.y - boss.y, p.x - boss.x);
      b.x = boss.x + Math.cos(ang) * (boss.radius + 16);
      b.y = boss.y + Math.sin(ang) * (boss.radius + 16);
      b.spin += dt * 24;
      b.bossHoldTimer -= dt;
      if (b.bossHoldTimer <= 0) {
        // Boss hurls Hostile Crimson Blade straight at player!
        const spd = 450;
        b.mode = 'hostile';
        b.holderEnemyId = null;
        b.vx = Math.cos(ang) * spd;
        b.vy = Math.sin(ang) * spd;
        b.bouncesLeft = 9;
        b.launchGrace = 0.05;
        b.radius = 25;
        s.telemetry.bossHostileHurls += 1;
        const travelMs = Math.round((Math.max(120, dist(b.x, b.y, p.x, p.y) - 60) / spd) * 1000) + 750;
        s.telemetry.minHostileWindowMs =
          s.telemetry.minHostileWindowMs === null ? travelMs : Math.min(s.telemetry.minHostileWindowMs, travelMs);
        s.sfxQueue.push({ kind: 'shield_deflect' });
        addPop(s, boss.x, boss.y - 36, '⚠ 暴君掷回红刃 · 迎面反抽!', '#ff5666', true);
      }
    }
  }

  // 4. Blade vs Enemy Collisions (Flying friendly blade + Echo blades + Tether Arc + Fire Patches!)
  if (b.mode === 'flying') {
    const stats = getTierStats(b.tier);
    const dmg = stats.damage * (hasMod(s, 'bumper_forge') ? 1.18 : 1.0);
    for (const e of s.enemies) {
      if (e.hp <= 0 || b.hitCooldowns[e.id]) continue;
      if (dist(b.x, b.y, e.x, e.y) <= b.radius + e.radius) {
        // Check Wave 6 Boss Blade Catch! Catches ANY non-Parry-Counter blade when guard is up -> forces epic Boss Catch & Hurl duel!
        if (e.kind === 'blade_tyrant' && e.catchCooldown <= 0 && !b.parryCounter && !s.ablateKinetic) {
          e.catchCooldown = 5.2;
          b.mode = 'boss_held';
          b.holderEnemyId = e.id;
          b.bossHoldTimer = 0.75; // Clear 750ms crimson telegraph!
          s.telemetry.bossCatchesStarted += 1;
          if (s.telemetry.firstBossCatchAtMs === null) s.telemetry.firstBossCatchAtMs = Math.round(s.time * 1000);
          s.sfxQueue.push({ kind: 'boss_catch' });
          addPop(s, e.x, e.y - 42, '✊ 暴君夺刃蓄力!', '#ff8066', true);
          recordEvent(s, 'power_shift', 'boss_caught_blade');
          break;
        }

        // Check Magnet Thief steal (steals Tier 1-2 blade!)
        if (e.kind === 'magnet_thief' && e.catchCooldown <= 0 && b.tier <= 2 && !b.parryCounter && !s.ablateKinetic) {
          e.catchCooldown = 6.0;
          b.mode = 'stolen';
          b.holderEnemyId = e.id;
          s.sfxQueue.push({ kind: 'steal' });
          addPop(s, e.x, e.y - 24, '🧲 飞刃被吸走!', '#d294ff', true);
          recordEvent(s, 'power_shift', 'blade_stolen');
          break;
        }

        // Check Shielder deflection on low Tier 1-2 blade -> Hostile Crimson Blade (Tier 3+ or Parry-Counter shatters shield!)
        if (e.kind === 'shielder' && b.tier <= 2 && !b.parryCounter && !s.ablateKinetic) {
          const toPlayerAng = Math.atan2(p.y - e.y, p.x - e.x);
          const spd = 390;
          b.mode = 'hostile';
          b.vx = Math.cos(toPlayerAng) * spd;
          b.vy = Math.sin(toPlayerAng) * spd;
          b.bouncesLeft = 9;
          b.launchGrace = 0.08;
          b.hitCooldowns[e.id] = 0.35;
          const travelMs = Math.round((Math.max(180, dist(e.x, e.y, p.x, p.y)) / spd) * 1000);
          s.telemetry.minHostileWindowMs =
            s.telemetry.minHostileWindowMs === null ? travelMs : Math.min(s.telemetry.minHostileWindowMs, travelMs);
          s.hitstopTimer = Math.max(s.hitstopTimer, 0.042);
          s.rings.push({ x: e.x, y: e.y, radius: 14, maxRadius: 84, color: '#ff3b5c', ttl: 0.34, maxTtl: 0.34 });
          s.sfxQueue.push({ kind: 'shield_deflect' });
          addPop(s, e.x, e.y - 26, '🛡 弹反红刃 · 迎面反抽!', '#ff5666', true);
          recordEvent(s, 'power_shift', 'shield_reflected_hostile');
          break;
        }

        b.hitCooldowns[e.id] = 0.22;
        const speedNorm = Math.max(1, Math.hypot(b.vx, b.vy));
        const finalDmg = b.parryCounter ? dmg * 1.25 : dmg;
        if (b.parryCounter && e.kind === 'blade_tyrant') {
          e.stunTimer = 0.7;
          addPop(s, e.x, e.y - 44, '⚡ 破盾重创暴君!!', '#fff29c', true);
        }
        damageEnemy(s, e, finalDmg, {
          kinetic: b.tier >= 2 || b.parryCounter,
          // Wave 6 Boss heavy plate requires Tier 3+ Overdrive, Parry-Counter, Recall Skewer, or Mods to pierce!
          armorPierce: b.tier >= 3 || b.parryCounter,
          tag: b.parryCounter ? 'parry_counter' : `blade_t${b.tier}`,
          knockVx: (b.vx / speedNorm) * (130 + b.tier * 55),
          knockVy: (b.vy / speedNorm) * (130 + b.tier * 55),
        });
        b.parryCounter = false;
        s.sfxQueue.push({ kind: 'hit' });
        if (b.tier >= 3) {
          s.hitstopTimer = Math.max(s.hitstopTimer, 0.022);
        }
      }
    }
  }

  // Tether Arc Mod: high-voltage wire between Player & Flying Blade!
  if (hasMod(s, 'tether_arc') && (b.mode === 'flying' || b.mode === 'recalling') && !s.ablateKinetic) {
    const dps = 38 + b.tier * 22;
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      if (pointToSegDist(e.x, e.y, p.x, p.y, b.x, b.y) <= e.radius + 9) {
        damageEnemy(s, e, dps * dt, { kinetic: true, armorPierce: true, silentHit: true, tag: 'tether_arc' });
      }
    }
  }

  // Fire Patches (Overdrive Nova)
  for (const fp of s.firePatches) {
    for (const e of s.enemies) {
      if (e.hp > 0 && dist(fp.x, fp.y, e.x, e.y) <= fp.radius + e.radius) {
        damageEnemy(s, e, 48 * dt, { kinetic: true, armorPierce: true, silentHit: true, tag: 'nova_fire' });
      }
    }
  }

  // Echo Blades (Prism Split)
  const keptEchoes: typeof s.echoBlades = [];
  for (const eb of s.echoBlades) {
    eb.ttl -= dt;
    if (eb.ttl <= 0) continue;
    eb.x += eb.vx * dt;
    eb.y += eb.vy * dt;
    eb.spin += dt * 22;
    if (eb.x - eb.radius < 14 || eb.x + eb.radius > ARENA_W - 14) eb.vx = -eb.vx;
    if (eb.y - eb.radius < 14 || eb.y + eb.radius > ARENA_H - 14) eb.vy = -eb.vy;
    for (const key of Object.keys(eb.hitCooldowns)) {
      const id = Number(key);
      eb.hitCooldowns[id] = (eb.hitCooldowns[id] ?? 0) - dt;
      if ((eb.hitCooldowns[id] ?? 0) <= 0) delete eb.hitCooldowns[id];
    }
    for (const e of s.enemies) {
      if (e.hp > 0 && !eb.hitCooldowns[e.id] && dist(eb.x, eb.y, e.x, e.y) <= eb.radius + e.radius) {
        eb.hitCooldowns[e.id] = 0.25;
        damageEnemy(s, e, eb.damage, { kinetic: true, armorPierce: true, tag: 'echo_blade' });
      }
    }
    keptEchoes.push(eb);
  }
  s.echoBlades = keptEchoes;

  // 5. Move Enemies & Player Contact Damage
  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);
    if (e.catchCooldown > 0) e.catchCooldown = Math.max(0, e.catchCooldown - dt);

    const targetX = e.kind === 'magnet_thief' && b.mode === 'flying' && e.catchCooldown <= 0 ? b.x : p.x;
    const targetY = e.kind === 'magnet_thief' && b.mode === 'flying' && e.catchCooldown <= 0 ? b.y : p.y;
    const dx = targetX - e.x;
    const dy = targetY - e.y;
    const d = Math.max(1, Math.hypot(dx, dy));
    e.facing = Math.atan2(p.y - e.y, p.x - e.x);

    if (e.stunTimer <= 0) {
      const spd = e.kind === 'blade_tyrant' && b.mode === 'boss_held' ? e.speed * 0.25 : e.speed;
      e.vx += ((dx / d) * spd - e.vx) * Math.min(1, dt * 6);
      e.vy += ((dy / d) * spd - e.vy) * Math.min(1, dt * 6);
    } else {
      e.vx *= Math.max(0, 1 - dt * 5);
      e.vy *= Math.max(0, 1 - dt * 5);
    }
    e.x = clamp(e.x + e.vx * dt, e.radius + 16, ARENA_W - e.radius - 16);
    e.y = clamp(e.y + e.vy * dt, e.radius + 16, ARENA_H - e.radius - 16);

    const dPlayer = dist(e.x, e.y, p.x, p.y);
    const threatRatio = clamp(1 - (dPlayer - (p.radius + e.radius)) / 240, 0, 1);
    if (threatRatio > s.telemetry.minEnemyDistRatio) {
      s.telemetry.minEnemyDistRatio = threatRatio;
    }
    if (dPlayer <= p.radius + e.radius - 2) {
      hurtPlayer(s, e.x, e.y);
    }
  }
  s.enemies = s.enemies.filter((e) => e.hp > 0);

  // 6. Check wave clear / campaign victory!
  if (s.phase === 'wave' && s.spawnQueue.length === 0 && s.enemies.length === 0) {
    if (s.waveIndex >= s.totalWaves) {
      s.phase = 'won';
      addPop(s, ARENA_W * 0.5, ARENA_H * 0.45, '🏆 夺刃暴君已斩落！全 6 波制霸！', '#ffe066', true);
      recordEvent(s, 'climax', 'campaign_won');
    } else {
      // 14 Cores total across Waves 1-5 (4 + 2 + 3 + 2 + 3 = 14):
      // Wave 1 grants 4 Cores immediately so the player ALWAYS makes a real Mod-vs-Repair build choice before Wave 2!
      const WAVE_CORE_REWARDS = [4, 2, 3, 2, 3];
      const reward = WAVE_CORE_REWARDS[s.waveIndex - 1] ?? 3;
      s.cores += reward;
      s.totalCoresEarned += reward;
      s.phase = 'shop';
      recordEvent(s, 'power_shift', `wave_${s.waveIndex}_cleared`);
    }
  }
}

export function applySlapbladeAction(state: SlapbladeState, action: SlapbladeAction): SlapbladeState {
  const s: SlapbladeState = {
    ...state,
    player: { ...state.player },
    installedMods: [...state.installedMods],
    blade: {
      ...state.blade,
      hitCooldowns: { ...state.blade.hitCooldowns },
      trail: state.blade.trail.map((t) => ({ ...t })),
    },
    echoBlades: state.echoBlades.map((e) => ({ ...e, hitCooldowns: { ...e.hitCooldowns } })),
    bumpers: state.bumpers.map((b) => ({ ...b })),
    firePatches: state.firePatches.map((f) => ({ ...f })),
    enemies: state.enemies.map((e) => ({ ...e })),
    spawnQueue: state.spawnQueue.map((q) => ({ ...q })),
    rings: state.rings.map((r) => ({ ...r })),
    pops: state.pops.map((p) => ({ ...p })),
    telemetry: state.telemetry,
    sfxQueue: [],
  };

  switch (action.kind) {
    case 'tick':
      stepSlapblade(s, action.input, action.dt ?? FIXED_DT);
      return s;

    case 'buy_mod': {
      if (s.phase !== 'shop') return s;
      const spec = MOD_SPECS[action.mod];
      if (!spec || s.installedMods.includes(action.mod) || s.cores < spec.cost) return s;
      s.cores -= spec.cost;
      s.totalCoresSpent += spec.cost;
      s.installedMods.push(action.mod);
      s.sfxQueue.push({ kind: 'shop' });
      recordEvent(s, 'power_shift', `buy_${action.mod}`);
      return s;
    }

    case 'repair_hp': {
      if (s.phase !== 'shop' || s.cores < 2 || s.player.hp >= s.player.maxHp) return s;
      s.cores -= 2;
      s.totalCoresSpent += 2;
      s.player.hp = Math.min(s.player.maxHp, s.player.hp + 2);
      s.sfxQueue.push({ kind: 'shop' });
      recordEvent(s, 'power_shift', 'repair_hp');
      return s;
    }

    case 'next_wave': {
      if (s.phase !== 'shop') return s;
      loadWave(s, s.waveIndex + 1);
      return s;
    }
  }
}
