/**
 * Into the Breach calibration mini: enemy side — emergence, move-and-telegraph planning, spawn markers.
 * Runs during the enemy phase on a `Work` scratch copy. ZERO DOM / ZERO Node I/O.
 */
import type { Rng } from '@game-kit/core';
import { manhattan, reachableTiles, tileX } from './board';
import { attackTileFrom, damageUnit, emit, isSpawnBlocked, unitAt, type Work, type WorkUnit } from './combat';
import { ENEMIES, ENEMY_POOL } from './content';
import { BUILDING, DIRS, GROUND, TILE_COUNT, type Dir, type EnemyType } from './types';

function targetValue(w: Work, tile: number): number {
  if (tile < 0) return 0;
  const victim = unitAt(w, tile);
  if (victim) return victim.side === 'mech' ? 6 : -4;
  return w.tiles[tile] === BUILDING ? 10 : 0;
}

function nearestBuildingDistance(w: Work, tile: number): number {
  let best = 99;
  for (let t = 0; t < TILE_COUNT; t += 1) {
    if (w.tiles[t] === BUILDING) best = Math.min(best, manhattan(t, tile));
  }
  return best;
}

function isFreeGround(w: Work, tile: number): boolean {
  return w.tiles[tile] === GROUND && unitAt(w, tile) === undefined;
}

/** Each enemy, in spawn order, moves and locks the attack that hits the most valuable tile. */
export function planEnemies(w: Work, rng: Rng): void {
  for (const e of w.units) {
    if (e.side !== 'enemy' || e.hp <= 0) continue;
    const type = e.type as EnemyType;
    const origin = e.pos;
    const free = (t: number): boolean => isFreeGround(w, t);
    const options = reachableTiles(origin, ENEMIES[type].move, free, free);
    let best = -Infinity;
    let picks: { pos: number; dir: Dir }[] = [];
    for (const pos of options) {
      e.pos = pos;
      const approach = -0.01 * nearestBuildingDistance(w, pos);
      for (const dir of DIRS) {
        const value = targetValue(w, attackTileFrom(w, type, pos, dir)) + approach;
        if (value > best) {
          best = value;
          picks = [{ pos, dir }];
        } else if (value === best) {
          picks.push({ pos, dir });
        }
      }
    }
    const pick = picks[rng.int(picks.length)]!;
    e.pos = pick.pos;
    e.dir = pick.dir;
    lockTarget(w, e);
  }
}

/** Interaction-free rules freeze the intended victim at planning time. */
function lockTarget(w: Work, e: WorkUnit): void {
  e.lockTile = -1;
  e.lockMech = null;
  if (w.rules.interactions || e.dir < 0) return;
  const tile = attackTileFrom(w, e.type as EnemyType, e.pos, e.dir as Dir);
  if (tile < 0) return;
  const victim = unitAt(w, tile);
  if (victim?.side === 'mech') e.lockMech = victim.id;
  else if (!victim && w.tiles[tile] === BUILDING) e.lockTile = tile;
}

/** Random free ground tiles in the back half (x >= minX), telegraphed one turn ahead. */
export function pickSpawnTiles(w: Work, count: number, minX: number, rng: Rng): number[] {
  const candidates: number[] = [];
  for (let t = 0; t < TILE_COUNT; t += 1) {
    if (tileX(t) >= minX && isFreeGround(w, t)) candidates.push(t);
  }
  const out: number[] = [];
  while (out.length < count && candidates.length > 0) {
    out.push(candidates.splice(rng.int(candidates.length), 1)[0]!);
  }
  return out;
}

function nearestFreeGround(w: Work, tile: number): number {
  let best = -1;
  let bestDistance = Infinity;
  for (let t = 0; t < TILE_COUNT; t += 1) {
    const d = manhattan(t, tile);
    if (d < bestDistance && isFreeGround(w, t)) {
      best = t;
      bestDistance = d;
    }
  }
  return best;
}

/** Enemies emerge from markers; returns the next free enemy id. */
export function emerge(w: Work, spawns: readonly number[], nextEnemyId: number, rng: Rng): number {
  let nextId = nextEnemyId;
  for (const marker of spawns) {
    if (isSpawnBlocked(w, marker)) {
      const occupant = unitAt(w, marker)!;
      w.tally.spawnsBlocked += 1;
      emit(w, { type: 'spawn-blocked', unitId: occupant.id, tile: marker });
      damageUnit(w, occupant, 1);
      continue;
    }
    const tile = unitAt(w, marker) ? nearestFreeGround(w, marker) : marker;
    if (tile < 0) continue;
    const type = rng.pick(ENEMY_POOL);
    const id = `e${nextId}`;
    nextId += 1;
    w.units.push({
      id,
      side: 'enemy',
      type,
      pos: tile,
      hp: ENEMIES[type].hp + w.rules.enemyHpBonus,
      acted: false,
      dir: -1,
      lockTile: -1,
      lockMech: null,
    });
    emit(w, { type: 'spawn', unitId: id, tile });
  }
  return nextId;
}
