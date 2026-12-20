/**
 * Into the Breach calibration mini: mutable combat workspace (damage, push, weapons, enemy attacks).
 * A `Work` is a private scratch copy of a state; rules.ts copies in and freezes back out, so states
 * stay immutable. ZERO DOM / ZERO Node I/O.
 */
import type { Rng } from '@game-kit/core';
import { stepTile } from './board';
import { ENEMIES, KILL_SCORE, type VariantRules } from './content';
import {
  BUILDING,
  DIRS,
  GROUND,
  MOUNTAIN,
  WATER,
  type BreachEvent,
  type BreachState,
  type Dir,
  type EnemyType,
  type Terrain,
  type Unit,
  type WeaponId,
} from './types';

export type WorkUnit = { -readonly [K in keyof Unit]: Unit[K] };

export interface Tally {
  damage: number;
  collisions: number;
  drowned: number;
  friendlyFire: number;
  spawnsBlocked: number;
  buildingsLost: number;
}

export interface Work {
  readonly rules: VariantRules;
  readonly tiles: Terrain[];
  units: WorkUnit[];
  grid: number;
  score: number;
  kills: number;
  readonly tally: Tally;
  /** Null on the fast simulation path used by bots. */
  readonly events: BreachEvent[] | null;
  /** Luck-variant roller for real transitions; null on bot simulations (rolls are hidden). */
  luck: Rng | null;
}

export function createWork(state: BreachState, rules: VariantRules, events: BreachEvent[] | null): Work {
  return {
    rules,
    tiles: state.tiles.slice(),
    units: state.units.map((u) => ({ ...u })),
    grid: state.grid,
    score: state.score,
    kills: state.kills,
    tally: { damage: 0, collisions: 0, drowned: 0, friendlyFire: 0, spawnsBlocked: 0, buildingsLost: 0 },
    events,
    luck: null,
  };
}

export function emit(w: Work, event: BreachEvent): void {
  w.events?.push(event);
}

export function unitAt(w: Work, tile: number): WorkUnit | undefined {
  for (const u of w.units) {
    if (u.hp > 0 && u.pos === tile) return u;
  }
  return undefined;
}

export function compactUnits(w: Work): void {
  w.units = w.units.filter((u) => u.hp > 0);
}

export function damageBuilding(w: Work, tile: number): void {
  if (w.tiles[tile] !== BUILDING) return;
  if (w.luck && w.rules.luck && w.luck.chance(w.rules.luck.resistPct)) {
    emit(w, { type: 'resisted', tile });
    return;
  }
  w.tiles[tile] = GROUND;
  w.grid = Math.max(0, w.grid - 1);
  w.tally.buildingsLost += 1;
  emit(w, { type: 'building-destroyed', tile });
}

export function damageUnit(w: Work, u: WorkUnit, amount: number): void {
  if (u.hp <= 0 || amount <= 0) return;
  if (u.side === 'mech' && w.luck && w.rules.luck && w.luck.chance(w.rules.luck.resistPct)) {
    emit(w, { type: 'resisted', unitId: u.id });
    return;
  }
  const dealt = Math.min(amount, u.hp);
  u.hp -= dealt;
  if (u.side === 'enemy') w.tally.damage += dealt;
  emit(w, { type: 'damage', unitId: u.id, amount: dealt });
  if (u.hp > 0) return;
  emit(w, { type: 'killed', unitId: u.id, tile: u.pos });
  if (u.side === 'enemy') {
    w.kills += 1;
    w.score += KILL_SCORE;
  }
}

/** Push one tile; blocked pushes deal 1 collision damage to both sides, water drowns enemies. */
export function pushUnit(w: Work, u: WorkUnit, dir: Dir): void {
  if (!w.rules.interactions || u.hp <= 0) return;
  const dest = stepTile(u.pos, dir);
  if (dest < 0) return;
  const blocker = unitAt(w, dest);
  const terrain = w.tiles[dest];
  if (blocker || terrain === MOUNTAIN || terrain === BUILDING) {
    w.tally.collisions += 1;
    emit(w, { type: 'collision', unitId: u.id, tile: dest });
    damageUnit(w, u, 1);
    if (blocker) damageUnit(w, blocker, 1);
    else damageBuilding(w, dest);
    return;
  }
  u.pos = dest;
  emit(w, { type: 'push', unitId: u.id, tile: dest });
  if (terrain === WATER && u.side === 'enemy') {
    w.tally.drowned += 1;
    emit(w, { type: 'drown', unitId: u.id, tile: dest });
    damageUnit(w, u, u.hp);
  }
}

/** First tile along `dir` holding a unit/building/mountain (or only an enemy when `enemiesOnly`). */
export function traceLine(w: Work, from: number, dir: Dir, enemiesOnly: boolean): number {
  for (let t = stepTile(from, dir); t >= 0; t = stepTile(t, dir)) {
    const u = unitAt(w, t);
    if (enemiesOnly) {
      if (u?.side === 'enemy') return t;
      continue;
    }
    if (u || w.tiles[t] === BUILDING || w.tiles[t] === MOUNTAIN) return t;
  }
  return -1;
}

