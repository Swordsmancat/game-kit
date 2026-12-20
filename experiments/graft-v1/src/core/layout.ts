import { Rng, mixSeed } from '@game-kit/core';
import { cell, horizontal, junction, strokes, vertical } from './crown';

/** The finished grid has nine rooms. Preserve a two-flower ring, leave its
 * divider and two long extensions open, then span the remaining junctions. */
export function layout(seed: number) {
  const rng = new Rng(mixSeed(seed, 4, 9));
  const transpose = rng.chance(50);
  const reflect = rng.chance(50);
  const xs = [0, 1, 2, 4];
  const omitted = rng.range(1, 3);
  const ys = [0, 1, 2, 3, 4].filter(y => y !== omitted);
  const ring = rng.pick(ys.filter(y => y < 4 && y + 1 !== omitted));
  function orient(x: number, y: number, size: number, index: (x: number, y: number) => number) {
    const col = reflect ? size - x : x;
    return transpose ? index(y, col) : index(col, y);
  }

  let flowers = 0;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const x = rng.range(xs[col]!, xs[col + 1]! - 1);
      const y = rng.range(ys[row]!, ys[row + 1]! - 1);
      flowers |= 1 << orient(x, y, 3, cell);
    }
  }

  const branches = Array<boolean>(40).fill(false);
  const group = Array.from({ length: 25 }, (_, i) => i);
  let nodes = 0;
  function join(edge: number, required: boolean) {
    const points = strokes[edge]!.points;
    const a = group[31 - Math.clz32(points)]!;
    const b = group[31 - Math.clz32(points & -points)]!;
    if (a === b && !required) return;
    branches[edge] = true;
    nodes |= points;
    for (let i = 0; i < group.length; i++) if (group[i] === b) group[i] = a;
  }

  const candidates: number[] = [];
  function add(x: number, y: number, across: boolean, onRing: boolean) {
    const start = orient(x, y, 4, junction);
    const end = orient(x + Number(across), y + Number(!across), 4, junction);
    const first = Math.min(start, end);
    const edge = (across !== transpose ? horizontal : vertical)(first % 5, Math.floor(first / 5));
    if (onRing) join(edge, true);
    else candidates.push(edge);
  }
  for (const y of ys) {
    const onRing = y === ring || y === ring + 1;
    for (let x = 0; x < (onRing ? 2 : 4); x++) add(x, y, true, onRing);
  }
  for (const x of xs) {
    for (let y = 0; y < 4; y++) {
      if (y === ring && x === 1) continue;
      add(x, y, false, y === ring && x <= 2);
    }
  }
  while (candidates.length) {
    const i = rng.int(candidates.length);
    const edge = candidates[i]!;
    candidates[i] = candidates[candidates.length - 1]!;
    candidates.pop();
    join(edge, false);
  }
  return { flowers, branches, nodes };
}
