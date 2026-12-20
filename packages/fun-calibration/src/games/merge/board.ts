/**
 * Merge jar physics stand-in: a dropped fruit falls to the top of its column, rolls off a
 * ledge two or more cells high, and any two touching equal fruits fuse into the next tier
 * at the active fruit's spot; fruits above fall and further fusions cascade.
 * Pure, deterministic, no randomness. ZERO DOM / ZERO Node I/O.
 */
import { MAX_TIER, flatJuicePoints, type MergeRules } from './content';
import type { Jar, Placement } from './types';

type MutableJar = number[][];

function cell(jar: MutableJar, c: number, i: number): number | undefined {
  return jar[c]?.[i];
}

/** Column the fruit settles in: it keeps rolling toward a neighbour at least two cells lower. */
export function rollColumn(jar: Jar, column: number): number {
  let col = column;
  for (;;) {
    let best = col;
    let bestHeight = (jar[col]?.length ?? 0) - 1;
    for (const n of [col - 1, col + 1]) {
      const h = jar[n]?.length;
      if (h !== undefined && h < bestHeight) {
        best = n;
        bestHeight = h;
      }
    }
    if (best === col) return col;
    col = best;
  }
}

/** Equal-tier neighbour of (c, i): below, left, right, then above. */
function partnerOf(jar: MutableJar, c: number, i: number): readonly [number, number] | null {
  const t = cell(jar, c, i);
  if (t === undefined || t >= MAX_TIER) return null;
  if (cell(jar, c, i - 1) === t) return [c, i - 1];
  if (cell(jar, c - 1, i) === t) return [c - 1, i];
  if (cell(jar, c + 1, i) === t) return [c + 1, i];
  if (cell(jar, c, i + 1) === t) return [c, i + 1];
  return null;
}

/** First cell (bottom-up, left-to-right) that has an equal neighbour. */
function findPair(jar: MutableJar): readonly [number, number] | null {
  let height = 0;
  for (const col of jar) height = Math.max(height, col.length);
  for (let i = 0; i < height; i++) {
    for (let c = 0; c < jar.length; c++) {
      if (cell(jar, c, i) !== undefined && partnerOf(jar, c, i)) return [c, i];
    }
  }
  return null;
}

/** Fuses (c, i) with its partner; returns where the new fruit sits. */
function fuse(jar: MutableJar, c: number, i: number, pc: number, pi: number, tier: number): readonly [number, number] {
  const col = jar[c]!;
  if (pc === c) {
    const lo = Math.min(i, pi);
    col.splice(lo, 2, tier);
    return [c, lo];
  }
  jar[pc]!.splice(pi, 1);
  col[i] = tier;
  return [c, i];
}

interface Cascade {
  merges: number;
  points: number;
  topCreated: number;
  createdMask: number;
}

/** Resolves all fusions starting from the active fruit, then any pair left on the board. */
function cascade(jar: MutableJar, start: readonly [number, number] | null, acc: Cascade): void {
  let active = start;
  while (active) {
    const [c, i] = active;
    const partner = partnerOf(jar, c, i);
    if (!partner) {
      active = findPair(jar);
      continue;
    }
    const tier = cell(jar, c, i)! + 1;
    active = fuse(jar, c, i, partner[0], partner[1], tier);
    acc.merges += 1;
    acc.points += tier;
    acc.topCreated = Math.max(acc.topCreated, tier);
    acc.createdMask |= 1 << (tier - 1);
  }
}

/** Places one fruit into the jar under the given rules. Never mutates `jar`. */
export function placePiece(jar: Jar, tier: number, column: number, rules: MergeRules): Placement {
  if (rules.flat) {
    return {
      jar,
      landed: column,
      merges: 0,
      points: flatJuicePoints(column, tier),
      topCreated: 0,
      createdMask: 1 << (tier - 1),
      overflow: false,
    };
  }
  const work: MutableJar = jar.map((col) => col.slice());
  const acc: Cascade = { merges: 0, points: 0, topCreated: 0, createdMask: 0 };
  let landed = column;
  let start: readonly [number, number];
  if (column === rules.goldenColumn) {
    const col = work[column]!;
    const top = col.pop() ?? 0;
    const fused = Math.min(MAX_TIER, Math.max(top, tier) + 1);
    col.push(fused);
    acc.merges = 1;
    acc.points = fused * rules.goldenPointMultiplier;
    acc.topCreated = fused;
    acc.createdMask = 1 << (fused - 1);
    start = [column, col.length - 1];
  } else {
    landed = rollColumn(work, column);
    const col = work[landed]!;
    col.push(tier);
    start = [landed, col.length - 1];
  }
  cascade(work, start, acc);
  return {
    jar: work,
    landed,
    merges: acc.merges,
    points: acc.points,
    topCreated: acc.topCreated,
    createdMask: acc.createdMask,
    overflow: work.some((col) => col.length > rules.rows),
  };
}

/** Tier-weighted mass of the jar (grape = 1, each tier doubles). */
export function jarMass(jar: Jar): number {
  let mass = 0;
  for (const col of jar) for (const t of col) mass += 2 ** (t - 1);
  return mass;
}

export function jarHeight(jar: Jar): number {
  let h = 0;
  for (const col of jar) h = Math.max(h, col.length);
  return h;
}
