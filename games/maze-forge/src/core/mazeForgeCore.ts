/**
 * 《折路熔阵》(Maze Forge) — Pure Deterministic Core (DOM-free / Node-free)
 *
 * A true spatial maze-building + recursive synergy Tower Defense:
 *  - Dynamic BFS shortest-path mazing (walls & towers bend paths live; walls upgrade directly into towers).
 *  - 4 orthogonal towers × 2 morphological Lv.2 branches (Oil River Wildfire / Gravity Tar / Ricochet Prism Rail /
 *    Thermal Rail / Cluster Mortar / Inferno Chain / Storm Relay Tesla / Amp Vulnerable Tesla).
 *  - Active agency: Early Wave Call bounty + Q Sunflare Ignition Strike.
 *  - 8 escalating waves including Splitters, Armored Wardens, Wave 5 Wallbreaker, and Wave 8 Iron Leviathan Boss.
 */
import {
  buildBlockedGrid,
  computeDistanceField,
  idxOf,
  inBounds,
  previewPlacement,
} from './pathfinding';
import {
  FIXED_DT,
  GRID_COLS,
  GRID_ROWS,
  STRUCTURE_SPECS,
  type EnemyEntity,
  type EnemyKind,
  type MazeForgeAction,
  type MazeForgeState,
  type MazeTelemetry,
  type StructureKind,
  type TargetingMode,
  type TileTerrain,
  type TowerBranch,
  type TowerEntity,
} from './types';

function nextRand(seed: number): [number, number] {
  const s = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s >>> 0];
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

function pointToSegDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const l2 = vx * vx + vy * vy;
  if (l2 <= 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2));
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

export function createDefaultMap(): {
  terrain: TileTerrain[];
  spawns: Array<{ col: number; row: number }>;
  core: { col: number; row: number };
} {
  const terrain = new Array<TileTerrain>(GRID_COLS * GRID_ROWS).fill('empty');
  const spawns = [
    { col: 0, row: 2 },
    { col: 0, row: 7 },
  ];
  const core = { col: 14, row: 5 };
  for (const s of spawns) terrain[idxOf(s.col, s.row)] = 'spawn';
  terrain[idxOf(core.col, core.row)] = 'core';

  // Natural tactical rock pillars (create natural chokepoint anchors without forcing 1 single path)
  const rocks: Array<[number, number]> = [
    [4, 4],
    [4, 5],
    [9, 2],
    [9, 7],
  ];
  for (const [c, r] of rocks) terrain[idxOf(c, r)] = 'rock';

  // Runic Amplifier Braziers: projectiles/beams/oil crossing these tiles get +40% blazing boost!
  const braziers: Array<[number, number]> = [
    [6, 4],
    [11, 5],
  ];
  for (const [c, r] of braziers) terrain[idxOf(c, r)] = 'brazier';

  return { terrain, spawns, core };
}

function emptyTelemetry(baselinePath: number): MazeTelemetry {
  return {
    totalKills: 0,
    synergyKills: 0,
    rawChipKills: 0,
    oilIgnitionChains: 0,
    maxSingleChain: 0,
    maxPathLength: baselinePath,
    baselinePathLength: baselinePath,
    prismRicochetHits: 0,
    railMultiPierceShots: 0,
    earlyWaveCalls: 0,
    sunflareUses: 0,
    bossSpawned: 0,
    bossTelegraphsStarted: 0,
    bossTelegraphsCompleted: 0,
    minTelegraphMs: null,
    firstSynergyAtMs: null,
    firstBossTelegraphAtMs: null,
    climaxSamples: [],
    events: [],
  };
}

export function createMazeForgeState(
  seed = 101,
  options?: { ablateSynergies?: boolean },
): MazeForgeState {
  const { terrain, spawns, core } = createDefaultMap();
  const blocked = buildBlockedGrid(terrain, []);
  const distField = computeDistanceField(core, blocked);
  const basePath =
    spawns.reduce((acc, s) => acc + (distField[idxOf(s.col, s.row)] ?? 0), 0) / spawns.length;

  return {
    phase: 'build',
    seed,
    rng: seed >>> 0,
    time: 0,
    stepIndex: 0,
    hitstopTimer: 0,
    gold: 110, // Tight opening budget: exact 2-3 walls + 2 starter towers for all 3 archetypes!
    totalGoldEarned: 110,
    lives: 15,
    maxLives: 15,
    waveIndex: 0,
    totalWaves: 8,
    waveTotalEnemies: 0,
    wildfireFlash: 0,
    sunflareCharge: 55,
    selectedTool: 'wall',
    selectedTowerId: null,
    ablateSynergies: Boolean(options?.ablateSynergies),
    nextEntityId: 1,
    terrain,
    distField,
    spawns,
    core,
    spawnQueue: [],
    towers: [],
    puddles: [],
    enemies: [],
    shells: [],
    pendingIgnitions: [],
    beams: [],
    rings: [],
    pops: [],
    telemetry: emptyTelemetry(basePath),
    sfxQueue: [],
  };
}

function recordEvent(
  s: MazeForgeState,
  tier: MazeTelemetry['events'][number]['tier'],
  tag: string,
): void {
  if (s.telemetry.events.length < 3600) {
    s.telemetry.events.push({ tier, atMs: Math.round(s.time * 1000), stepIndex: s.stepIndex, tag });
  }
}

function addPop(s: MazeForgeState, x: number, y: number, text: string, color: string, big = false): void {
  if (s.pops.length > 28) s.pops.shift();
  s.pops.push({ x, y, text, color, ttl: big ? 1.1 : 0.72, maxTtl: big ? 1.1 : 0.72, big });
}

function buildWaveEntries(waveNum: number): Array<{ kind: EnemyKind; spawnIdx: number; delay: number; waveNum: number }> {
  const out: Array<{ kind: EnemyKind; spawnIdx: number; delay: number; waveNum: number }> = [];
  const push = (kind: EnemyKind, count: number, gap: number, startDelay: number, spawnMode: 'alt' | 0 | 1 = 'alt') => {
    for (let i = 0; i < count; i++) {
      const spawnIdx = spawnMode === 'alt' ? i % 2 : spawnMode;
      out.push({ kind, spawnIdx, delay: startDelay + i * gap, waveNum });
    }
  };

  switch (waveNum) {
    case 1:
      push('grunt', 12, 0.72, 0.2, 0);
      break;
    case 2:
      push('grunt', 8, 0.62, 0.2, 0);
      push('runner', 12, 0.48, 2.2, 'alt');
      break;
    case 3:
      push('armored', 7, 1.05, 0.2, 'alt');
      push('grunt', 12, 0.55, 1.4, 'alt');
      break;
    case 4:
      push('splitter', 8, 1.05, 0.2, 'alt');
      push('runner', 10, 0.45, 2.5, 'alt');
      break;
    case 5:
      // Signature Mini-Boss Wave: Wallbreaker!
      push('wallbreaker', 1, 1.0, 0.5, 0);
      push('armored', 8, 0.95, 1.5, 'alt');
      push('grunt', 14, 0.46, 2.2, 'alt');
      break;
    case 6:
      push('runner', 16, 0.38, 0.2, 'alt');
      push('splitter', 10, 0.85, 1.2, 'alt');
      push('armored', 8, 0.9, 3.0, 'alt');
      break;
    case 7:
      push('wallbreaker', 2, 3.2, 0.4, 'alt');
      push('splitter', 12, 0.75, 1.2, 'alt');
      push('armored', 12, 0.75, 2.0, 'alt');
      break;
    case 8:
    default:
      // Final Boss Wave: Iron Leviathan + Escorts!
      push('leviathan', 1, 1.0, 0.6, 0);
      push('armored', 10, 0.85, 1.8, 'alt');
      push('splitter', 10, 0.8, 3.0, 'alt');
      push('runner', 14, 0.36, 5.5, 'alt');
      break;
  }

  out.sort((a, b) => a.delay - b.delay);
  // Convert absolute wave offsets into incremental queue deltas
  let prev = 0;
  return out.map((e) => {
    const delta = Math.max(0.05, e.delay - prev);
    prev = e.delay;
    return { ...e, delay: delta };
  });
}

