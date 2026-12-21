import type { Rules, Ending } from '../../../../game';

export const directions = ['up', 'right', 'down', 'left'] as const;
export type Direction = typeof directions[number];
export const dx = { up: 0, right: 1, down: 0, left: -1 };
export const dy = { up: -1, right: 0, down: 1, left: 0 };
export const limit = 20;

export interface Leg {
  readonly from: number;
  readonly to: number;
  readonly direction: Direction;
  readonly distance: number;
  readonly bloom: boolean;
}

export interface State {
  readonly tips: readonly (Direction | null)[];
  readonly guide: Direction;
  readonly open: number;
  readonly at: number;
  readonly count: number;
  readonly hits: number;
  readonly best: number;
  readonly flight: readonly Leg[];
}

const curls = [
  [1, 4, 6, 9, 12, 16, 20],
  [1, 3, 6, 8, 12, 15, 20],
  [2, 4, 5, 9, 11, 16, 19],
];

export function neighbor(cell: number, d: Direction): number {
  const x = cell % 5 + dx[d];
  const y = Math.floor(cell / 5) + dy[d];
  return x < 0 || x > 4 || y < 0 || y > 4 ? -1 : y * 5 + x;
}

export function spiral(first: Direction, clockwise: boolean): Direction[] {
  const path: Direction[] = [];
  let index = directions.indexOf(first);
  for (const length of [1, 1, 2, 2, 3, 3, 4, 4, 4]) {
    for (let i = 0; i < length; i++) path.push(directions[index]!);
    index = (index + (clockwise ? 1 : 3)) % 4;
  }
  return path;
}

function start(seed: number): State {
  const layout = (seed >>> 0) % 24;
  const orientation = Math.floor(layout / 3);
  const mirrored = orientation >= 4;
  const guide = directions[((mirrored ? 3 : 1) + orientation) % 4]!;
  const path = spiral(guide, !mirrored);
  const tips = Array<Direction | null>(25).fill(null);
  let cell = 12;
  for (let i = 0; i < path.length; i++) {
    cell = neighbor(cell, path[i]!);
    if (curls[layout % 3]!.includes(i + 1)) tips[cell] = path[i + 1]!;
  }
  return { tips, guide, open: 1 << 12, at: 12, count: 1, hits: 0, best: 0, flight: [] };
}

export function ray(open: number, from: number, direction: Direction): Leg {
  let to = from;
  let distance = 0;
  for (;;) {
    const next = neighbor(to, direction);
    if (next < 0) return { from, to, direction, distance, bloom: false };
    to = next;
    distance++;
    if (!(open & (1 << to))) return { from, to, direction, distance, bloom: true };
  }
}

export function action(state: State, leg: Leg): string {
  const kind = !leg.bloom ? 'coast' : state.tips[leg.to] ? 'relay' : leg.distance > 1 ? 'glide' : 'bloom';
  return `${kind}-${leg.direction}`;
}

export function opened(flight: readonly Leg[]): number {
  return flight.length - (flight.length && !flight[flight.length - 1]!.bloom ? 1 : 0);
}

function moves(state: State): string[] {
  const available: string[] = [];
  if (state.count === 25 || state.hits === limit) return available;
  for (const d of directions) {
    if (neighbor(state.at, d) >= 0) available.push(action(state, ray(state.open, state.at, d)));
  }
  return available;
}

function apply(state: State, move: string): State {
  let direction: Direction | null = move.slice(move.indexOf('-') + 1) as Direction;
  const flight: Leg[] = [];
  let { open, at } = state;
  while (direction) {
    const leg = ray(open, at, direction);
    flight.push(leg);
    at = leg.to;
    if (!leg.bloom) break;
    open |= 1 << at;
    direction = state.tips[at] ?? null;
  }
  const gained = opened(flight);
  return {
    tips: state.tips, guide: state.guide, open, at, flight, count: state.count + gained,
    hits: state.hits + 1, best: Math.max(state.best, gained),
  };
}

function end(state: State): Ending | null {
  const won = state.count === 25;
  if (!won && state.hits < limit) return null;
  return {
    won,
    title: won ? '花海盛开' : `还差 ${25 - state.count} 朵`,
    detail: `${won ? '全园开花' : '击数用尽'}，已开 ${state.count}/25 朵，已用 ${state.hits} 击，单击最多开 ${state.best} 朵。`,
    score: state.count * 100 + (limit - state.hits) * 10 + state.best,
    chain: { label: '单击最多开花', value: state.best, unit: '朵' },
  };
}

export const rules: Rules<State> = { openingPeriod: 24, start, moves, apply, end };
