/**
 * 《移阵反杀》(Vector Breach) — Pure Deterministic Core Engine (DOM-free / Node-free).
 *
 * Implements:
 *  - 8x8 telegraphed turn-based tactics with 3 Mechs × 6 morphological Mods
 *  - True domino knockback physics (slide, bump collisions, chain-ram transfer, magma instant-kill,
 *    seismic mines, cracked floor collapse, recursive Volatile Spore chain explosions)
 *  - Live enemy intent shifting & Friendly-Fire Redirection (push/swap/flip/force-fire!)
 *  - Exact 1:1 `previewWeaponEffect` using the identical core resolver (zero preview lies!)
 *  - 1-step Undo Move & 1x/battle Tactical Reset
 */
import { parseSectorTiles, SECTOR_BLUEPRINTS } from './sectors';
import {
  BOARD_SIZE,
  MAX_GRID_HP,
  MOD_SPECS,
  ORTHO_DIRS,
  SKILL_SPECS,
  TOTAL_SECTORS,
  type ActionPreviewSummary,
  type Dir4,
  type EnemyIntent,
  type EnemyKind,
  type MechRole,
  type ModId,
  type ResolutionCue,
  type SkillId,
  type TurnSnapshot,
  type UnitEntity,
  type VectorBreachAction,
  type VectorBreachState,
  type VectorTelemetry,
} from './types';

export function idxAt(x: number, y: number): number {
  return y * BOARD_SIZE + x;
}

export function inBoard(x: number, y: number): boolean {
  return x >= 0 && x < BOARD_SIZE && y >= 0 && y < BOARD_SIZE;
}

function manhattan(ax: number, ay: number, bx: number, by: number): number {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

function nextRand(seed: number): [number, number] {
  const s = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s >>> 0];
}

export function unitAt(state: Pick<VectorBreachState, 'units'>, x: number, y: number): UnitEntity | undefined {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y);
}

export function hasMod(state: Pick<VectorBreachState, 'installedMods'>, mod: ModId): boolean {
  return state.installedMods.includes(mod);
}

export function getMechSkills(state: Pick<VectorBreachState, 'installedMods'>, role: MechRole): SkillId[] {
  if (role === 'vanguard') return ['rocket_ram'];
  if (role === 'weaver') {
    const out: SkillId[] = ['mag_grapple'];
    if (hasMod(state, 'phase_swap')) out.push('phase_swap_cast');
    if (hasMod(state, 'gravity_vortex')) out.push('vortex_cast');
    return out;
  }
  return ['prism_left', 'prism_right'];
}

function emptyTelemetry(): VectorTelemetry {
  return {
    totalKills: 0,
    displacementKills: 0,
    rawDirectKills: 0,
    friendlyFireHits: 0,
    friendlyFireKills: 0,
    magmaKills: 0,
    sporeChainBooms: 0,
    riftsBlocked: 0,
    threatsNegated: 0,
    gridDamageTaken: 0,
    colossusTelegraphs: 0,
    firstFriendlyFireAtStep: null,
    firstHazardKillAtStep: null,
    firstBossTelegraphAtStep: null,
    climaxSamples: [],
    events: [],
  };
}

function recordEvent(
  s: VectorBreachState,
  tier: VectorTelemetry['events'][number]['tier'],
  tag: string,
): void {
  if (s.telemetry.events.length < 1800) {
    s.telemetry.events.push({ tier, atMs: s.stepIndex * 1000, stepIndex: s.stepIndex, tag });
  }
}

function makeEnemyUnit(id: number, kind: EnemyKind, x: number, y: number): UnitEntity {
  const specs: Record<
    EnemyKind,
    { hp: number; move: number; armored: boolean; flying: boolean; massive: boolean }
  > = {
    beetle: { hp: 2, move: 3, armored: false, flying: false, massive: false },
    hornet: { hp: 2, move: 4, armored: false, flying: true, massive: false },
    mortar_bug: { hp: 3, move: 2, armored: false, flying: false, massive: false },
    spore: { hp: 2, move: 2, armored: false, flying: false, massive: false },
    juggernaut: { hp: 5, move: 2, armored: true, flying: false, massive: false },
    colossus: { hp: 9, move: 2, armored: true, flying: false, massive: true },
  };
  const cfg = specs[kind];
  return {
    id,
    team: 'enemy',
    x,
    y,
    hp: cfg.hp,
    maxHp: cfg.hp,
    moveRange: cfg.move,
    armored: cfg.armored,
    flying: cfg.flying,
    massive: cfg.massive,
    frozen: false,
    enemyKind: kind,
    intent: null,
  };
}

function makeMechUnit(id: number, role: MechRole, x: number, y: number, shielded = false): UnitEntity {
  const maxHp = role === 'vanguard' ? 5 : 4;
  const moveRange = role === 'prism' ? 3 : 4;
  return {
    id,
    team: 'player',
    x,
    y,
    hp: maxHp,
    maxHp,
    moveRange,
    armored: false,
    flying: false,
    massive: false,
    frozen: false,
    shielded,
    role,
    moved: false,
    acted: false,
  };
}

function cloneState(s: VectorBreachState): VectorBreachState {
  return {
    ...s,
    tiles: [...s.tiles],
    mountainHp: [...s.mountainHp],
    units: s.units.map((u) => ({ ...u, intent: u.intent ? { ...u.intent } : null })),
    rifts: s.rifts.map((r) => ({ ...r })),
    installedMods: [...s.installedMods],
    turnStartSnapshot: s.turnStartSnapshot
      ? {
          tiles: [...s.turnStartSnapshot.tiles],
          mountainHp: [...s.turnStartSnapshot.mountainHp],
          units: s.turnStartSnapshot.units.map((u) => ({ ...u, intent: u.intent ? { ...u.intent } : null })),
          rifts: s.turnStartSnapshot.rifts.map((r) => ({ ...r })),
          gridHp: s.turnStartSnapshot.gridHp,
          sectorGridDamage: s.turnStartSnapshot.sectorGridDamage,
          magmaKills: s.turnStartSnapshot.magmaKills,
          friendlyFireHits: s.turnStartSnapshot.friendlyFireHits,
          friendlyFireKills: s.turnStartSnapshot.friendlyFireKills,
          threatsNegated: s.turnStartSnapshot.threatsNegated,
        }
      : null,
    lastCues: [],
    telemetry: {
      ...s.telemetry,
      climaxSamples: [...s.telemetry.climaxSamples],
      events: [...s.telemetry.events],
    },
  };
}

function takeSnapshot(s: VectorBreachState): TurnSnapshot {
  return {
    tiles: [...s.tiles],
    mountainHp: [...s.mountainHp],
    units: s.units.map((u) => ({ ...u, intent: u.intent ? { ...u.intent } : null })),
    rifts: s.rifts.map((r) => ({ ...r })),
    gridHp: s.gridHp,
    sectorGridDamage: s.sectorGridDamage,
    magmaKills: s.telemetry.magmaKills,
    friendlyFireHits: s.telemetry.friendlyFireHits,
    friendlyFireKills: s.telemetry.friendlyFireKills,
    threatsNegated: s.telemetry.threatsNegated,
  };
}