function spawnEnemy(s: MazeForgeState, kind: EnemyKind, spawnIdx: number, waveNum: number, at?: { x: number; y: number }): void {
  const sp = s.spawns[spawnIdx % s.spawns.length]!;
  const x = at ? at.x : sp.col + 0.5;
  const y = at ? at.y : sp.row + 0.5;
  const scale = 1 + (waveNum - 1) * 0.25 + Math.max(0, waveNum - 4) * 0.14;

  const specs: Record<
    EnemyKind,
    { hp: number; armor: number; speed: number; radius: number; reward: number; coreDmg: number }
  > = {
    grunt: { hp: 70 * scale, armor: 0, speed: 1.56, radius: 0.27, reward: 2, coreDmg: 1 },
    runner: { hp: 48 * scale, armor: 0, speed: 2.52, radius: 0.22, reward: 2, coreDmg: 1 },
    armored: { hp: 186 * scale, armor: 0.58, speed: 1.12, radius: 0.33, reward: 4, coreDmg: 2 },
    splitter: { hp: 128 * scale, armor: 0.15, speed: 1.36, radius: 0.32, reward: 4, coreDmg: 2 },
    minisplit: { hp: 30 * scale, armor: 0, speed: 2.25, radius: 0.17, reward: 0, coreDmg: 1 },
    wallbreaker: { hp: 860 * scale, armor: 0.4, speed: 0.94, radius: 0.42, reward: 16, coreDmg: 4 },
    leviathan: { hp: 2450 * scale, armor: 0.45, speed: 0.78, radius: 0.48, reward: 30, coreDmg: 10 },
  };
  const cfg = specs[kind];
  const hp = Math.round(cfg.hp);
  s.enemies.push({
    id: s.nextEntityId++,
    kind,
    x,
    y,
    hp,
    maxHp: hp,
    armor: cfg.armor,
    speed: cfg.speed,
    radius: cfg.radius,
    reward: cfg.reward,
    coreDamage: cfg.coreDmg,
    oiledTimer: 0,
    burnTimer: 0,
    slowTimer: 0,
    vulnerableTimer: 0,
    hitFlash: 0,
    abilityCooldown: kind === 'wallbreaker' ? 3.2 : kind === 'leviathan' ? 3.8 : 99,
    telegraphTimer: 0,
    telegraphTargetTowerId: null,
    summonCooldown: kind === 'leviathan' ? 4.2 : 99,
  });
  if (kind === 'wallbreaker' || kind === 'leviathan') {
    s.telemetry.bossSpawned += 1;
  }
}

function recalcPaths(s: MazeForgeState): void {
  const blocked = buildBlockedGrid(s.terrain, s.towers);
  s.distField = computeDistanceField(s.core, blocked);
  const meanLen =
    s.spawns.reduce((acc, sp) => acc + (s.distField[idxOf(sp.col, sp.row)] ?? 0), 0) / s.spawns.length;
  if (Number.isFinite(meanLen)) {
    s.telemetry.maxPathLength = Math.max(s.telemetry.maxPathLength, meanLen);
  }
}

function addPuddle(
  s: MazeForgeState,
  col: number,
  row: number,
  volatile: boolean,
  gravity: boolean,
): void {
  if (!inBounds(col, row)) return;
  const existing = s.puddles.find((p) => p.col === col && p.row === row);
  if (existing) {
    existing.ttl = Math.max(existing.ttl, 5.2);
    existing.maxTtl = 5.2;
    existing.volatile = existing.volatile || volatile;
    existing.gravity = existing.gravity || gravity;
    return;
  }
  s.puddles.push({
    col,
    row,
    ttl: 5.2,
    maxTtl: 5.2,
    volatile,
    gravity,
    pullCooldown: 0.7,
    ignitedFlash: 0,
  });
}

function damageEnemy(
  s: MazeForgeState,
  enemy: EnemyEntity,
  rawDamage: number,
  options: {
    armorPierce?: boolean;
    synergy?: boolean;
    sourceTowerId?: number;
    infernoDeath?: boolean;
    silentHit?: boolean;
    tag: string;
  },
): number {
  if (enemy.hp <= 0) return 0;
  let dmg = rawDamage;
  if (!options.armorPierce && enemy.armor > 0) {
    dmg *= 1 - enemy.armor;
  }
  if (!s.ablateSynergies && enemy.vulnerableTimer > 0) {
    dmg *= 1.6;
  }
  const dealt = Math.min(enemy.hp, dmg);
  enemy.hp -= dmg;
  enemy.hitFlash = 0.12;

  if (options.sourceTowerId) {
    const tw = s.towers.find((t) => t.id === options.sourceTowerId);
    if (tw) tw.totalDamage += dealt;
  }

  if (enemy.hp <= 0) {
    s.telemetry.totalKills += 1;
    if (options.synergy) {
      s.telemetry.synergyKills += 1;
      if (s.telemetry.firstSynergyAtMs === null) {
        s.telemetry.firstSynergyAtMs = Math.round(s.time * 1000);
      }
    } else {
      s.telemetry.rawChipKills += 1;
    }

    if (options.sourceTowerId) {
      const tw = s.towers.find((t) => t.id === options.sourceTowerId);
      if (tw) {
        tw.kills += 1;
        // Tesla kill overcharges adjacent towers' reload speed!
        if (!s.ablateSynergies && tw.kind === 'tesla') {
          for (const ally of s.towers) {
            if (ally.id !== tw.id && dist(tw.col, tw.row, ally.col, ally.row) <= 1.6) {
              ally.cooldown = Math.max(0.05, ally.cooldown - 0.3);
            }
          }
        }
      }
    }

    s.gold += enemy.reward;
    s.totalGoldEarned += enemy.reward;
    s.sunflareCharge = Math.min(100, s.sunflareCharge + (enemy.kind === 'minisplit' ? 0.8 : 2.3));
    recordEvent(
      s,
      enemy.kind === 'leviathan' || enemy.kind === 'wallbreaker' ? 'climax' : 'state_impact',
      `kill_${options.tag}`,
    );

    // Splitter spawns 3 fast minisplits right inside the maze!
    if (enemy.kind === 'splitter') {
      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI * 2;
        spawnEnemy(s, 'minisplit', 0, Math.max(1, s.waveIndex), {
          x: Math.max(0.3, Math.min(GRID_COLS - 0.3, enemy.x + Math.cos(ang) * 0.24)),
          y: Math.max(0.3, Math.min(GRID_ROWS - 0.3, enemy.y + Math.sin(ang) * 0.24)),
        });
      }
    }

    // Inferno Mortar: burning/oiled deaths explode and toss burning oil onto neighbors!
    if (!s.ablateSynergies && (options.infernoDeath || (enemy.burnTimer > 0 && enemy.oiledTimer > 0))) {
      s.rings.push({ x: enemy.x, y: enemy.y, radius: 0.2, maxRadius: 1.45, kind: 'oil_boom', ttl: 0.28, maxTtl: 0.28 });
      const ec = Math.floor(enemy.x);
      const er = Math.floor(enemy.y);
      addPuddle(s, ec, er, true, false);
      for (const other of s.enemies) {
        if (other.hp > 0 && other.id !== enemy.id && dist(enemy.x, enemy.y, other.x, other.y) <= 1.45) {
          other.oiledTimer = Math.max(other.oiledTimer, 3.5);
          damageEnemy(s, other, 26, { armorPierce: true, synergy: true, tag: 'inferno_death_splash' });
        }
      }
    }
  } else if (!options.silentHit) {
    recordEvent(s, 'micro_success', `hit_${options.tag}`);
  }
  return dealt;
}

