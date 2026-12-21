import { bends } from './bends';

export const directions = { L: -1, R: 1, U: -10, D: 10 } as const;
export type Direction = keyof typeof directions;
export const turns = Object.keys(directions) as Direction[];

// A bridge is undirected. Its orientation never constrains the pup's return trip.
function bridge(a: number, b: number): number {
  return Math.min(a, b) * 100 + Math.max(a, b);
}
export const ends = (span: number) => [Math.floor(span / 100), span % 100] as const;

interface Board {
  level: number;
  big: number;
  stock: readonly number[];
  spans: readonly number[];
}
export interface Crossing extends Board {
  pup: number;
  steps: number;
  phase: 'playing' | 'stranded' | 'home';
}

export function start(level: number): Crossing {
  const bend = bends[level]!;
  return {
    level, big: bend.start, pup: bend.start, steps: 0, phase: 'playing',
    stock: bend.bundles, spans: bend.planks.map(([a, b]) => bridge(a, b)),
  };
}

export function landing(s: Board, dir: Direction): number | undefined {
  const dest = s.big + directions[dir];
  return bends[s.level]!.rocks.includes(dest) ? dest : undefined;
}

export function behind(s: Board, dir: Direction): number | undefined {
  if (!s.stock.includes(s.big)) return;
  const other = s.big - directions[dir];
  if (bends[s.level]!.rocks.includes(other) && !s.spans.includes(bridge(s.big, other))) return other;
}

function leap(s: Board, dir: Direction, dest: number): Board {
  const other = behind(s, dir);
  if (other === undefined) return { level: s.level, big: dest, stock: s.stock, spans: s.spans };
  return {
    level: s.level, big: dest, stock: s.stock.filter(id => id !== s.big),
    spans: [...s.spans, bridge(s.big, other)],
  };
}

/** Returns the actual crossing, including both ends. No route means the pup waits. */
export function walk(spans: readonly number[], from: number, to: number): number[] | undefined {
  const prev = new Map([[from, from]]);
  for (const p of prev.keys()) {
    if (p === to) {
      const route = [to];
      for (let at = to; at !== from;) {
        at = prev.get(at)!;
        route.push(at);
      }
      return route.reverse();
    }
    for (const span of spans) {
      const a = Math.floor(span / 100), b = span % 100;
      if (a !== p && b !== p) continue;
      const next = a + b - p;
      if (!prev.has(next)) prev.set(next, p);
    }
  }
}

// The pup never leaves the connected component of its start. Bridges only accumulate,
// so reachability needs neither its location inside that component nor the step count.
export function advice(s: Board): Direction | undefined {
  const bend = bends[s.level]!;
  const queue: { board: Board; first?: Direction }[] = [{ board: s }];
  const visited = new Set<string>();
  for (const { board, first } of queue) {
    const key = `${board.big}:${board.stock}:${[...board.spans].sort().join(',')}`;
    if (visited.has(key)) continue;
    visited.add(key);
    if (board.big === bend.home && walk(board.spans, bend.start, bend.home)) return first;
    for (const dir of turns) {
      const dest = landing(board, dir);
      if (dest !== undefined) queue.push({ board: leap(board, dir, dest), first: first ?? dir });
    }
  }
}

export function jump(s: Crossing, dir: Direction): Crossing {
  const dest = landing(s, dir);
  if (s.phase !== 'playing' || dest === undefined) throw new Error('无法从这里起跳');
  const next = leap(s, dir, dest);
  const laid = next.spans !== s.spans;
  let pup = s.pup;
  if (walk(next.spans, pup, dest)) pup = dest;
  else if (laid && walk(next.spans, pup, s.big)) pup = s.big;
  const home = dest === bends[s.level]!.home && pup === dest;
  // A hop that spends nothing is reversible and cannot create a dead end.
  const phase = home ? 'home' : laid && !advice(next) ? 'stranded' : 'playing';
  return { ...next, pup, steps: s.steps + 1, phase };
}