/** BFS reachable tiles for a unit (players pass through allies, enemies avoid magma/mines unless flying). */
export function getReachableTiles(state: VectorBreachState, unit: UnitEntity): Array<{ x: number; y: number }> {
  if (unit.hp <= 0 || unit.frozen) return [];
  const visited = new Set<string>([`${unit.x},${unit.y}`]);
  const queue: Array<{ x: number; y: number; dist: number }> = [{ x: unit.x, y: unit.y, dist: 0 }];
  const out: Array<{ x: number; y: number }> = [];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.dist > 0 && !unitAt(state, cur.x, cur.y)) {
      const t = state.tiles[idxAt(cur.x, cur.y)]!;
      if (t !== 'building' && t !== 'mountain' && (unit.flying || t !== 'magma')) {
        out.push({ x: cur.x, y: cur.y });
      }
    }
    if (cur.dist >= unit.moveRange) continue;

    for (const d of ORTHO_DIRS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      const key = `${nx},${ny}`;
      if (!inBoard(nx, ny) || visited.has(key)) continue;
      const tile = state.tiles[idxAt(nx, ny)]!;
      if (tile === 'building' || tile === 'mountain') continue;
      if (!unit.flying && tile === 'magma') continue;
      if (unit.team === 'enemy' && tile === 'mine') continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.team !== unit.team) continue; // Cannot walk through enemy units
      visited.add(key);
      queue.push({ x: nx, y: ny, dist: cur.dist + 1 });
    }
  }
  return out;
}

/** Compute exact tiles currently threatened by an enemy's live telegraphed intent. */
export function getIntentThreatTiles(
  state: Pick<VectorBreachState, 'tiles' | 'units'>,
  enemy: UnitEntity,
): Array<{ x: number; y: number; damage: number; pushDx: number; pushDy: number }> {
  if (enemy.hp <= 0 || enemy.frozen || !enemy.intent) return [];
  const it = enemy.intent;
  const res: Array<{ x: number; y: number; damage: number; pushDx: number; pushDy: number }> = [];

  if (it.kind === 'melee' || it.kind === 'ram') {
    const tx = enemy.x + it.dx;
    const ty = enemy.y + it.dy;
    if (inBoard(tx, ty)) {
      res.push({ x: tx, y: ty, damage: it.damage, pushDx: it.dx * it.push, pushDy: it.dy * it.push });
    }
  } else if (it.kind === 'beam') {
    // 2-tile piercing laser (stops on mountains)
    for (let step = 1; step <= 2; step++) {
      const tx = enemy.x + it.dx * step;
      const ty = enemy.y + it.dy * step;
      if (!inBoard(tx, ty)) break;
      if (state.tiles[idxAt(tx, ty)] === 'mountain') break;
      res.push({ x: tx, y: ty, damage: it.damage, pushDx: 0, pushDy: 0 });
    }
  } else if (it.kind === 'mortar') {
    if (inBoard(it.targetX, it.targetY)) {
      res.push({ x: it.targetX, y: it.targetY, damage: it.damage, pushDx: 0, pushDy: 0 });
    }
  } else if (it.kind === 'spore_boom') {
    for (const d of ORTHO_DIRS) {
      const tx = enemy.x + d.dx;
      const ty = enemy.y + d.dy;
      if (inBoard(tx, ty)) {
        res.push({ x: tx, y: ty, damage: it.damage, pushDx: d.dx, pushDy: d.dy });
      }
    }
  } else if (it.kind === 'colossus_dual') {
    // Axis 1: 3-tile piercing laser beam!
    for (let step = 1; step <= 3; step++) {
      const tx = enemy.x + it.dx * step;
      const ty = enemy.y + it.dy * step;
      if (!inBoard(tx, ty) || state.tiles[idxAt(tx, ty)] === 'mountain') break;
      res.push({ x: tx, y: ty, damage: it.damage, pushDx: 0, pushDy: 0 });
    }
    // Axis 2: adjacent seismic push!
    const sdx = it.secondaryDx ?? -it.dy;
    const sdy = it.secondaryDy ?? it.dx;
    const sx = enemy.x + sdx;
    const sy = enemy.y + sdy;
    if (inBoard(sx, sy)) {
      res.push({ x: sx, y: sy, damage: it.damage, pushDx: sdx, pushDy: sdy });
    }
  }
  return res;
}

export function countGridThreats(state: Pick<VectorBreachState, 'tiles' | 'units'>): number {
  let threats = 0;
  for (const e of state.units) {
    if (e.team !== 'enemy' || e.hp <= 0 || e.frozen || !e.intent) continue;
    for (const t of getIntentThreatTiles(state, e)) {
      if (state.tiles[idxAt(t.x, t.y)] === 'building') threats += 1;
    }
  }
  return threats;
}

/** Plan enemy movement & next-turn telegraphed intents (100% deterministic, prioritizes threatening Buildings & Mechs!). */
function planEnemyIntents(s: VectorBreachState, moveEnemies: boolean): void {
  const buildings: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      if (s.tiles[idxAt(x, y)] === 'building') buildings.push({ x, y });
    }
  }
  const players = s.units.filter((u) => u.team === 'player' && u.hp > 0);
  let buildingsAlreadyTargeted = 0;

  for (const e of s.units) {
    if (e.team !== 'enemy' || e.hp <= 0) continue;
    if (e.frozen) {
      e.frozen = false;
      e.intent = null;
      continue;
    }

    const kind = e.enemyKind!;
    const candidates = moveEnemies
      ? [{ x: e.x, y: e.y }, ...getReachableTiles(s, e)]
      : [{ x: e.x, y: e.y }];

    let bestPos = { x: e.x, y: e.y };
    let bestIntent: EnemyIntent | null = null;
    let bestScore = -9999;

    const scoreTargetTile = (tx: number, ty: number): number => {
      if (!inBoard(tx, ty)) return -50;
      if (s.tiles[idxAt(tx, ty)] === 'building') {
        return buildingsAlreadyTargeted >= 2 ? 12 : 23;
      }
      const occ = unitAt(s, tx, ty);
      if (occ?.team === 'player') return 22;
      if (occ?.team === 'enemy' && occ.id !== e.id) return -14;
      return 0;
    };

    for (const pos of candidates) {
      const [jitter, nextRng] = nextRand(s.rng);
      s.rng = nextRng;

      if (kind === 'mortar_bug') {
        // Ranged lob 2..4 tiles away
        for (let ty = 0; ty < BOARD_SIZE; ty++) {
          for (let tx = 0; tx < BOARD_SIZE; tx++) {
            const d = manhattan(pos.x, pos.y, tx, ty);
            if (d < 2 || d > 4) continue;
            const sc = scoreTargetTile(tx, ty) - d * 0.4 + jitter * 0.2;
            if (sc > bestScore) {
              bestScore = sc;
              bestPos = pos;
              bestIntent = {
                kind: 'mortar',
                dx: Math.sign(tx - pos.x) as -1 | 0 | 1,
                dy: Math.sign(ty - pos.y) as -1 | 0 | 1,
                targetX: tx,
                targetY: ty,
                damage: 2,
                push: 1,
              };
            }
          }
        }
      } else if (kind === 'spore') {
        // Move next to Buildings or Mechs to threaten a 4-way cross blast!
        let sc = jitter * 0.2;
        for (const dir of ORTHO_DIRS) {
          sc += scoreTargetTile(pos.x + dir.dx, pos.y + dir.dy);
        }
        // Small pull toward nearest building/player if no adjacent target yet
        const targets = [...buildings, ...players];
        const minDist = targets.reduce((m, t) => Math.min(m, manhattan(pos.x, pos.y, t.x, t.y)), 99);
        sc -= minDist * 2.5;
        if (sc > bestScore) {
          bestScore = sc;
          bestPos = pos;
          bestIntent =
            minDist <= 1
              ? { kind: 'spore_boom', dx: 0, dy: 0, targetX: pos.x, targetY: pos.y, damage: 2, push: 1 }
              : null;
        }
      } else if (kind === 'colossus') {
        // Sector 4 Boss: Twin 3-tile laser + perpendicular seismic slam!
        for (const d of ORTHO_DIRS) {
          const sd: Dir4 = { dx: (-d.dy) as -1 | 0 | 1, dy: d.dx as -1 | 0 | 1 };
          let sc = jitter * 0.2;
          for (let step = 1; step <= 3; step++) {
            const tx = pos.x + d.dx * step;
            const ty = pos.y + d.dy * step;
            if (!inBoard(tx, ty) || s.tiles[idxAt(tx, ty)] === 'mountain') break;
            sc += scoreTargetTile(tx, ty);
          }
          sc += scoreTargetTile(pos.x + sd.dx, pos.y + sd.dy) * 0.9;
          const targets = [...buildings, ...players];
          const minDist = targets.reduce((m, t) => Math.min(m, manhattan(pos.x, pos.y, t.x, t.y)), 99);
          sc -= minDist * 1.4;
          if (sc > bestScore) {
            bestScore = sc;
            bestPos = pos;
            bestIntent = {
              kind: 'colossus_dual',
              dx: d.dx,
              dy: d.dy,
              targetX: pos.x + d.dx,
              targetY: pos.y + d.dy,
              damage: 2,
              push: 1,
              secondaryDx: sd.dx,
              secondaryDy: sd.dy,
            };
          }
        }
      } else {
        // beetle (melee 1), juggernaut (ram 1), hornet (beam 2)
        const reach = kind === 'hornet' ? 2 : 1;
        for (const d of ORTHO_DIRS) {
          let sc = jitter * 0.2;
          let hitsAny = false;
          for (let step = 1; step <= reach; step++) {
            const tx = pos.x + d.dx * step;
            const ty = pos.y + d.dy * step;
            if (!inBoard(tx, ty) || s.tiles[idxAt(tx, ty)] === 'mountain') break;
            const ts = scoreTargetTile(tx, ty);
            if (ts > 0) hitsAny = true;
            sc += ts;
          }
          const targets = [...buildings, ...players];
          const minDist = targets.reduce((m, t) => Math.min(m, manhattan(pos.x, pos.y, t.x, t.y)), 99);
          sc -= minDist * 2.2;
          if (sc > bestScore) {
            bestScore = sc;
            bestPos = pos;
            bestIntent = hitsAny
              ? {
                  kind: kind === 'hornet' ? 'beam' : kind === 'juggernaut' ? 'ram' : 'melee',
                  dx: d.dx,
                  dy: d.dy,
                  targetX: pos.x + d.dx,
                  targetY: pos.y + d.dy,
                  damage: kind === 'juggernaut' ? 3 : 2,
                  push: kind === 'juggernaut' ? 2 : kind === 'beetle' ? 1 : 0,
                }
              : null;
          }
        }
      }
    }

    if (moveEnemies && (bestPos.x !== e.x || bestPos.y !== e.y)) {
      e.x = bestPos.x;
      e.y = bestPos.y;
    }
    e.intent = bestIntent;
    if (bestIntent) {
      const threats = getIntentThreatTiles(s, e);
      if (threats.some((t) => s.tiles[idxAt(t.x, t.y)] === 'building')) {
        buildingsAlreadyTargeted += 1;
      }
    }
    if (kind === 'colossus' && bestIntent) {
      s.telemetry.colossusTelegraphs += 1;
      if (s.telemetry.firstBossTelegraphAtStep === null) {
        s.telemetry.firstBossTelegraphAtStep = s.stepIndex;
      }
    }
  }
}