/**
 * Trigger a staggered domino OIL WILDFIRE CASCADE across connected Oil Puddles & nearby OILED enemies!
 * Directly delivers our 3-Second Money-Shot (burst ratio >= 3.5x, cascade depth >= 3)!
 */
function triggerOilIgnition(
  s: MazeForgeState,
  originX: number,
  originY: number,
  baseDamage: number,
  inferno: boolean,
  sourceTowerId: number,
): void {
  if (s.ablateSynergies) return;

  const visitedTiles = new Set<string>();
  const queue: Array<{ col: number; row: number; step: number }> = [];
  const startCol = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(originX)));
  const startRow = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(originY)));

  // Seed with nearby Oil Puddles + any OILED enemies around origin
  const seedKey = `${startCol},${startRow}`;
  const hasOriginPuddle = s.puddles.some((p) => dist(p.col + 0.5, p.row + 0.5, originX, originY) <= 1.35);
  const oiledOriginEnemies = s.enemies.filter((e) => e.hp > 0 && e.oiledTimer > 0 && dist(e.x, e.y, originX, originY) <= 1.65);

  if (!hasOriginPuddle && oiledOriginEnemies.length === 0) return;

  if (hasOriginPuddle) {
    for (const p of s.puddles) {
      if (dist(p.col + 0.5, p.row + 0.5, originX, originY) <= 1.35) {
        const key = `${p.col},${p.row}`;
        if (!visitedTiles.has(key)) {
          visitedTiles.add(key);
          queue.push({ col: p.col, row: p.row, step: 1 });
        }
      }
    }
  } else {
    visitedTiles.add(seedKey);
    queue.push({ col: startCol, row: startRow, step: 1 });
  }

  // BFS flood through connected Oil Puddles (Volatile Oil Rivers bridge diagonally too!)
  const chainTiles: Array<{ col: number; row: number; step: number }> = [];
  while (queue.length > 0 && chainTiles.length < 14) {
    const cur = queue.shift()!;
    chainTiles.push(cur);
    const curPuddle = s.puddles.find((p) => p.col === cur.col && p.row === cur.row);
    const reach = curPuddle?.volatile ? 1.55 : 1.1;

    for (const p of s.puddles) {
      const key = `${p.col},${p.row}`;
      if (visitedTiles.has(key)) continue;
      if (dist(cur.col, cur.row, p.col, p.row) <= reach) {
        visitedTiles.add(key);
        queue.push({ col: p.col, row: p.row, step: cur.step + 1 });
      }
    }
    // Also chain onto adjacent OILED enemies so clusters ignite like dominoes even between puddles!
    for (const e of s.enemies) {
      if (e.hp <= 0 || e.oiledTimer <= 0) continue;
      const ec = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(e.x)));
      const er = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(e.y)));
      const key = `${ec},${er}`;
      if (!visitedTiles.has(key) && dist(cur.col + 0.5, cur.row + 0.5, e.x, e.y) <= 1.65) {
        visitedTiles.add(key);
        queue.push({ col: ec, row: er, step: cur.step + 1 });
      }
    }
  }

  if (chainTiles.length === 0) return;

  s.telemetry.oilIgnitionChains += 1;
  s.telemetry.maxSingleChain = Math.max(s.telemetry.maxSingleChain, chainTiles.length);
  if (chainTiles.length >= 3) {
    s.hitstopTimer = Math.max(s.hitstopTimer, 0.055);
    s.wildfireFlash = Math.min(1, 0.45 + chainTiles.length * 0.12);
  }

  let estimatedClimaxDamage = 0;
  chainTiles.forEach((tile, idx) => {
    const mult = 1 + idx * 0.22;
    const isBrazier = s.terrain[idxOf(tile.col, tile.row)] === 'brazier';
    const blastDmg = baseDamage * mult * (isBrazier ? 1.4 : 1.0);
    estimatedClimaxDamage += blastDmg;
    s.pendingIgnitions.push({
      col: tile.col,
      row: tile.row,
      x: tile.col + 0.5,
      y: tile.row + 0.5,
      delay: 0.02 + idx * 0.055,
      damage: blastDmg,
      radius: 1.38,
      chainStep: idx + 1,
      inferno,
      sourceTowerId,
    });
  });

  if (s.telemetry.climaxSamples.length < 40) {
    s.telemetry.climaxSamples.push({
      id: 'oil-wildfire-domino',
      baselineOutput: 24,
      climaxOutput: Math.round(estimatedClimaxDamage),
      cascadeDepth: chainTiles.length,
      setupCount: Math.max(1, oiledOriginEnemies.length + (hasOriginPuddle ? 1 : 0)),
    });
  }
}

function distToCore(s: MazeForgeState, e: EnemyEntity): number {
  const ec = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(e.x)));
  const er = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(e.y)));
  return s.distField[idxOf(ec, er)] ?? 99;
}

function targetPriorityBonus(s: MazeForgeState, e: EnemyEntity, mode: TargetingMode): number {
  if (mode === 'strong') {
    return e.hp / 100 + (e.kind === 'leviathan' ? 40 : e.kind === 'wallbreaker' ? 25 : e.armor >= 0.35 ? 6 : 0);
  }
  if (mode === 'oiled') {
    return (e.oiledTimer > 0 ? 12 : 0) + (e.slowTimer > 0 ? 5 : 0) + Math.max(0, 30 - distToCore(s, e)) * 0.15;
  }
  // Default 'first': enemies closest to core get a crisp tie-breaker bonus
  return Math.max(0, 35 - distToCore(s, e)) * 0.12;
}