export function fireWeapon(w: Work, shooter: WorkUnit, weapon: WeaponId, dir: Dir, range: number): void {
  const rule = w.rules.weapons[weapon];
  const target =
    rule.pattern === 'melee'
      ? stepTile(shooter.pos, dir)
      : rule.pattern === 'projectile'
        ? traceLine(w, shooter.pos, dir, rule.pierces)
        : stepTile(shooter.pos, dir, range);
  emit(w, { type: 'fire', unitId: shooter.id, tile: target, reason: weapon });
  if (target < 0) return;
  const victim = unitAt(w, target);
  if (victim && (victim.side === 'enemy' || rule.hurtsMechs)) {
    damageUnit(w, victim, rule.damage);
    if (rule.pushTarget) pushUnit(w, victim, dir);
  } else if (!victim && rule.hurtsBuildings) {
    damageBuilding(w, target);
  }
  if (!rule.pushSides) return;
  for (const d of DIRS) {
    const side = stepTile(target, d);
    const u = side < 0 ? undefined : unitAt(w, side);
    if (u) pushUnit(w, u, d);
  }
}

/** Tile an enemy of `type` standing on `pos` facing `dir` would strike on the current board. */
export function attackTileFrom(w: Work, type: EnemyType, pos: number, dir: Dir): number {
  const pattern = ENEMIES[type].pattern;
  if (pattern === 'melee') return stepTile(pos, dir);
  if (pattern === 'arc') return stepTile(pos, dir, 2);
  return traceLine(w, pos, dir, false);
}

/** Where an enemy's telegraphed attack lands right now (follows pushes unless interactions are off). */
export function enemyTarget(w: Work, e: WorkUnit): number {
  if (e.dir < 0) return -1;
  if (!w.rules.interactions) {
    if (e.lockMech === null) return e.lockTile;
    const mech = w.units.find((u) => u.id === e.lockMech && u.hp > 0);
    return mech ? mech.pos : -1;
  }
  return attackTileFrom(w, e.type as EnemyType, e.pos, e.dir as Dir);
}

/** Every living enemy attacks in spawn order. */
export function resolveEnemyAttacks(w: Work): void {
  const attackers = w.units.filter((u) => u.side === 'enemy');
  for (const e of attackers) {
    if (e.hp <= 0) continue;
    const target = enemyTarget(w, e);
    if (target < 0) continue;
    emit(w, { type: 'enemy-attack', unitId: e.id, tile: target });
    const victim = unitAt(w, target);
    const damage = ENEMIES[e.type as EnemyType].damage;
    if (!w.rules.interactions && e.lockMech === null) {
      // Interaction-free: every locked hit drains 1 grid, even on rubble, so attacks never overlap.
      if (w.tiles[target] === BUILDING) damageBuilding(w, target);
      else w.grid = Math.max(0, w.grid - 1);
      continue;
    }
    if (victim) {
      if (victim.side === 'enemy') {
        if (!w.rules.interactions) continue;
        w.tally.friendlyFire += 1;
      }
      damageUnit(w, victim, damage);
    } else {
      damageBuilding(w, target);
    }
  }
}

/** Emergence on an occupied marker: interactions on = occupant takes 1 and the spawn is cancelled. */
export function isSpawnBlocked(w: Work, tile: number): boolean {
  return w.rules.interactions && unitAt(w, tile) !== undefined;
}

export interface Forecast {
  readonly gridAfter: number;
  readonly mechHp: number;
  readonly mechsAlive: number;
  readonly enemyHp: number;
  readonly enemiesAlive: number;
  readonly openSpawns: number;
  readonly kills: number;
}

/**
 * Deterministic look at the coming enemy phase from what the board telegraphs: attacks, then
 * emergence blocking. Ignores luck rolls (they are not visible). Mutates `w` (pass a scratch copy).
 */
export function forecastEnemyPhase(w: Work, spawns: readonly number[]): Forecast {
  resolveEnemyAttacks(w);
  let openSpawns = 0;
  for (const tile of spawns) {
    const occupant = isSpawnBlocked(w, tile) ? unitAt(w, tile) : undefined;
    if (occupant) damageUnit(w, occupant, 1);
    else openSpawns += 1;
  }
  let mechHp = 0;
  let mechsAlive = 0;
  let enemyHp = 0;
  let enemiesAlive = 0;
  for (const u of w.units) {
    if (u.hp <= 0) continue;
    if (u.side === 'mech') {
      mechHp += u.hp;
      mechsAlive += 1;
    } else {
      enemyHp += u.hp;
      enemiesAlive += 1;
    }
  }
  return { gridAfter: w.grid, mechHp, mechsAlive, enemyHp, enemiesAlive, openSpawns, kills: w.kills };
}