interface ActionMetrics {
  kills: number;
  magmaKills: number;
  friendlyFire: number;
  gridDamage: number;
  totalDamage: number;
  chainSteps: number;
}

function damageBuilding(s: VectorBreachState, x: number, y: number, metrics: ActionMetrics): void {
  if (!inBoard(x, y) || s.tiles[idxAt(x, y)] !== 'building') return;
  s.gridHp = Math.max(0, s.gridHp - 1);
  s.sectorGridDamage += 1;
  s.telemetry.gridDamageTaken += 1;
  metrics.gridDamage += 1;
  s.lastCues.push({ kind: 'grid_hit', ax: x, ay: y, bx: x, by: y, label: '-1 电网!', color: '#ff5666', damage: 1 });
  recordEvent(s, 'state_impact', 'grid_hit');
}

function crackTileIfNeeded(s: VectorBreachState, x: number, y: number): void {
  if (!inBoard(x, y)) return;
  const idx = idxAt(x, y);
  if (s.tiles[idx] === 'cracked') {
    s.tiles[idx] = 'magma';
  }
}

function dealDamage(
  s: VectorBreachState,
  target: UnitEntity,
  amount: number,
  options: {
    armorPierce: boolean;
    displacement: boolean;
    friendlyFire?: boolean;
    depth: number;
    metrics: ActionMetrics;
    label?: string;
    color?: string;
  },
): number {
  if (target.hp <= 0 || amount <= 0) return 0;
  if (target.shielded) {
    target.shielded = false;
    s.lastCues.push({ kind: 'bump', ax: target.x, ay: target.y, bx: target.x, by: target.y, label: '🛡 护盾吸收!', color: '#48e8ff' });
    return 0;
  }
  const actual = !options.armorPierce && target.armored ? Math.max(0, amount - 1) : amount;
  if (actual <= 0) {
    s.lastCues.push({ kind: 'bump', ax: target.x, ay: target.y, bx: target.x, by: target.y, label: '护甲格挡', color: '#9fc5f8' });
    return 0;
  }
  target.hp = Math.max(0, target.hp - actual);
  options.metrics.totalDamage += actual;
  crackTileIfNeeded(s, target.x, target.y);

  if (options.friendlyFire && target.team === 'enemy') {
    s.telemetry.friendlyFireHits += 1;
    options.metrics.friendlyFire += 1;
    options.metrics.chainSteps += 1;
    if (s.telemetry.firstFriendlyFireAtStep === null) {
      s.telemetry.firstFriendlyFireAtStep = s.stepIndex;
    }
    s.lastCues.push({
      kind: 'friendly_fire',
      ax: target.x,
      ay: target.y,
      bx: target.x,
      by: target.y,
      label: `⚡ 友伤 -${actual}!`,
      color: '#ffe066',
      damage: actual,
    });
    recordEvent(s, 'climax', 'friendly_fire_hit');
  }

  if (target.hp <= 0) {
    if (target.team === 'enemy') {
      s.telemetry.totalKills += 1;
      options.metrics.kills += 1;
      if (options.displacement || options.friendlyFire) {
        s.telemetry.displacementKills += 1;
      } else {
        s.telemetry.rawDirectKills += 1;
      }
      if (options.friendlyFire) {
        s.telemetry.friendlyFireKills += 1;
      }
      recordEvent(s, options.displacement || options.friendlyFire ? 'climax' : 'state_impact', 'enemy_killed');

      // Volatile Spore explodes on death -> recursive domino chain blast!
      if (target.enemyKind === 'spore' && options.depth < 6) {
        s.telemetry.sporeChainBooms += 1;
        options.metrics.chainSteps += 1;
        s.lastCues.push({
          kind: 'spore_boom',
          ax: target.x,
          ay: target.y,
          bx: target.x,
          by: target.y,
          label: '💥 孢子连爆!',
          color: '#7dff9c',
        });
        for (const d of ORTHO_DIRS) {
          const nx = target.x + d.dx;
          const ny = target.y + d.dy;
          if (!inBoard(nx, ny)) continue;
          crackTileIfNeeded(s, nx, ny);
          const neighbor = unitAt(s, nx, ny);
          if (neighbor && neighbor.id !== target.id) {
            dealDamage(s, neighbor, 2, {
              armorPierce: true,
              displacement: true,
              friendlyFire: neighbor.team === 'enemy',
              depth: options.depth + 1,
              metrics: options.metrics,
            });
            if (neighbor.hp > 0) {
              pushUnit(s, neighbor, d.dx, d.dy, 1, {
                chainTransfer: false,
                depth: options.depth + 1,
                metrics: options.metrics,
              });
            }
          }
        }
      }
    } else {
      // Mech disabled for the rest of the sector (recovers 1 HP next sector unless all mechs down!)
      recordEvent(s, 'state_impact', 'mech_disabled');
    }
  } else {
    recordEvent(s, 'micro_success', 'unit_damaged');
  }

  // If unit stands on newly collapsed magma after cracking
  if (target.hp > 0 && !target.flying && s.tiles[idxAt(target.x, target.y)] === 'magma') {
    applyMagmaDrop(s, target, 0, 0, options.depth + 1, options.metrics);
  }
  return actual;
}