function fireRailTower(s: MazeForgeState, tower: TowerEntity): void {
  const spec = STRUCTURE_SPECS.rail;
  const tx = tower.col + 0.5;
  const ty = tower.row + 0.5;
  const inRange = s.enemies.filter((e) => e.hp > 0 && dist(tx, ty, e.x, e.y) <= spec.rangeTiles);
  if (inRange.length === 0) return;

  // Smart corridor targeting combined with tower targeting priority!
  let bestTarget = inRange[0]!;
  let bestLineScore = -1;
  for (const cand of inRange) {
    const d = Math.max(0.01, dist(tx, ty, cand.x, cand.y));
    const dx = (cand.x - tx) / d;
    const dy = (cand.y - ty) / d;
    const ex = tx + dx * 12;
    const ey = ty + dy * 12;
    let score = tower.targeting === 'first' ? 0 : targetPriorityBonus(s, cand, tower.targeting) * 0.65;
    for (const e of s.enemies) {
      if (e.hp > 0 && pointToSegDist(e.x, e.y, tx, ty, ex, ey) <= e.radius + 0.34) {
        score += 1 + (e.kind === 'armored' || e.kind === 'leviathan' ? 0.6 : 0);
      }
    }
    if (score > bestLineScore) {
      bestLineScore = score;
      bestTarget = cand;
    }
  }

  let dirX = bestTarget.x - tx;
  let dirY = bestTarget.y - ty;
  const len = Math.max(0.001, Math.hypot(dirX, dirY));
  dirX /= len;
  dirY /= len;
  tower.angle = Math.atan2(dirY, dirX);
  tower.fireFlash = 0.24;
  tower.recoil = 1;

  const maxBounces = !s.ablateSynergies && tower.branch === 'prism_rail' ? 3 : 0;
  const isThermal = !s.ablateSynergies && tower.branch === 'thermal_rail';
  const points: Array<{ x: number; y: number }> = [{ x: tx, y: ty }];

  let curX = tx;
  let curY = ty;
  let remDist = maxBounces > 0 ? 18 : 11;
  let bounces = 0;
  let brazierBoost = false;
  const hitIds = new Set<number>();
  let totalDealt = 0;
  let ricochetHits = 0;

  // March ray in crisp 0.15-tile steps for exact wall/tower prism reflection!
  const stepSize = 0.15;
  while (remDist > 0) {
    const nextX = curX + dirX * stepSize;
    const nextY = curY + dirY * stepSize;
    remDist -= stepSize;

    // Check arena boundary reflection
    let hitXWall = nextX <= 0.1 || nextX >= GRID_COLS - 0.1;
    let hitYWall = nextY <= 0.1 || nextY >= GRID_ROWS - 0.1;

    // Check solid structure / rock reflection (skip own tile)
    const nc = Math.floor(nextX);
    const nr = Math.floor(nextY);
    if (!hitXWall && !hitYWall && inBounds(nc, nr) && !(nc === tower.col && nr === tower.row)) {
      const terrainAt = s.terrain[idxOf(nc, nr)];
      if (terrainAt === 'brazier') brazierBoost = true;
      const isSolid =
        terrainAt === 'rock' ||
        (maxBounces > 0 && s.towers.some((tw) => tw.col === nc && tw.row === nr && tw.id !== tower.id));
      if (isSolid) {
        const prevC = Math.floor(curX);
        const prevR = Math.floor(curY);
        if (prevC !== nc) hitXWall = true;
        if (prevR !== nr) hitYWall = true;
        if (!hitXWall && !hitYWall) hitXWall = true;
      }
    }

    if (hitXWall || hitYWall) {
      points.push({ x: curX, y: curY });
      if (bounces < maxBounces) {
        if (hitXWall) dirX = -dirX;
        if (hitYWall) dirY = -dirY;
        bounces += 1;
        hitIds.clear(); // Bounced beam can strike the corridor again on return pass!
        continue;
      } else {
        break;
      }
    }

    curX = nextX;
    curY = nextY;

    // Check enemies hit along this step
    for (const e of s.enemies) {
      if (e.hp <= 0 || hitIds.has(e.id)) continue;
      if (dist(curX, curY, e.x, e.y) <= e.radius + 0.28) {
        hitIds.add(e.id);
        const pierceIndex = hitIds.size - 1;
        const ramp = s.ablateSynergies ? 1.0 : 1 + pierceIndex * 0.4 + bounces * 0.45;
        const dmg = (isThermal ? 44 : 36) * ramp * (brazierBoost ? 1.4 : 1.0);
        const isSynergy = !s.ablateSynergies && (pierceIndex >= 1 || bounces >= 1 || isThermal || brazierBoost);
        totalDealt += damageEnemy(s, e, dmg, {
          armorPierce: isThermal || pierceIndex >= 1 || bounces >= 1,
          synergy: isSynergy,
          sourceTowerId: tower.id,
          tag: bounces > 0 ? 'prism_ricochet' : 'rail_pierce',
        });
        if (bounces > 0) ricochetHits += 1;
        if ((isThermal || brazierBoost) && e.oiledTimer > 0) {
          triggerOilIgnition(s, e.x, e.y, 34, false, tower.id);
        }
      }
    }

    // Thermal rail ignites Oil Puddles directly!
    if (isThermal) {
      const puddle = s.puddles.find((p) => p.col === nc && p.row === nr);
      if (puddle) triggerOilIgnition(s, curX, curY, 32, false, tower.id);
    }
  }
  points.push({ x: curX, y: curY });

  if (hitIds.size >= 2 || ricochetHits > 0) {
    s.telemetry.railMultiPierceShots += 1;
    s.telemetry.prismRicochetHits += ricochetHits;
    if (s.telemetry.climaxSamples.length < 40 && totalDealt >= 75) {
      s.telemetry.climaxSamples.push({
        id: bounces > 0 ? 'prism-corridor-ricochet' : 'rail-corridor-pierce',
        baselineOutput: 26,
        climaxOutput: Math.round(totalDealt),
        cascadeDepth: Math.max(2, hitIds.size + ricochetHits),
        setupCount: Math.max(1, bounces + 1),
      });
    }
    if (bounces > 0 && ricochetHits >= 2) {
      addPop(s, curX, curY - 0.4, `⚡ ${bounces}次折射贯杀！`, '#6ef4ff', true);
    }
  }

  s.beams.push({
    points,
    color: isThermal ? 'thermal' : maxBounces > 0 ? 'prism' : 'rail',
    width: isThermal || maxBounces > 0 ? 4.8 : 3.6,
    ttl: 0.3,
    maxTtl: 0.3,
  });
  s.sfxQueue.push({ kind: maxBounces > 0 ? 'prism' : 'rail' });
}

function fireTarTower(s: MazeForgeState, tower: TowerEntity): void {
  const spec = STRUCTURE_SPECS.tar;
  const tx = tower.col + 0.5;
  const ty = tower.row + 0.5;
  const targets = s.enemies
    .filter((e) => e.hp > 0 && dist(tx, ty, e.x, e.y) <= spec.rangeTiles)
    .sort((a, b) => {
      if (tower.targeting === 'strong') {
        return targetPriorityBonus(s, b, 'strong') - targetPriorityBonus(s, a, 'strong');
      }
      if (tower.targeting === 'oiled') {
        // For Tar in oiled mode: prioritize refreshing un-oiled fast targets first
        const aScore = (a.oiledTimer <= 0.6 ? 10 : 0) + a.speed;
        const bScore = (b.oiledTimer <= 0.6 ? 10 : 0) + b.speed;
        return bScore - aScore;
      }
      // Default 'first': prefer fastest / un-oiled enemies!
      const aScore = (a.oiledTimer <= 0 ? 2 : 0) + a.speed;
      const bScore = (b.oiledTimer <= 0 ? 2 : 0) + b.speed;
      return bScore - aScore;
    });
  if (targets.length === 0) return;

  const target = targets[0]!;
  tower.angle = Math.atan2(target.y - ty, target.x - tx);
  tower.fireFlash = 0.22;
  tower.recoil = 0.8;

  const tc = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(target.x)));
  const tr = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(target.y)));
  const isVolatile = tower.branch === 'volatile_oil';
  const isGravity = tower.branch === 'gravity_tar';

  addPuddle(s, tc, tr, isVolatile, isGravity);
  // Volatile oil splashes 1 extra neighboring path tile to build Oil Rivers quickly!
  if (isVolatile) {
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nc = tc + dc;
      const nr = tr + dr;
      if (inBounds(nc, nr) && Number.isFinite(s.distField[idxOf(nc, nr)]!)) {
        if (!s.puddles.some((p) => p.col === nc && p.row === nr)) {
          addPuddle(s, nc, nr, true, false);
          break;
        }
      }
    }
  }

  for (const e of s.enemies) {
    if (e.hp > 0 && dist(tc + 0.5, tr + 0.5, e.x, e.y) <= 1.25) {
      e.oiledTimer = Math.max(e.oiledTimer, 5.0);
      e.slowTimer = Math.max(e.slowTimer, 2.8);
      damageEnemy(s, e, 6, { synergy: false, sourceTowerId: tower.id, tag: 'tar_splash' });
    }
  }
  s.sfxQueue.push({ kind: 'tar' });
}

