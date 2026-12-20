/**
 * Into the Breach calibration mini: board geometry (steps, lines, reachability). ZERO DOM / ZERO Node I/O.
 */
import { BOARD_SIZE, GROUND, WATER, type Dir, type Terrain } from './types';

const DX = [0, 1, 0, -1] as const;
const DY = [-1, 0, 1, 0] as const;

export function tileX(tile: number): number {
  return tile % BOARD_SIZE;
}

export function tileY(tile: number): number {
  return Math.floor(tile / BOARD_SIZE);
}

/** Tile `distance` steps from `tile` along `dir`, or -1 off the board. */
export function stepTile(tile: number, dir: Dir, distance = 1): number {
  const x = tileX(tile) + DX[dir] * distance;
  const y = tileY(tile) + DY[dir] * distance;
  if (x < 0 || y < 0 || x >= BOARD_SIZE || y >= BOARD_SIZE) return -1;
  return y * BOARD_SIZE + x;
}

export function manhattan(a: number, b: number): number {
  return Math.abs(tileX(a) - tileX(b)) + Math.abs(tileY(a) - tileY(b));
}

/**
 * Tiles reachable within `move` orthogonal steps, BFS order (start first).
 * `passable(tile)` gates stepping through; `endable(tile)` gates stopping.
 */
export function reachableTiles(
  start: number,
  move: number,
  passable: (tile: number) => boolean,
  endable: (tile: number) => boolean,
): number[] {
  const seen = new Set<number>([start]);
  const out = [start];
  let frontier = [start];
  for (let depth = 0; depth < move; depth += 1) {
    const next: number[] = [];
    for (const tile of frontier) {
      for (let d = 0; d < 4; d += 1) {
        const n = stepTile(tile, d as Dir);
        if (n < 0 || seen.has(n) || !passable(n)) continue;
        seen.add(n);
        next.push(n);
        if (endable(n)) out.push(n);
      }
    }
    frontier = next;
  }
  return out;
}

/** Mechs walk on ground and wade through water; enemies only walk on ground. */
export function walkableFor(side: 'mech' | 'enemy', terrain: Terrain): boolean {
  return terrain === GROUND || (side === 'mech' && terrain === WATER);
}