function applyMagmaDrop(
  s: VectorBreachState,
  unit: UnitEntity,
  fromDx: number,
  fromDy: number,
  depth: number,
  metrics: ActionMetrics,
): void {
  if (unit.hp <= 0 || unit.flying) return;
  if (unit.massive) {
    // Iron Colossus is massive: takes 3 massive burn dmg and recoils back to safe edge!
    metrics.chainSteps += 1;
    s.lastCues.push({
      kind: 'magma_kill',
      ax: unit.x,
      ay: unit.y,
      bx: unit.x,
      by: unit.y,
      label: '🔥 巨像灼伤 -3!',
      color: '#ff9d2e',
      damage: 3,
    });
    dealDamage(s, unit, 3, { armorPierce: true, displacement: true, depth, metrics });
    if (unit.hp > 0) {
      const rx = unit.x - fromDx;
      const ry = unit.y - fromDy;
      if (inBoard(rx, ry) && !unitAt(s, rx, ry) && s.tiles[idxAt(rx, ry)] !== 'magma') {
        unit.x = rx;
        unit.y = ry;
      }
    }
    return;
  }

  // Non-flying regular unit = INSTANT MAGMA KILL!
  const remaining = unit.hp;
  unit.hp = 0;
  metrics.totalDamage += remaining + 2; // Bonus burst output credit for bypassing armor/HP!
  metrics.chainSteps += 1;
  if (unit.team === 'enemy') {
    s.telemetry.totalKills += 1;
    s.telemetry.displacementKills += 1;
    s.telemetry.magmaKills += 1;
    metrics.kills += 1;
    metrics.magmaKills += 1;
    if (s.telemetry.firstHazardKillAtStep === null) {
      s.telemetry.firstHazardKillAtStep = s.stepIndex;
    }
  }
  s.lastCues.push({
    kind: 'magma_kill',
    ax: unit.x,
    ay: unit.y,
    bx: unit.x,
    by: unit.y,
    label: '💀 坠岩秒杀!',
    color: '#ff8a24',
    damage: remaining,
  });
  recordEvent(s, 'climax', 'magma_instant_kill');
}

function triggerMineAt(s: VectorBreachState, x: number, y: number, lander: UnitEntity, depth: number, metrics: ActionMetrics): void {
  const idx = idxAt(x, y);
  if (s.tiles[idx] !== 'mine') return;
  s.tiles[idx] = 'ground';
  metrics.chainSteps += 1;
  s.lastCues.push({ kind: 'mine_boom', ax: x, ay: y, bx: x, by: y, label: '💥 震荡雷!', color: '#ffb840', damage: 2 });
  dealDamage(s, lander, 2, { armorPierce: true, displacement: true, depth, metrics });
  if (depth < 6) {
    for (const d of ORTHO_DIRS) {
      const nx = x + d.dx;
      const ny = y + d.dy;
      if (!inBoard(nx, ny)) continue;
      const adj = unitAt(s, nx, ny);
      if (adj && adj.id !== lander.id) {
        pushUnit(s, adj, d.dx, d.dy, 1, { chainTransfer: false, depth: depth + 1, metrics });
      }
    }
  }
}

function shiftEnemyIntent(unit: UnitEntity, dx: number, dy: number): void {
  if (unit.team !== 'enemy' || !unit.intent) return;
  if (unit.intent.kind === 'mortar') {
    unit.intent = {
      ...unit.intent,
      targetX: Math.max(0, Math.min(BOARD_SIZE - 1, unit.intent.targetX + dx)),
      targetY: Math.max(0, Math.min(BOARD_SIZE - 1, unit.intent.targetY + dy)),
    };
  } else {
    unit.intent = {
      ...unit.intent,
      targetX: unit.x + unit.intent.dx,
      targetY: unit.y + unit.intent.dy,
    };
  }
}

/**
 * Push a unit step-by-step along (dx, dy) for `distance` tiles.
 * Handles wall/mountain bumps, building collisions, unit-to-unit bumps, chain-ram transfer,
 * magma instant-kills, mines, and live enemy intent shifting!
 */
function pushUnit(
  s: VectorBreachState,
  unit: UnitEntity,
  dx: number,
  dy: number,
  distance: number,
  options: { chainTransfer: boolean; depth: number; metrics: ActionMetrics },
): void {
  if (s.ablateDisplacement || unit.hp <= 0 || distance <= 0 || (dx === 0 && dy === 0) || options.depth >= 8) return;

  for (let step = 0; step < distance; step++) {
    if (unit.hp <= 0) break;
    const nx = unit.x + dx;
    const ny = unit.y + dy;
    if (!inBoard(nx, ny)) {
      // Edge rim collision
      s.lastCues.push({ kind: 'bump', ax: unit.x, ay: unit.y, bx: unit.x, by: unit.y, label: '撞边 -1', color: '#6ef4ff', damage: 1 });
      options.metrics.chainSteps += 1;
      dealDamage(s, unit, 1, { armorPierce: true, displacement: true, depth: options.depth + 1, metrics: options.metrics });
      break;
    }

    const tile = s.tiles[idxAt(nx, ny)]!;
    if (tile === 'mountain') {
      const mIdx = idxAt(nx, ny);
      s.mountainHp[mIdx] = Math.max(0, (s.mountainHp[mIdx] ?? 1) - 1);
      if (s.mountainHp[mIdx] === 0) s.tiles[mIdx] = 'ground';
      s.lastCues.push({ kind: 'bump', ax: unit.x, ay: unit.y, bx: nx, by: ny, label: '撞岩 -1', color: '#6ef4ff', damage: 1 });
      options.metrics.chainSteps += 1;
      dealDamage(s, unit, 1, { armorPierce: true, displacement: true, depth: options.depth + 1, metrics: options.metrics });
      break;
    }

    if (tile === 'building') {
      s.lastCues.push({ kind: 'bump', ax: unit.x, ay: unit.y, bx: nx, by: ny, label: '撞毁建筑!', color: '#ff5666', damage: 1 });
      options.metrics.chainSteps += 1;
      damageBuilding(s, nx, ny, options.metrics);
      dealDamage(s, unit, 1, { armorPierce: true, displacement: true, depth: options.depth + 1, metrics: options.metrics });
      break;
    }

    const occ = unitAt(s, nx, ny);
    if (occ && occ.id !== unit.id) {
      // Unit-to-unit collision! Both take +1 armor-piercing bump damage!
      s.lastCues.push({ kind: 'bump', ax: unit.x, ay: unit.y, bx: nx, by: ny, label: '💥 连撞 -1!', color: '#ffe066', damage: 1 });
      options.metrics.chainSteps += 1;
      dealDamage(s, unit, 1, { armorPierce: true, displacement: true, depth: options.depth + 1, metrics: options.metrics });
      dealDamage(s, occ, 1, {
        armorPierce: true,
        displacement: true,
        friendlyFire: unit.team === 'enemy' && occ.team === 'enemy',
        depth: options.depth + 1,
        metrics: options.metrics,
      });
      if (options.chainTransfer && occ.hp > 0) {
        // Momentum domino transfer!
        pushUnit(s, occ, dx, dy, Math.max(1, distance - step), {
          chainTransfer: true,
          depth: options.depth + 1,
          metrics: options.metrics,
        });
      }
      break;
    }

    // Move smoothly into (nx, ny)
    const ox = unit.x;
    const oy = unit.y;
    unit.x = nx;
    unit.y = ny;
    shiftEnemyIntent(unit, dx, dy);
    s.lastCues.push({ kind: 'push', ax: ox, ay: oy, bx: nx, by: ny });
    recordEvent(s, 'micro_success', 'unit_pushed');

    if (tile === 'magma' && !unit.flying) {
      applyMagmaDrop(s, unit, dx, dy, options.depth + 1, options.metrics);
      break;
    }
    if (tile === 'mine') {
      triggerMineAt(s, nx, ny, unit, options.depth + 1, options.metrics);
      break;
    }
  }
}