function fireMortarTower(s: MazeForgeState, tower: TowerEntity): void {
  const spec = STRUCTURE_SPECS.mortar;
  const tx = tower.col + 0.5;
  const ty = tower.row + 0.5;
  const inRange = s.enemies.filter((e) => e.hp > 0 && dist(tx, ty, e.x, e.y) <= spec.rangeTiles);
  if (inRange.length === 0) return;

  // Prefer targeting OILED clusters combined with tower targeting priority!
  let best = inRange[0]!;
  let bestScore = -1;
  for (const e of inRange) {
    let score = tower.targeting === 'first' ? 0 : targetPriorityBonus(s, e, tower.targeting) * 0.55;
    for (const o of inRange) {
      if (dist(e.x, e.y, o.x, o.y) <= 1.4) {
        score += 1 + (o.oiledTimer > 0 ? 2.2 : 0);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }

  tower.angle = Math.atan2(best.y - ty, best.x - tx);
  tower.fireFlash = 0.26;
  tower.recoil = 1;

  const isCluster = tower.branch === 'cluster_mortar';
  const isInferno = tower.branch === 'inferno_mortar';
  // Predictive lead aiming along the enemy's BFS gradient so fast Runners don't accidentally dodge every mortar shell!
  const bc = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(best.x)));
  const br = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(best.y)));
  let leadX = best.x;
  let leadY = best.y;
  let bestD = s.distField[idxOf(bc, br)] ?? Infinity;
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const nc = bc + dc;
    const nr = br + dr;
    if (inBounds(nc, nr) && (s.distField[idxOf(nc, nr)] ?? Infinity) < bestD) {
      bestD = s.distField[idxOf(nc, nr)]!;
      const spd = best.speed * (best.slowTimer > 0 ? 0.5 : 1.0);
      leadX = Math.max(0.4, Math.min(GRID_COLS - 0.4, best.x + dc * spd * 0.28));
      leadY = Math.max(0.4, Math.min(GRID_ROWS - 0.4, best.y + dr * spd * 0.28));
    }
  }
  const targetCol = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(leadX)));
  const targetRow = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(leadY)));
  const brazierBoosted = s.terrain[idxOf(targetCol, targetRow)] === 'brazier';

  s.shells.push({
    id: s.nextEntityId++,
    ax: tx,
    ay: ty,
    tx: leadX,
    ty: leadY,
    progress: 0,
    duration: 0.34,
    damage: isInferno ? 34 : 26,
    radius: isCluster ? 1.48 : 1.3,
    cluster: isCluster,
    inferno: isInferno,
    sourceTowerId: tower.id,
    brazierBoosted,
  });
  s.sfxQueue.push({ kind: 'mortar' });
}

function fireTeslaTower(s: MazeForgeState, tower: TowerEntity): void {
  const spec = STRUCTURE_SPECS.tesla;
  const tx = tower.col + 0.5;
  const ty = tower.row + 0.5;
  const first = s.enemies
    .filter((e) => e.hp > 0 && dist(tx, ty, e.x, e.y) <= spec.rangeTiles)
    .sort((a, b) => {
      if (tower.targeting === 'strong') {
        return targetPriorityBonus(s, b, 'strong') - targetPriorityBonus(s, a, 'strong');
      }
      if (tower.targeting === 'oiled') {
        return targetPriorityBonus(s, b, 'oiled') - targetPriorityBonus(s, a, 'oiled');
      }
      const aSlow = a.slowTimer > 0 || a.oiledTimer > 0 ? 1 : 0;
      const bSlow = b.slowTimer > 0 || b.oiledTimer > 0 ? 1 : 0;
      if (aSlow !== bSlow) return bSlow - aSlow;
      return dist(tx, ty, a.x, a.y) - dist(tx, ty, b.x, b.y);
    })[0];
  if (!first) return;

  tower.angle = Math.atan2(first.y - ty, first.x - tx);
  tower.fireFlash = 0.26;
  tower.recoil = 0.6;

  const isStorm = !s.ablateSynergies && tower.branch === 'storm_tesla';
  const isAmp = !s.ablateSynergies && tower.branch === 'amp_tesla';
  const maxJumps = isStorm ? 11 : 5;
  const jumpRange = isStorm ? 3.2 : 2.3;

  const points: Array<{ x: number; y: number }> = [{ x: tx, y: ty }];
  const hitIds = new Set<number>();
  let curX = tx;
  let curY = ty;
  let nextEnemy: EnemyEntity | undefined = first;
  let totalDealt = 0;
  let synergyHits = 0;

  while (nextEnemy && hitIds.size < maxJumps) {
    hitIds.add(nextEnemy.id);
    points.push({ x: nextEnemy.x, y: nextEnemy.y });
    const slowed = !s.ablateSynergies && (nextEnemy.slowTimer > 0 || nextEnemy.oiledTimer > 0);
    const dmg = (isStorm ? 36 : 30) * (slowed ? 2.0 : 1.0);
    if (isAmp) nextEnemy.vulnerableTimer = Math.max(nextEnemy.vulnerableTimer, 4.2);
    totalDealt += damageEnemy(s, nextEnemy, dmg, {
      armorPierce: slowed || isAmp,
      synergy: slowed || isStorm || isAmp || hitIds.size >= 4,
      sourceTowerId: tower.id,
      tag: isStorm ? 'storm_tesla' : 'tesla_chain',
    });
    if (slowed || isStorm) synergyHits += 1;

    curX = nextEnemy.x;
    curY = nextEnemy.y;

    // Next jump to closest unhit enemy (or relay through another Storm Tesla tower!)
    nextEnemy = s.enemies
      .filter((e) => e.hp > 0 && !hitIds.has(e.id) && dist(curX, curY, e.x, e.y) <= jumpRange)
      .sort((a, b) => dist(curX, curY, a.x, a.y) - dist(curX, curY, b.x, b.y))[0];

    if (!nextEnemy && isStorm) {
      const relay = s.towers.find(
        (tw) => tw.kind === 'tesla' && tw.id !== tower.id && dist(curX, curY, tw.col + 0.5, tw.row + 0.5) <= 4.8,
      );
      if (relay) {
        const rx = relay.col + 0.5;
        const ry = relay.row + 0.5;
        const bridged = s.enemies
          .filter((e) => e.hp > 0 && !hitIds.has(e.id) && dist(rx, ry, e.x, e.y) <= 3.4)
          .sort((a, b) => dist(rx, ry, a.x, a.y) - dist(rx, ry, b.x, b.y))[0];
        if (bridged) {
          points.push({ x: rx, y: ry });
          nextEnemy = bridged;
        }
      }
    }
  }

  if (isAmp) {
    s.sunflareCharge = Math.min(100, s.sunflareCharge + 4.5);
  }
  if (synergyHits >= 3 && s.telemetry.climaxSamples.length < 40) {
    s.telemetry.climaxSamples.push({
      id: isStorm ? 'storm-tesla-web' : 'tesla-slow-surge',
      baselineOutput: 22,
      climaxOutput: Math.round(totalDealt),
      cascadeDepth: hitIds.size,
      setupCount: synergyHits,
    });
  }

  s.beams.push({
    points,
    color: isStorm ? 'storm' : 'tesla',
    width: isStorm ? 3.8 : 3.0,
    ttl: 0.32,
    maxTtl: 0.32,
  });
  s.sfxQueue.push({ kind: 'tesla' });
}

