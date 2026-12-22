/**
 * Pure BFS shortest-path distance field & live path-preview engine for Maze Forge.
 * Enforces legal maze building (never completely seals off any spawn or living enemy).
 */
import { GRID_COLS, GRID_ROWS, type EnemyEntity, type TileTerrain, type TowerEntity } from './types';

export function idxOf(col: number, row: number): number {
  return row * GRID_COLS + col;
}

export function inBounds(col: number, row: number): boolean {
  return col >= 0 && col < GRID_COLS && row >= 0 && row < GRID_ROWS;
}

const DIRS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Build blocked bitmask array from static rocks + towers + optional hypothetical block. */
export function buildBlockedGrid(
  terrain: readonly TileTerrain[],
  towers: readonly TowerEntity[],
  extraBlocked?: { col: number; row: number } | null,
): Uint8Array {
  const blocked = new Uint8Array(GRID_COLS * GRID_ROWS);
  for (let i = 0; i < terrain.length; i++) {
    if (terrain[i] === 'rock') blocked[i] = 1;
  }
  for (const t of towers) {
    blocked[idxOf(t.col, t.row)] = 1;
  }
  if (extraBlocked && inBounds(extraBlocked.col, extraBlocked.row)) {
    blocked[idxOf(extraBlocked.col, extraBlocked.row)] = 1;
  }
  return blocked;
}

/** Multi-source reverse BFS from Core outward; returns integer step distance to Core (Infinity = blocked/unreachable). */
export function computeDistanceField(
  core: { col: number; row: number },
  blocked: Uint8Array,
): number[] {
  const dist = new Array<number>(GRID_COLS * GRID_ROWS).fill(Infinity);
  const startIdx = idxOf(core.col, core.row);
  if (blocked[startIdx]) return dist;

  const queue = new Int32Array(GRID_COLS * GRID_ROWS);
  let head = 0;
  let tail = 0;
  dist[startIdx] = 0;
  queue[tail++] = startIdx;

  while (head < tail) {
    const cur = queue[head++]!;
    const cx = cur % GRID_COLS;
    const cy = (cur - cx) / GRID_COLS;
    const nextDist = dist[cur]! + 1;

    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!inBounds(nx, ny)) continue;
      const nIdx = idxOf(nx, ny);
      if (blocked[nIdx] || dist[nIdx]! <= nextDist) continue;
      dist[nIdx] = nextDist;
      queue[tail++] = nIdx;
    }
  }
  return dist;
}

/** Trace a smooth discrete path from a start tile to the Core along the distance field. */
export function tracePathFrom(
  start: { col: number; row: number },
  distField: readonly number[],
): Array<{ col: number; row: number }> {
  const path: Array<{ col: number; row: number }> = [];
  if (!inBounds(start.col, start.row)) return path;
  let cx = start.col;
  let cy = start.row;
  let d = distField[idxOf(cx, cy)]!;
  if (!Number.isFinite(d)) return path;
  path.push({ col: cx, row: cy });

  let guard = GRID_COLS * GRID_ROWS;
  while (d > 0 && guard-- > 0) {
    let bestX = cx;
    let bestY = cy;
    let bestD = d;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!inBounds(nx, ny)) continue;
      const nd = distField[idxOf(nx, ny)]!;
      if (nd < bestD) {
        bestD = nd;
        bestX = nx;
        bestY = ny;
      }
    }
    if (bestD === d) break;
    cx = bestX;
    cy = bestY;
    d = bestD;
    path.push({ col: cx, row: cy });
  }
  return path;
}

/** Validate whether placing a structure at (col, row) is legal (on empty/brazier? No, braziers amplify shots passing over them, empty tiles hold structures, never blocks any spawn or enemy!). */
export function previewPlacement(
  terrain: readonly TileTerrain[],
  towers: readonly TowerEntity[],
  spawns: readonly { col: number; row: number }[],
  core: { col: number; row: number },
  enemies: readonly EnemyEntity[],
  col: number,
  row: number,
): {
  legal: boolean;
  reason?: string;
  distField: number[];
  meanPathLength: number;
} {
  const currentBlocked = buildBlockedGrid(terrain, towers);
  const currentField = computeDistanceField(core, currentBlocked);
  const currentMean =
    spawns.reduce((acc, s) => acc + (currentField[idxOf(s.col, s.row)] ?? 0), 0) / Math.max(1, spawns.length);

  if (!inBounds(col, row)) {
    return { legal: false, reason: '超出网格', distField: currentField, meanPathLength: currentMean };
  }
  const t = terrain[idxOf(col, row)]!;
  if (t !== 'empty') {
    return {
      legal: false,
      reason: t === 'brazier' ? '火盆增幅格（光束/炮弹经过自动强化，不可建塔）' : '不可建造格',
      distField: currentField,
      meanPathLength: currentMean,
    };
  }
  if (towers.some((tw) => tw.col === col && tw.row === row)) {
    return { legal: false, reason: '已有建筑', distField: currentField, meanPathLength: currentMean };
  }
  // Never build directly on top of a walking enemy
  for (const e of enemies) {
    if (e.hp > 0 && Math.floor(e.x) === col && Math.floor(e.y) === row) {
      return { legal: false, reason: '怪物正经过此格', distField: currentField, meanPathLength: currentMean };
    }
  }

  const nextBlocked = buildBlockedGrid(terrain, towers, { col, row });
  const nextField = computeDistanceField(core, nextBlocked);
  for (const sp of spawns) {
    if (!Number.isFinite(nextField[idxOf(sp.col, sp.row)]!)) {
      return { legal: false, reason: '不能完全封死怪物通路！', distField: currentField, meanPathLength: currentMean };
    }
  }
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const ec = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(e.x)));
    const er = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(e.y)));
    if (!Number.isFinite(nextField[idxOf(ec, er)]!)) {
      return { legal: false, reason: '不能困死场上怪物！', distField: currentField, meanPathLength: currentMean };
    }
  }

  const nextMean =
    spawns.reduce((acc, s) => acc + (nextField[idxOf(s.col, s.row)] ?? 0), 0) / Math.max(1, spawns.length);
  return { legal: true, distField: nextField, meanPathLength: nextMean };
}