/** Resolve a single enemy's live telegraphed attack (used both during End Turn AND Prism's Forced-Early-Fire!). */
function executeEnemyAttack(s: VectorBreachState, enemy: UnitEntity, metrics: ActionMetrics, depth = 0): void {
  if (enemy.hp <= 0 || enemy.frozen || !enemy.intent) return;
  const it = enemy.intent;
  const threats = getIntentThreatTiles(s, enemy);
  if (threats.length === 0) return;

  if (it.kind === 'mortar') {
    s.lastCues.push({ kind: 'lob', ax: enemy.x, ay: enemy.y, bx: it.targetX, by: it.targetY, color: '#ff8a24' });
  } else if (it.kind === 'beam' || it.kind === 'colossus_dual') {
    const last = threats[0]!;
    s.lastCues.push({
      kind: it.kind === 'colossus_dual' ? 'boss_attack' : 'beam',
      ax: enemy.x,
      ay: enemy.y,
      bx: enemy.x + it.dx * (it.kind === 'colossus_dual' ? 3 : 2),
      by: enemy.y + it.dy * (it.kind === 'colossus_dual' ? 3 : 2),
      color: '#ff5666',
    });
    void last;
  } else if (it.kind === 'spore_boom') {
    // Self-detonate!
    s.lastCues.push({ kind: 'spore_boom', ax: enemy.x, ay: enemy.y, bx: enemy.x, by: enemy.y, label: '💥 孢子自爆!', color: '#7dff9c' });
    enemy.hp = 0;
  }

  for (const t of threats) {
    crackTileIfNeeded(s, t.x, t.y);
    if (s.tiles[idxAt(t.x, t.y)] === 'building') {
      damageBuilding(s, t.x, t.y, metrics);
    }
    const victim = unitAt(s, t.x, t.y);
    if (victim && victim.id !== enemy.id) {
      const isFriendlyFire = victim.team === 'enemy';
      dealDamage(s, victim, t.damage, {
        armorPierce: isFriendlyFire || it.kind === 'colossus_dual' || it.kind === 'mortar',
        displacement: isFriendlyFire,
        friendlyFire: isFriendlyFire,
        depth: depth + 1,
        metrics,
      });
      if (victim.hp > 0 && (t.pushDx !== 0 || t.pushDy !== 0)) {
        const pd = Math.max(Math.abs(t.pushDx), Math.abs(t.pushDy));
        pushUnit(s, victim, Math.sign(t.pushDx), Math.sign(t.pushDy), pd, {
          chainTransfer: false,
          depth: depth + 1,
          metrics,
        });
      }
    }
  }

  // Mortar also pushes all 4 orthogonal neighbors of its target tile outward!
  if (it.kind === 'mortar') {
    for (const d of ORTHO_DIRS) {
      const nx = it.targetX + d.dx;
      const ny = it.targetY + d.dy;
      if (!inBoard(nx, ny)) continue;
      const adj = unitAt(s, nx, ny);
      if (adj && adj.id !== enemy.id) {
        pushUnit(s, adj, d.dx, d.dy, 1, { chainTransfer: false, depth: depth + 1, metrics });
      }
    }
  }

  enemy.intent = null;
}

/** Return all legal target tiles for a Mech's chosen skill. */
export function getValidAttackTargets(state: VectorBreachState, mech: UnitEntity, skill: SkillId): Array<{ x: number; y: number }> {
  if (mech.hp <= 0 || mech.acted || mech.frozen) return [];
  const spec = SKILL_SPECS[skill];
  const out: Array<{ x: number; y: number }> = [];

  if (skill === 'vortex_cast') {
    for (let y = 0; y < BOARD_SIZE; y++) {
      for (let x = 0; x < BOARD_SIZE; x++) {
        const d = manhattan(mech.x, mech.y, x, y);
        if (d >= 1 && d <= spec.range && state.tiles[idxAt(x, y)] !== 'mountain' && state.tiles[idxAt(x, y)] !== 'building') {
          out.push({ x, y });
        }
      }
    }
    return out;
  }

  // Orthogonal line skills: rocket_ram, mag_grapple, phase_swap_cast, prism_left, prism_right
  for (const d of ORTHO_DIRS) {
    for (let step = 1; step <= spec.range; step++) {
      const tx = mech.x + d.dx * step;
      const ty = mech.y + d.dy * step;
      if (!inBoard(tx, ty)) break;
      const tile = state.tiles[idxAt(tx, ty)]!;
      const occ = unitAt(state, tx, ty);

      if (skill === 'rocket_ram') {
        if (tile === 'magma' && !mech.flying) break; // Can't charge across magma chasm
        if (occ) {
          out.push({ x: tx, y: ty });
          break;
        }
        if (tile === 'mountain' || tile === 'building') break;
        out.push({ x: tx, y: ty }); // Can also charge into an open tile for Quake Slam positioning!
      } else if (skill === 'mag_grapple') {
        if (occ) {
          out.push({ x: tx, y: ty });
          break;
        }
        if (tile === 'mountain' || tile === 'building') {
          if (step > 1) out.push({ x: tx, y: ty }); // Grapple self toward obstacle!
          break;
        }
      } else if (skill === 'phase_swap_cast') {
        if (occ) {
          out.push({ x: tx, y: ty });
          break;
        }
        if (tile === 'mountain' || tile === 'building') break;
      } else {
        // prism_left / prism_right
        if (occ) {
          out.push({ x: tx, y: ty });
          break;
        }
        if (tile === 'mountain' || tile === 'building') break;
      }
    }
  }
  return out;
}