function stepMazeSimulation(s: MazeForgeState, dt: number): void {
  s.sfxQueue = [];
  if (s.phase === 'won' || s.phase === 'lost') return;

  if (s.hitstopTimer > 0) {
    s.hitstopTimer = Math.max(0, s.hitstopTimer - dt);
    return;
  }

  // Always decay visual FX even in build phase
  if (s.wildfireFlash > 0) s.wildfireFlash = Math.max(0, s.wildfireFlash - dt * 2.4);
  for (const tw of s.towers) {
    if (tw.recoil > 0) tw.recoil = Math.max(0, tw.recoil - dt * 6.5);
  }
  s.beams = s.beams.filter((b) => {
    b.ttl -= dt;
    return b.ttl > 0;
  });
  s.rings = s.rings.filter((r) => {
    r.ttl -= dt;
    r.radius = r.maxRadius * (1 - r.ttl / r.maxTtl);
    return r.ttl > 0;
  });
  s.pops = s.pops.filter((p) => {
    p.ttl -= dt;
    p.y -= dt * 0.65;
    return p.ttl > 0;
  });

  if (s.phase !== 'wave') return;

  s.time += dt;
  s.stepIndex += 1;

  // 1. Process spawn queue
  if (s.spawnQueue.length > 0) {
    s.spawnQueue[0]!.delay -= dt;
    while (s.spawnQueue.length > 0 && s.spawnQueue[0]!.delay <= 0) {
      const next = s.spawnQueue.shift()!;
      spawnEnemy(s, next.kind, next.spawnIdx, next.waveNum);
    }
  }

  // 2. Process Oil Puddles (slow + gravity pullback!)
  s.puddles = s.puddles.filter((p) => {
    p.ttl -= dt;
    if (p.ignitedFlash > 0) p.ignitedFlash = Math.max(0, p.ignitedFlash - dt);
    if (p.gravity) {
      p.pullCooldown -= dt;
      if (p.pullCooldown <= 0) {
        p.pullCooldown = 1.15;
        const px = p.col + 0.5;
        const py = p.row + 0.5;
        let pulled = false;
        for (const e of s.enemies) {
          if (e.hp > 0 && dist(px, py, e.x, e.y) <= 1.5) {
            e.x += (px - e.x) * 0.42;
            e.y += (py - e.y) * 0.42;
            e.oiledTimer = Math.max(e.oiledTimer, 4.0);
            e.slowTimer = Math.max(e.slowTimer, 2.2);
            pulled = true;
          }
        }
        if (pulled) {
          s.rings.push({ x: px, y: py, radius: 1.4, maxRadius: 0.2, kind: 'gravity', ttl: 0.26, maxTtl: 0.26 });
        }
      }
    }
    return p.ttl > 0;
  });

  // 3. Process staggered Oil Wildfire Domino Ignitions!
  if (s.pendingIgnitions.length > 0) {
    const ready: typeof s.pendingIgnitions = [];
    const wait: typeof s.pendingIgnitions = [];
    for (const ign of s.pendingIgnitions) {
      ign.delay -= dt;
      if (ign.delay <= 0) ready.push(ign);
      else wait.push(ign);
    }
    s.pendingIgnitions = wait;
    for (const ign of ready) {
      const puddle = s.puddles.find((p) => p.col === ign.col && p.row === ign.row);
      if (puddle) {
        puddle.ignitedFlash = 0.35;
        puddle.ttl = Math.min(puddle.ttl, 0.22); // Consumes burned oil puddle cleanly!
      }
      s.rings.push({ x: ign.x, y: ign.y, radius: 0.2, maxRadius: ign.radius, kind: 'oil_boom', ttl: 0.32, maxTtl: 0.32 });
      s.sfxQueue.push({ kind: 'oil_chain', step: ign.chainStep });
      recordEvent(s, 'climax', 'oil_wildfire_pop');

      for (const e of s.enemies) {
        if (e.hp > 0 && dist(ign.x, ign.y, e.x, e.y) <= ign.radius + e.radius) {
          e.oiledTimer = 0; // Consumes oil coating on detonation so Tar must recoat for the next cascade!
          e.burnTimer = Math.max(e.burnTimer, 3.0);
          damageEnemy(s, e, ign.damage, {
            armorPierce: true,
            synergy: true,
            sourceTowerId: ign.sourceTowerId,
            infernoDeath: ign.inferno,
            tag: 'oil_wildfire',
          });
        }
      }
      if (ign.chainStep >= 2) {
        const yStagger = ((ign.chainStep % 3) - 1) * 0.32;
        const xStagger = ign.chainStep % 2 === 0 ? -0.18 : 0.18;
        addPop(
          s,
          ign.x + xStagger,
          ign.y - 0.38 + yStagger,
          `🔥 ${ign.chainStep}连油爆！`,
          ign.chainStep >= 4 ? '#fff080' : '#ff922b',
          ign.chainStep >= 3,
        );
      }
    }
  }

  // 4. Advance Mortar shells
  const keptShells: typeof s.shells = [];
  for (const sh of s.shells) {
    sh.progress += dt / sh.duration;
    if (sh.progress >= 1) {
      const boost = sh.brazierBoosted ? 1.4 : 1.0;
      s.rings.push({ x: sh.tx, y: sh.ty, radius: 0.15, maxRadius: sh.radius, kind: 'mortar', ttl: 0.28, maxTtl: 0.28 });
      let hitOiled = s.puddles.some((p) => dist(p.col + 0.5, p.row + 0.5, sh.tx, sh.ty) <= sh.radius + 0.5);
      for (const e of s.enemies) {
        if (e.hp > 0 && dist(sh.tx, sh.ty, e.x, e.y) <= sh.radius + e.radius) {
          if (e.oiledTimer > 0) hitOiled = true;
          e.burnTimer = Math.max(e.burnTimer, 2.2);
          damageEnemy(s, e, sh.damage * boost, {
            armorPierce: sh.brazierBoosted,
            synergy: hitOiled || sh.brazierBoosted,
            sourceTowerId: sh.sourceTowerId,
            infernoDeath: sh.inferno,
            tag: 'mortar_hit',
          });
        }
      }
      if (hitOiled) {
        triggerOilIgnition(s, sh.tx, sh.ty, (sh.inferno ? 42 : 34) * boost, sh.inferno, sh.sourceTowerId);
      }
      if (sh.cluster) {
        for (let k = 0; k < 4; k++) {
          const ang = (k / 4) * Math.PI * 2 + 0.4;
          const bx = Math.max(0.5, Math.min(GRID_COLS - 0.5, sh.tx + Math.cos(ang) * 1.15));
          const by = Math.max(0.5, Math.min(GRID_ROWS - 0.5, sh.ty + Math.sin(ang) * 1.15));
          s.shells.push({
            id: s.nextEntityId++,
            ax: sh.tx,
            ay: sh.ty,
            tx: bx,
            ty: by,
            progress: 0,
            duration: 0.22,
            damage: 18,
            radius: 0.95,
            cluster: false,
            inferno: sh.inferno,
            sourceTowerId: sh.sourceTowerId,
            brazierBoosted: false,
          });
        }
      }
    } else {
      keptShells.push(sh);
    }
  }
  s.shells = keptShells;

  // 5. Tower firing loop
  for (const tw of s.towers) {
    if (tw.fireFlash > 0) tw.fireFlash = Math.max(0, tw.fireFlash - dt);
    if (tw.disruptedTimer > 0) {
      tw.disruptedTimer = Math.max(0, tw.disruptedTimer - dt);
      continue;
    }
    if (tw.kind === 'wall') continue;
    tw.cooldown -= dt;
    if (tw.cooldown <= 0) {
      const baseCd = STRUCTURE_SPECS[tw.kind].cooldown;
      const beforeShots = s.beams.length + s.shells.length + s.puddles.length;
      if (tw.kind === 'rail') fireRailTower(s, tw);
      else if (tw.kind === 'tar') fireTarTower(s, tw);
      else if (tw.kind === 'mortar') fireMortarTower(s, tw);
      else if (tw.kind === 'tesla') fireTeslaTower(s, tw);
      const fired = s.beams.length + s.shells.length + s.puddles.length !== beforeShots || tw.fireFlash >= 0.19;
      tw.cooldown = fired ? baseCd : 0.12;
    }
  }

  // 6. Move enemies along live BFS distance field + Boss telegraphed abilities
  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.oiledTimer > 0) e.oiledTimer = Math.max(0, e.oiledTimer - dt);
    if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
    if (e.vulnerableTimer > 0) e.vulnerableTimer = Math.max(0, e.vulnerableTimer - dt);
    if (e.burnTimer > 0) {
      e.burnTimer = Math.max(0, e.burnTimer - dt);
      damageEnemy(s, e, 14 * dt, { armorPierce: true, synergy: true, silentHit: true, tag: 'burn_dot' });
      if (e.hp <= 0) continue;
    }

    // Apply oil puddle slow & coating
    const ec = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(e.x)));
    const er = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(e.y)));
    const onPuddle = s.puddles.find((p) => p.col === ec && p.row === er);
    if (onPuddle) {
      e.oiledTimer = Math.max(e.oiledTimer, 3.2);
      e.slowTimer = Math.max(e.slowTimer, 1.0);
    }

    // Boss & Mini-Boss telegraphed EMP tower disruptor (900-950ms >= 350ms!)
    if (e.kind === 'wallbreaker' || e.kind === 'leviathan') {
      if (e.kind === 'leviathan') {
        e.summonCooldown -= dt;
        if (e.summonCooldown <= 0) {
          e.summonCooldown = 4.6;
          for (let k = 0; k < 3; k++) {
            spawnEnemy(s, 'runner', 0, s.waveIndex, { x: e.x, y: e.y });
          }
          addPop(s, e.x, e.y - 0.5, '利维坦释放猎手！', '#ff8066');
        }
      }
      if (e.telegraphTimer > 0) {
        e.telegraphTimer -= dt;
        if (e.telegraphTimer <= 0) {
          const targetTower = s.towers.find((tw) => tw.id === e.telegraphTargetTowerId);
          e.telegraphTargetTowerId = null;
          s.telemetry.bossTelegraphsCompleted += 1;
          if (targetTower) {
            targetTower.disruptedTimer = e.kind === 'leviathan' ? 3.8 : 3.2;
            s.rings.push({
              x: targetTower.col + 0.5,
              y: targetTower.row + 0.5,
              radius: 0.2,
              maxRadius: 1.5,
              kind: 'emp',
              ttl: 0.38,
              maxTtl: 0.38,
            });
            s.sfxQueue.push({ kind: 'emp' });
            addPop(s, targetTower.col + 0.5, targetTower.row + 0.1, '⚡ 塔座瘫痪！', '#ff5666', true);
            recordEvent(s, 'climax', 'boss_emp_disrupt');
          }
        }
      } else {
        e.abilityCooldown -= dt;
        if (e.abilityCooldown <= 0) {
          const nearTower = s.towers
            .filter((tw) => tw.kind !== 'wall' && tw.disruptedTimer <= 0 && dist(e.x, e.y, tw.col + 0.5, tw.row + 0.5) <= 3.6)
            .sort((a, b) => dist(e.x, e.y, a.col + 0.5, a.row + 0.5) - dist(e.x, e.y, b.col + 0.5, b.row + 0.5))[0];
          if (nearTower) {
            const lead = e.kind === 'leviathan' ? 0.95 : 0.9;
            e.telegraphTimer = lead;
            e.telegraphTargetTowerId = nearTower.id;
            e.abilityCooldown = e.kind === 'leviathan' ? 5.0 : 6.0;
            s.telemetry.bossTelegraphsStarted += 1;
            const leadMs = Math.round(lead * 1000);
            s.telemetry.minTelegraphMs = s.telemetry.minTelegraphMs === null ? leadMs : Math.min(s.telemetry.minTelegraphMs, leadMs);
            if (s.telemetry.firstBossTelegraphAtMs === null) {
              s.telemetry.firstBossTelegraphAtMs = Math.round(s.time * 1000);
            }
            recordEvent(s, 'power_shift', 'boss_emp_telegraph');
          } else {
            e.abilityCooldown = 0.8;
          }
        }
      }
    }

    // BFS Gradient Navigation toward Core
    const curDist = s.distField[idxOf(ec, er)] ?? Infinity;
    let bestC = ec;
    let bestR = er;
    let bestD = curDist;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nc = ec + dc;
      const nr = er + dr;
      if (!inBounds(nc, nr)) continue;
      const nd = s.distField[idxOf(nc, nr)] ?? Infinity;
      if (nd < bestD) {
        bestD = nd;
        bestC = nc;
        bestR = nr;
      }
    }

    const tx = bestC + 0.5;
    const ty = bestR + 0.5;
    const dx = tx - e.x;
    const dy = ty - e.y;
    const d = Math.hypot(dx, dy);
    const slowMult = e.slowTimer > 0 ? 0.5 : 1.0;
    const moveStep = e.speed * slowMult * dt;
    if (d > 1e-4) {
      e.x += (dx / d) * Math.min(moveStep, d + moveStep * 0.5);
      e.y += (dy / d) * Math.min(moveStep, d + moveStep * 0.5);
    }

    // Reached Hearth Core?
    if (dist(e.x, e.y, s.core.col + 0.5, s.core.row + 0.5) <= 0.45) {
      s.lives = Math.max(0, s.lives - e.coreDamage);
      e.hp = 0;
      s.rings.push({ x: s.core.col + 0.5, y: s.core.row + 0.5, radius: 0.2, maxRadius: 1.8, kind: 'core_hit', ttl: 0.35, maxTtl: 0.35 });
      s.sfxQueue.push({ kind: 'core_hit' });
      addPop(s, s.core.col + 0.5, s.core.row + 0.1, `-${e.coreDamage} 核心`, '#ff5666', true);
      recordEvent(s, 'state_impact', 'core_breached');
    }
  }
  s.enemies = s.enemies.filter((e) => e.hp > 0);

  // 7. Check loss / wave clear / victory
  if (s.lives <= 0) {
    s.phase = 'lost';
    return;
  }
  if (s.spawnQueue.length === 0 && s.enemies.length === 0 && s.pendingIgnitions.length === 0 && s.shells.length === 0) {
    if (s.waveIndex >= s.totalWaves) {
      s.phase = 'won';
      addPop(s, s.core.col - 2, s.core.row, '🏆 全 8 波守城大捷！', '#ffe066', true);
    } else {
      s.phase = 'build';
      s.waveTotalEnemies = 0;
      const waveClearBonus = 12 + s.waveIndex * 2;
      s.gold += waveClearBonus;
      s.totalGoldEarned += waveClearBonus;
      addPop(s, 7.5, 4.5, `第 ${s.waveIndex} 波清空！+${waveClearBonus}g`, '#4be39a', true);
      s.sfxQueue.push({ kind: 'gold' });
      recordEvent(s, 'power_shift', 'wave_cleared');
    }
  }
}

