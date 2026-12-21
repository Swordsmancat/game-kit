import type { Rules, Ending } from '../../../../game';

export const directions = ['left', 'up', 'down', 'right'] as const;
export type Direction = typeof directions[number];
export const cols = 13;
export const startPoint = 4 * cols;
export const beacon = startPoint + 12;
export const gates = [startPoint + 2, startPoint + 6, startPoint + 10];
const delta = { left: -1, up: -cols, down: cols, right: 1 };

export type State = {
  readonly seed: number;
  readonly flags: readonly number[];
  readonly collected: number;
  readonly steps: number;
  readonly route: readonly number[];
  readonly tail: readonly number[];
  readonly loops: readonly (readonly number[])[];
  readonly caught: number;
  readonly best: number;
  readonly glide: boolean;
};

export function head(s: State) {
  return s.route[s.route.length - 1]!;
}

export function count(mask: number) {
  let n = 0;
  while (mask) {
    mask &= mask - 1;
    n++;
  }
  return n;
}

export function totals(mask: number) {
  return [count(mask & 7), count(mask & 56), count(mask & 448)] as const;
}

export function ready(mask: number) {
  return totals(mask).every(n => n >= 2);
}

function start(seed: number): State {
  const flags: number[] = [];
  for (let group = 0; group < 3; group++) {
    const bits = seed >>> (group * 2);
    const x = 1 + group * 4;
    const below = (group === 1) !== Boolean(bits & 1);
    const row = cols * (below ? 4 : 3);
    flags.push(row + x, row + x + 1, row + (below ? cols : -cols) + x + (bits & 2 ? 0 : 1));
  }
  return { seed, flags, steps: 32, collected: 0, route: [startPoint], tail: [], loops: [], caught: 0, best: 0, glide: false };
}

function end(s: State): Ending | null {
  const won = head(s) === beacon && ready(s.collected);
  if (!won && s.steps > 0) return null;
  const [red, yellow, blue] = totals(s.collected);
  const n = red + yellow + blue;
  const stars = won ? (n === 9 ? 3 : n >= 7 ? 2 : 1) : 0;
  const reason = won ? '三色齐备，飞抵灯塔' : ready(s.collected) ? '步数用尽，未抵达灯塔' : '步数用尽，未集齐每色两面';
  return {
    won, score: stars,
    title: won ? `${['', '一', '二', '三'][stars]}星巡游成功` : '巡游未完成',
    detail: `${reason}。收旗 ${n}/9（红 ${red} · 黄 ${yellow} · 蓝 ${blue}），余 ${s.steps} 步。`,
    chain: { label: '单圈最多', value: s.best, unit: '面' },
  };
}

function moves(s: State) {
  if (end(s)) return [];
  const p = head(s);
  return directions.filter(d => {
    switch (d) {
      case 'left': return p % cols > 0;
      case 'right': return p % cols < cols - 1;
      case 'up': return p >= cols;
      case 'down': return p < 8 * cols;
    }
  });
}

// Each vertical unit edge toggles the cells to its left on that row.
function inside(loop: readonly number[], flags: readonly number[]) {
  let mask = 0;
  for (let i = 1; i < loop.length; i++) {
    const a = loop[i - 1]!, b = loop[i]!;
    if (Math.abs(a - b) !== cols) continue;
    const top = Math.min(a, b);
    const row = top - top % cols;
    for (let j = 0; j < flags.length; j++) {
      const cell = flags[j]!;
      if (cell >= row && cell < top) mask ^= 1 << j;
    }
  }
  return mask;
}

export function fly(s: State, d: Direction): State {
  const first = head(s) + delta[d];
  const glide = d === 'right' && gates.includes(first);
  const route = [...s.route];
  const tail = [...s.tail];
  const loops: number[][] = [];
  let collected = s.collected;
  let best = s.best;
  for (let p = first; p <= first + Number(glide); p++) {
    tail.push(route[route.length - 1]!);
    route.push(p);
    const hit = tail.lastIndexOf(p);
    if (hit >= 0) {
      const loop = tail.splice(hit);
      loop.push(p);
      loops.push(loop);
      if (loop.length > 3) {
        const gained = inside(loop, s.flags) & ~collected;
        best = Math.max(best, count(gained));
        collected |= gained;
      }
    } else if (tail.length > 10) tail.shift();
  }
  return { seed: s.seed, flags: s.flags, steps: s.steps - 1, route, tail, loops, glide,
    collected, caught: collected ^ s.collected, best };
}

export const rules: Rules<State> = {
  openingPeriod: 64,
  start, moves, end,
  apply(s, move) {
    const d = moves(s).find(dir => dir === move);
    return d ? fly(s, d) : s;
  },
};