function executeMechWeapon(
  s: VectorBreachState,
  mech: UnitEntity,
  skill: SkillId,
  tx: number,
  ty: number,
  metrics: ActionMetrics,
): boolean {
  const valid = getValidAttackTargets(s, mech, skill).some((p) => p.x === tx && p.y === ty);
  if (!valid) return false;

  const beforeThreats = countGridThreats(s);
  const dx = Math.sign(tx - mech.x) as -1 | 0 | 1;
  const dy = Math.sign(ty - mech.y) as -1 | 0 | 1;

  if (skill === 'rocket_ram') {
    // Charge along (dx, dy) to the tile right before target (or onto open tile tx, ty)
    const occ = unitAt(s, tx, ty);
    const stopX = occ ? tx - dx : tx;
    const stopY = occ ? ty - dy : ty;
    if (stopX !== mech.x || stopY !== mech.y) {
      s.lastCues.push({ kind: 'move', ax: mech.x, ay: mech.y, bx: stopX, by: stopY, color: '#48e8ff' });
      mech.x = stopX;
      mech.y = stopY;
      if (s.tiles[idxAt(stopX, stopY)] === 'mine') {
        triggerMineAt(s, stopX, stopY, mech, 0, metrics);
      }
    }
    if (occ && occ.hp > 0) {
      dealDamage(s, occ, 2, { armorPierce: false, displacement: false, depth: 0, metrics });
      if (occ.hp > 0) {
        pushUnit(s, occ, dx, dy, 2, {
          chainTransfer: hasMod(s, 'chain_ram'),
          depth: 0,
          metrics,
        });
      }
    }
    if (hasMod(s, 'quake_slam') && !s.ablateDisplacement && mech.hp > 0) {
      for (const dir of ORTHO_DIRS) {
        const ax = mech.x + dir.dx;
        const ay = mech.y + dir.dy;
        if (!inBoard(ax, ay)) continue;
        const adj = unitAt(s, ax, ay);
        if (adj && adj.id !== mech.id && adj.id !== occ?.id) {
          pushUnit(s, adj, dir.dx, dir.dy, 1, { chainTransfer: hasMod(s, 'chain_ram'), depth: 1, metrics });
        }
      }
    }
  } else if (skill === 'mag_grapple') {
    const occ = unitAt(s, tx, ty);
    s.lastCues.push({ kind: 'beam', ax: mech.x, ay: mech.y, bx: tx, by: ty, color: '#c278ff' });
    if (occ) {
      const gap = manhattan(mech.x, mech.y, tx, ty) - 1;
      if (gap === 0) {
        // Point-blank magnetic repulse: shoves adjacent enemy 1 tile away (no dead zone!)
        pushUnit(s, occ, dx, dy, 1, { chainTransfer: false, depth: 0, metrics });
      } else if (gap > 0) {
        pushUnit(s, occ, -dx, -dy, gap, { chainTransfer: false, depth: 0, metrics });
      }
      if (occ.hp > 0) {
        dealDamage(s, occ, 1, { armorPierce: false, displacement: true, depth: 0, metrics });
      }
    } else if (!s.ablateDisplacement) {
      // Grapple self to obstacle!
      const destX = tx - dx;
      const destY = ty - dy;
      if (inBoard(destX, destY) && !unitAt(s, destX, destY) && s.tiles[idxAt(destX, destY)] !== 'magma') {
        s.lastCues.push({ kind: 'move', ax: mech.x, ay: mech.y, bx: destX, by: destY, color: '#c278ff' });
        mech.x = destX;
        mech.y = destY;
      }
    }
  } else if (skill === 'phase_swap_cast') {
    const occ = unitAt(s, tx, ty);
    if (!occ) return false;
    s.lastCues.push({ kind: 'swap', ax: mech.x, ay: mech.y, bx: occ.x, by: occ.y, label: '🔄 相位掉头!', color: '#d294ff' });
    if (!s.ablateDisplacement) {
      const mx = mech.x;
      const my = mech.y;
      const ox = occ.x;
      const oy = occ.y;
      // Swap positions (check magma safety for mech if swapping over non-magma only)
      mech.x = ox;
      mech.y = oy;
      occ.x = mx;
      occ.y = my;
      if (occ.hp > 0 && occ.team === 'enemy') {
        dealDamage(s, occ, 1, { armorPierce: true, displacement: true, depth: 0, metrics });
      }
      if (occ.hp > 0 && occ.team === 'enemy' && occ.intent) {
        // Flip enemy intent 180 degrees to shoot its own allies!
        const fdx = (-occ.intent.dx) as -1 | 0 | 1;
        const fdy = (-occ.intent.dy) as -1 | 0 | 1;
        if (occ.intent.kind === 'mortar') {
          const relX = occ.intent.targetX - ox;
          const relY = occ.intent.targetY - oy;
          occ.intent = {
            ...occ.intent,
            dx: fdx,
            dy: fdy,
            targetX: Math.max(0, Math.min(BOARD_SIZE - 1, occ.x - relX)),
            targetY: Math.max(0, Math.min(BOARD_SIZE - 1, occ.y - relY)),
          };
        } else {
          occ.intent = {
            ...occ.intent,
            dx: fdx,
            dy: fdy,
            targetX: occ.x + fdx,
            targetY: occ.y + fdy,
          };
        }
        metrics.chainSteps += 1;
      }
      if (!occ.flying && s.tiles[idxAt(occ.x, occ.y)] === 'magma') {
        applyMagmaDrop(s, occ, 0, 0, 1, metrics);
      } else if (s.tiles[idxAt(occ.x, occ.y)] === 'mine') {
        triggerMineAt(s, occ.x, occ.y, occ, 1, metrics);
      }
      if (s.tiles[idxAt(mech.x, mech.y)] === 'magma') {
        applyMagmaDrop(s, mech, 0, 0, 1, metrics);
      }
    }
  } else if (skill === 'vortex_cast') {
    s.lastCues.push({ kind: 'vortex', ax: tx, ay: ty, bx: tx, by: ty, label: '🌀 引力漩涡!', color: '#c278ff' });
    if (!s.ablateDisplacement) {
      for (const d of ORTHO_DIRS) {
        const nx = tx + d.dx;
        const ny = ty + d.dy;
        if (!inBoard(nx, ny)) continue;
        const adj = unitAt(s, nx, ny);
        if (adj) {
          dealDamage(s, adj, 1, { armorPierce: true, displacement: true, depth: 0, metrics });
          if (adj.hp > 0) {
            pushUnit(s, adj, -d.dx, -d.dy, 1, { chainTransfer: false, depth: 0, metrics });
          }
        }
      }
    }
  } else {
    // prism_left / prism_right: 1 damage + perpendicular side-shove!
    const occ = unitAt(s, tx, ty);
    if (!occ) return false;
    s.lastCues.push({ kind: 'beam', ax: mech.x, ay: mech.y, bx: tx, by: ty, color: '#48e8ff' });
    // Left perpendicular of (dx, dy) in screen coords (x right, y down) is (dy, -dx); Right is (-dy, dx)
    const pdx = (skill === 'prism_left' ? dy : -dy) as -1 | 0 | 1;
    const pdy = (skill === 'prism_left' ? -dx : dx) as -1 | 0 | 1;
    const cryo = hasMod(s, 'cryo_lock');
    const forceFire = hasMod(s, 'force_fire');

    dealDamage(s, occ, 1, { armorPierce: cryo, displacement: false, depth: 0, metrics });
    if (occ.hp > 0) {
      pushUnit(s, occ, pdx, pdy, 1, { chainTransfer: false, depth: 0, metrics });
    }
    if (occ.hp > 0 && cryo && !s.ablateDisplacement) {
      if (occ.massive) {
        dealDamage(s, occ, 1, { armorPierce: true, displacement: true, depth: 1, metrics });
      } else {
        occ.frozen = true;
        occ.intent = null;
        metrics.chainSteps += 1;
        s.lastCues.push({ kind: 'freeze', ax: occ.x, ay: occ.y, bx: occ.x, by: occ.y, label: '❄ 冻结!', color: '#7ce8ff' });
      }
    }
    if (occ.hp > 0 && forceFire && !s.ablateDisplacement && occ.team === 'enemy' && occ.intent) {
      // Force enemy to immediately fire its redirected attack!
      metrics.chainSteps += 1;
      executeEnemyAttack(s, occ, metrics, 1);
    }
  }

  mech.acted = true;
  mech.moved = true; // Cannot undo move after firing!
  mech.movedFromX = undefined;
  mech.movedFromY = undefined;

  const afterThreats = countGridThreats(s);
  if (afterThreats < beforeThreats) {
    s.telemetry.threatsNegated += beforeThreats - afterThreats;
    recordEvent(s, 'state_impact', 'threat_negated');
  }
  if (metrics.chainSteps >= 2 || metrics.magmaKills > 0 || metrics.friendlyFire > 0) {
    s.telemetry.climaxSamples.push({
      id: metrics.friendlyFire > 0 ? 'friendly-fire-domino' : metrics.magmaKills > 0 ? 'magma-domino' : 'chain-bump',
      baselineOutput: 1,
      climaxOutput: Math.max(1, metrics.totalDamage + metrics.kills * 2 + metrics.friendlyFire * 2),
      cascadeDepth: Math.max(1, metrics.chainSteps + metrics.kills),
      setupCount: Math.max(1, metrics.chainSteps),
    });
    recordEvent(s, 'climax', 'domino_payoff');
  }
  return true;
}