export function applyMazeForgeAction(state: MazeForgeState, action: MazeForgeAction): MazeForgeState {
  const s: MazeForgeState = {
    ...state,
    towers: state.towers.map((t) => ({ ...t })),
    puddles: state.puddles.map((p) => ({ ...p })),
    enemies: state.enemies.map((e) => ({ ...e })),
    shells: state.shells.map((sh) => ({ ...sh })),
    pendingIgnitions: state.pendingIgnitions.map((i) => ({ ...i })),
    beams: state.beams.map((b) => ({ ...b })),
    rings: state.rings.map((r) => ({ ...r })),
    pops: state.pops.map((p) => ({ ...p })),
    spawnQueue: state.spawnQueue.map((q) => ({ ...q })),
    telemetry: {
      ...state.telemetry,
      events: state.telemetry.events,
      climaxSamples: state.telemetry.climaxSamples,
    },
    sfxQueue: [],
  };

  switch (action.kind) {
    case 'tick':
      stepMazeSimulation(s, action.dt ?? FIXED_DT);
      return s;

    case 'place': {
      if (s.phase === 'won' || s.phase === 'lost') return s;
      const spec = STRUCTURE_SPECS[action.structure];
      if (s.gold < spec.cost) return s;
      const check = previewPlacement(s.terrain, s.towers, s.spawns, s.core, s.enemies, action.col, action.row);
      if (!check.legal) return s;
      s.gold -= spec.cost;
      const newTower: TowerEntity = {
        id: s.nextEntityId++,
        col: action.col,
        row: action.row,
        kind: action.structure,
        branch: 'base',
        targeting: 'first',
        investedGold: spec.cost,
        cooldown: 0.15,
        angle: 0,
        disruptedTimer: 0,
        fireFlash: 0.25,
        recoil: 0,
        totalDamage: 0,
        kills: 0,
      };
      s.towers.push(newTower);
      s.selectedTowerId = newTower.id;
      recalcPaths(s);
      s.sfxQueue.push({ kind: 'place' });
      recordEvent(s, 'input_ack', `place_${action.structure}`);
      recordEvent(s, 'state_impact', 'maze_updated');
      return s;
    }

    case 'upgrade_wall': {
      const tw = s.towers.find((t) => t.id === action.towerId);
      if (!tw || tw.kind !== 'wall') return s;
      const targetSpec = STRUCTURE_SPECS[action.structure];
      const deltaCost = Math.max(0, targetSpec.cost - STRUCTURE_SPECS.wall.cost);
      if (s.gold < deltaCost) return s;
      s.gold -= deltaCost;
      tw.kind = action.structure;
      tw.investedGold += deltaCost;
      tw.cooldown = 0.15;
      tw.fireFlash = 0.3;
      s.sfxQueue.push({ kind: 'upgrade' });
      recordEvent(s, 'input_ack', `upgrade_wall_${action.structure}`);
      recordEvent(s, 'power_shift', 'wall_promoted');
      return s;
    }

    case 'branch': {
      const tw = s.towers.find((t) => t.id === action.towerId);
      if (!tw || tw.branch !== 'base') return s;
      const spec = STRUCTURE_SPECS[tw.kind];
      const br = spec.branches?.find((b) => b.id === action.branch);
      if (!br || s.gold < br.cost) return s;
      s.gold -= br.cost;
      tw.branch = br.id;
      tw.investedGold += br.cost;
      tw.fireFlash = 0.35;
      s.sfxQueue.push({ kind: 'upgrade' });
      addPop(s, tw.col + 0.5, tw.row + 0.1, `★ ${br.name}`, '#6ef4ff', true);
      recordEvent(s, 'input_ack', `branch_${br.id}`);
      recordEvent(s, 'power_shift', `morph_${br.id}`);
      return s;
    }

    case 'set_targeting': {
      const tw = s.towers.find((t) => t.id === action.towerId);
      if (!tw || tw.kind === 'wall') return s;
      tw.targeting = action.targeting;
      recordEvent(s, 'input_ack', `targeting_${action.targeting}`);
      return s;
    }

    case 'sell': {
      const idx = s.towers.findIndex((t) => t.id === action.towerId);
      if (idx < 0) return s;
      const tw = s.towers[idx]!;
      const refundRate = s.phase === 'build' ? 1.0 : 0.75;
      const refund = Math.round(tw.investedGold * refundRate);
      s.gold += refund;
      s.towers.splice(idx, 1);
      if (s.selectedTowerId === tw.id) s.selectedTowerId = null;
      recalcPaths(s);
      s.sfxQueue.push({ kind: 'sell' });
      addPop(s, tw.col + 0.5, tw.row + 0.2, `+${refund}g`, '#ffd859');
      recordEvent(s, 'input_ack', 'sell');
      return s;
    }

    case 'start_wave': {
      if (s.phase === 'won' || s.phase === 'lost' || s.waveIndex >= s.totalWaves) return s;
      const isEarlyCall = s.phase === 'wave';
      s.waveIndex += 1;
      const entries = buildWaveEntries(s.waveIndex);
      if (isEarlyCall) {
        const bounty = 16 + s.waveIndex * 3;
        s.gold += bounty;
        s.totalGoldEarned += bounty;
        s.sunflareCharge = Math.min(100, s.sunflareCharge + 30);
        s.telemetry.earlyWaveCalls += 1;
        // Stack incoming wave immediately alongside active wave!
        s.spawnQueue = [...entries, ...s.spawnQueue];
        s.waveTotalEnemies += entries.length;
        addPop(s, 2.2, 4.5, `⚡ 提前宣战第 ${s.waveIndex} 波！+${bounty}g`, '#ffbe38', true);
        recordEvent(s, 'power_shift', 'early_wave_greed');
      } else {
        s.phase = 'wave';
        s.spawnQueue = entries;
        s.waveTotalEnemies = entries.length;
      }
      s.sfxQueue.push({ kind: 'wave' });
      recordEvent(s, 'input_ack', 'start_wave');
      return s;
    }

    case 'cast_sunflare': {
      if (s.phase !== 'wave' || s.sunflareCharge < 100 || !inBounds(action.col, action.row)) return s;
      s.sunflareCharge = 0;
      s.hitstopTimer = 0.065;
      s.wildfireFlash = 1.0;
      s.telemetry.sunflareUses += 1;
      const cx = action.col + 0.5;
      const cy = action.row + 0.5;
      s.rings.push({ x: cx, y: cy, radius: 0.2, maxRadius: 2.1, kind: 'sunflare', ttl: 0.45, maxTtl: 0.45 });
      s.beams.push({
        points: [{ x: cx, y: Math.max(0, cy - 5) }, { x: cx, y: cy }],
        color: 'sunflare',
        width: 14,
        ttl: 0.3,
        maxTtl: 0.3,
      });
      s.sfxQueue.push({ kind: 'sunflare' });
      recordEvent(s, 'input_ack', 'cast_sunflare');
      recordEvent(s, 'climax', 'sunflare_strike');

      let totalDealt = 0;
      let hitCount = 0;
      for (const e of s.enemies) {
        if (e.hp > 0 && dist(cx, cy, e.x, e.y) <= 2.1 + e.radius) {
          e.burnTimer = Math.max(e.burnTimer, 3.5);
          totalDealt += damageEnemy(s, e, 95, { armorPierce: true, synergy: true, tag: 'sunflare' });
          hitCount += 1;
        }
      }
      triggerOilIgnition(s, cx, cy, 58, true, 0);
      addPop(s, cx, cy - 0.5, '☀ 炽日天降！', '#fff29c', true);
      if (hitCount >= 2 && s.telemetry.climaxSamples.length < 40) {
        s.telemetry.climaxSamples.push({
          id: 'sunflare-tactical-strike',
          baselineOutput: 26,
          climaxOutput: Math.round(totalDealt),
          cascadeDepth: hitCount,
          setupCount: hitCount,
        });
      }
      return s;
    }
  }
}

// Keep deterministic RNG accessible for future wave/map extensions
export { nextRand };