/** 100% Exact Live Consequence Preview for UI hover & AI lookahead! */
export function previewWeaponEffect(
  state: VectorBreachState,
  unitId: number,
  skill: SkillId,
  tx: number,
  ty: number,
): ActionPreviewSummary {
  const sim = cloneState(state);
  const mech = sim.units.find((u) => u.id === unitId && u.team === 'player');
  if (!mech) {
    return { legal: false, kills: 0, magmaKills: 0, friendlyFirePredicted: 0, gridThreatDelta: 0, gridDamageCaused: 0, totalDamage: 0, chainSteps: 0, cues: [], resultingUnits: [] };
  }
  const beforeThreats = countGridThreats(sim);
  const metrics: ActionMetrics = { kills: 0, magmaKills: 0, friendlyFire: 0, gridDamage: 0, totalDamage: 0, chainSteps: 0 };
  const ok = executeMechWeapon(sim, mech, skill, tx, ty, metrics);
  if (!ok) {
    return { legal: false, kills: 0, magmaKills: 0, friendlyFirePredicted: 0, gridThreatDelta: 0, gridDamageCaused: 0, totalDamage: 0, chainSteps: 0, cues: [], resultingUnits: [] };
  }

  // Predict friendly fire that WILL happen on end_turn because of our redirected intents!
  let futureFriendlyFire = metrics.friendlyFire;
  for (const e of sim.units) {
    if (e.team !== 'enemy' || e.hp <= 0 || e.frozen || !e.intent) continue;
    for (const t of getIntentThreatTiles(sim, e)) {
      const vic = unitAt(sim, t.x, t.y);
      if (vic && vic.team === 'enemy' && vic.id !== e.id) {
        futureFriendlyFire += 1;
      }
    }
  }

  const afterThreats = countGridThreats(sim);
  return {
    legal: true,
    kills: metrics.kills,
    magmaKills: metrics.magmaKills,
    friendlyFirePredicted: futureFriendlyFire,
    gridThreatDelta: afterThreats - beforeThreats,
    gridDamageCaused: metrics.gridDamage,
    totalDamage: metrics.totalDamage,
    chainSteps: metrics.chainSteps,
    cues: sim.lastCues,
    resultingUnits: sim.units.map((u) => ({
      id: u.id,
      team: u.team,
      x: u.x,
      y: u.y,
      hp: u.hp,
      dead: u.hp <= 0,
      intent: u.intent ? { ...u.intent } : null,
    })),
  };
}

function loadSector(s: VectorBreachState, sectorIndex: number): void {
  const bp = SECTOR_BLUEPRINTS[sectorIndex - 1]!;
  const { tiles, mountainHp } = parseSectorTiles(bp.layout);
  s.sectorIndex = sectorIndex;
  s.turnIndex = 1;
  s.maxTurns = bp.turnsToHold;
  s.sectorGridDamage = 0;
  s.resetsLeft = 1;
  s.tiles = tiles;
  s.mountainHp = mountainHp;
  s.rifts = [];
  s.lastCues = [];

  const roles: [MechRole, MechRole, MechRole] = ['vanguard', 'weaver', 'prism'];
  const grantShield = s.nextSectorShields;
  s.nextSectorShields = false;
  const mechs = roles.map((role, i) => {
    const sp = bp.mechSpawns[i]!;
    return makeMechUnit(s.nextEntityId++, role, sp.x, sp.y, grantShield);
  });
  const enemies = bp.initialEnemies.map((e) => makeEnemyUnit(s.nextEntityId++, e.kind, e.x, e.y));
  s.units = [...mechs, ...enemies];

  // Plan Turn 1 enemy telegraphed intents immediately (with slight positioning so threats are live on Turn 1!)
  planEnemyIntents(s, true);
  // Queue first reinforcement rift telegraphs if available
  const firstWave = bp.waveReinforcements[0] ?? [];
  for (const rf of firstWave) {
    if (s.tiles[idxAt(rf.x, rf.y)] !== 'building' && s.tiles[idxAt(rf.x, rf.y)] !== 'mountain') {
      s.rifts.push({ x: rf.x, y: rf.y, enemyKind: rf.kind });
    }
  }
  s.phase = 'player_turn';
  s.turnStartSnapshot = takeSnapshot(s);
}

export function createVectorBreachState(
  seed = 101,
  options?: { ablateDisplacement?: boolean },
): VectorBreachState {
  const s: VectorBreachState = {
    phase: 'player_turn',
    seed,
    rng: seed >>> 0,
    sectorIndex: 1,
    turnIndex: 1,
    maxTurns: 3,
    stepIndex: 0,
    gridHp: MAX_GRID_HP,
    maxGridHp: MAX_GRID_HP,
    scrap: 0,
    totalScrapEarned: 0,
    totalScrapSpent: 0,
    sectorGridDamage: 0,
    resetsLeft: 1,
    nextSectorShields: false,
    installedMods: [],
    ablateDisplacement: Boolean(options?.ablateDisplacement),
    nextEntityId: 1,
    tiles: [],
    mountainHp: [],
    units: [],
    rifts: [],
    turnStartSnapshot: null,
    lastCues: [],
    telemetry: emptyTelemetry(),
  };
  loadSector(s, 1);
  return s;
}

function checkSectorEnd(s: VectorBreachState): boolean {
  if (s.gridHp <= 0) {
    s.phase = 'lost';
    return true;
  }
  const aliveMechs = s.units.filter((u) => u.team === 'player' && u.hp > 0);
  if (aliveMechs.length === 0) {
    s.phase = 'lost';
    return true;
  }
  const aliveEnemies = s.units.filter((u) => u.team === 'enemy' && u.hp > 0);
  const bossAlive = aliveEnemies.some((e) => e.enemyKind === 'colossus');
  const clearedEarly = aliveEnemies.length === 0 && s.rifts.length === 0;
  const bossDefeated = s.sectorIndex === TOTAL_SECTORS && !bossAlive && s.turnIndex >= 2;
  const survivedTurns = s.turnIndex > s.maxTurns;

  if (clearedEarly || bossDefeated || survivedTurns) {
    const bp = SECTOR_BLUEPRINTS[s.sectorIndex - 1]!;
    if (s.sectorIndex >= TOTAL_SECTORS) {
      s.phase = 'won';
      recordEvent(s, 'climax', 'campaign_victory');
      return true;
    }
    const perfectionBonus = s.sectorGridDamage === 0 ? 1 : 0;
    const reward = bp.baseScrapReward + perfectionBonus;
    s.scrap += reward;
    s.totalScrapEarned += reward;
    s.phase = 'shop';
    recordEvent(s, 'power_shift', `sector_${s.sectorIndex}_cleared`);
    return true;
  }
  return false;
}

export function applyVectorBreachAction(
  state: VectorBreachState,
  action: VectorBreachAction,
): VectorBreachState {
  const s = cloneState(state);
  s.stepIndex += 1;

  switch (action.kind) {
    case 'move': {
      if (s.phase !== 'player_turn') return s;
      const mech = s.units.find((u) => u.id === action.unitId && u.team === 'player' && u.hp > 0);
      if (!mech || mech.moved || mech.acted) return s;
      const canReach = getReachableTiles(s, mech).some((t) => t.x === action.x && t.y === action.y);
      if (!canReach) return s;
      mech.movedFromX = mech.x;
      mech.movedFromY = mech.y;
      s.lastCues.push({ kind: 'move', ax: mech.x, ay: mech.y, bx: action.x, by: action.y, color: '#48e8ff' });
      mech.x = action.x;
      mech.y = action.y;
      mech.moved = true;
      if (s.tiles[idxAt(action.x, action.y)] === 'mine') {
        const metrics: ActionMetrics = { kills: 0, magmaKills: 0, friendlyFire: 0, gridDamage: 0, totalDamage: 0, chainSteps: 0 };
        triggerMineAt(s, action.x, action.y, mech, 0, metrics);
        mech.movedFromX = undefined;
        mech.movedFromY = undefined;
      }
      recordEvent(s, 'input_ack', 'mech_move');
      return s;
    }

    case 'undo_move': {
      if (s.phase !== 'player_turn') return s;
      const mech = s.units.find((u) => u.id === action.unitId && u.team === 'player' && u.hp > 0);
      if (!mech || mech.acted || mech.movedFromX === undefined || mech.movedFromY === undefined) return s;
      mech.x = mech.movedFromX;
      mech.y = mech.movedFromY;
      mech.moved = false;
      mech.movedFromX = undefined;
      mech.movedFromY = undefined;
      recordEvent(s, 'input_ack', 'undo_move');
      return s;
    }

    case 'attack': {
      if (s.phase !== 'player_turn') return s;
      const mech = s.units.find((u) => u.id === action.unitId && u.team === 'player' && u.hp > 0);
      if (!mech || mech.acted) return s;
      const metrics: ActionMetrics = { kills: 0, magmaKills: 0, friendlyFire: 0, gridDamage: 0, totalDamage: 0, chainSteps: 0 };
      const ok = executeMechWeapon(s, mech, action.skill, action.tx, action.ty, metrics);
      if (!ok) return s;
      recordEvent(s, 'input_ack', `attack_${action.skill}`);
      // Remove dead enemies from active grid cleanly
      s.units = s.units.filter((u) => u.team === 'player' || u.hp > 0);
      checkSectorEnd(s);
      return s;
    }

    case 'reset_turn': {
      if (s.phase !== 'player_turn' || s.resetsLeft <= 0 || !s.turnStartSnapshot) return s;
      const snap = s.turnStartSnapshot;
      s.tiles = [...snap.tiles];
      s.mountainHp = [...snap.mountainHp];
      s.units = snap.units.map((u) => ({ ...u, intent: u.intent ? { ...u.intent } : null }));
      s.rifts = snap.rifts.map((r) => ({ ...r }));
      s.gridHp = snap.gridHp;
      s.sectorGridDamage = snap.sectorGridDamage;
      s.telemetry.magmaKills = snap.magmaKills;
      s.telemetry.friendlyFireHits = snap.friendlyFireHits;
      s.telemetry.friendlyFireKills = snap.friendlyFireKills;
      s.telemetry.threatsNegated = snap.threatsNegated;
      s.resetsLeft -= 1;
      recordEvent(s, 'input_ack', 'reset_turn');
      return s;
    }

    case 'end_turn': {
      if (s.phase !== 'player_turn') return s;
      recordEvent(s, 'input_ack', 'end_turn');
      const metrics: ActionMetrics = { kills: 0, magmaKills: 0, friendlyFire: 0, gridDamage: 0, totalDamage: 0, chainSteps: 0 };

      // 1. Resolve all surviving enemies' telegraphed attacks in crisp deterministic order!
      const enemies = s.units.filter((u) => u.team === 'enemy' && u.hp > 0);
      for (const enemy of enemies) {
        if (enemy.hp <= 0) continue;
        executeEnemyAttack(s, enemy, metrics, 0);
        if (s.gridHp <= 0) break;
      }

      if (metrics.friendlyFire > 0) {
        s.telemetry.climaxSamples.push({
          id: 'enemy-turn-friendly-fire',
          baselineOutput: 1,
          climaxOutput: Math.max(3, metrics.friendlyFire * 3 + metrics.kills * 2),
          cascadeDepth: Math.max(2, metrics.chainSteps + metrics.friendlyFire),
          setupCount: Math.max(1, metrics.friendlyFire),
        });
      }

      s.units = s.units.filter((u) => u.team === 'player' || u.hp > 0);
      if (checkSectorEnd(s)) return s;

      // 2. Resolve Burrow Rifts (blocked if a unit stands on the rift -> deals 1 block damage!)
      const nextRifts: typeof s.rifts = [];
      for (const rift of s.rifts) {
        const blocker = unitAt(s, rift.x, rift.y);
        if (blocker) {
          s.telemetry.riftsBlocked += 1;
          s.lastCues.push({
            kind: 'spawn_block',
            ax: rift.x,
            ay: rift.y,
            bx: rift.x,
            by: rift.y,
            label: '🛡 堵死增援!',
            color: '#4ce39a',
            damage: 1,
          });
          dealDamage(s, blocker, 1, { armorPierce: true, displacement: true, depth: 0, metrics });
          recordEvent(s, 'state_impact', 'rift_blocked');
          nextRifts.push(rift); // Rift stays deferred 1 turn
        } else if (s.tiles[idxAt(rift.x, rift.y)] !== 'magma') {
          s.units.push(makeEnemyUnit(s.nextEntityId++, rift.enemyKind, rift.x, rift.y));
        }
      }
      s.rifts = nextRifts;
      s.units = s.units.filter((u) => u.team === 'player' || u.hp > 0);

      // 3. Advance turn counter & check victory/defeat
      s.turnIndex += 1;
      if (checkSectorEnd(s)) return s;

      // 4. Queue next turn's reinforcement rifts from sector blueprint
      const bp = SECTOR_BLUEPRINTS[s.sectorIndex - 1]!;
      const waveIdx = s.turnIndex - 1;
      const incoming = bp.waveReinforcements[waveIdx] ?? [];
      for (const rf of incoming) {
        if (
          s.tiles[idxAt(rf.x, rf.y)] !== 'building' &&
          s.tiles[idxAt(rf.x, rf.y)] !== 'mountain' &&
          s.tiles[idxAt(rf.x, rf.y)] !== 'magma' &&
          !s.rifts.some((r) => r.x === rf.x && r.y === rf.y)
        ) {
          s.rifts.push({ x: rf.x, y: rf.y, enemyKind: rf.kind });
        }
      }

      // 5. Move enemies & plan next turn's telegraphed attacks + refresh Player Mechs!
      planEnemyIntents(s, true);
      for (const u of s.units) {
        if (u.team === 'player' && u.hp > 0) {
          u.moved = false;
          u.acted = false;
          u.movedFromX = undefined;
          u.movedFromY = undefined;
        }
      }
      s.turnStartSnapshot = takeSnapshot(s);
      return s;
    }

    case 'buy_mod': {
      if (s.phase !== 'shop') return s;
      const spec = MOD_SPECS[action.mod];
      if (!spec || s.installedMods.includes(action.mod) || s.scrap < spec.cost) return s;
      s.scrap -= spec.cost;
      s.totalScrapSpent += spec.cost;
      s.installedMods.push(action.mod);
      recordEvent(s, 'power_shift', `install_${action.mod}`);
      return s;
    }

    case 'repair_grid': {
      if (s.phase !== 'shop' || s.scrap < 3 || s.gridHp >= s.maxGridHp) return s;
      s.scrap -= 3;
      s.totalScrapSpent += 3;
      s.gridHp = Math.min(s.maxGridHp, s.gridHp + 2);
      recordEvent(s, 'power_shift', 'repair_grid');
      return s;
    }

    case 'buy_shields': {
      if (s.phase !== 'shop' || s.scrap < 3 || s.nextSectorShields) return s;
      s.scrap -= 3;
      s.totalScrapSpent += 3;
      s.nextSectorShields = true;
      recordEvent(s, 'power_shift', 'buy_shields');
      return s;
    }

    case 'next_sector': {
      if (s.phase !== 'shop') return s;
      loadSector(s, s.sectorIndex + 1);
      recordEvent(s, 'power_shift', `enter_sector_${s.sectorIndex}`);
      return s;
    }
  }
}
