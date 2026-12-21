import type { Rules } from '../../../../game';

export const directions = ['up', 'right', 'down', 'left'] as const;
export type Direction = typeof directions[number];
export const allowance = 14;
export const columns = 7;
export const cells = columns * 5;
export const total = 6;
const initial = (1 << total) - 1;
const stride = { up: -columns, right: 1, down: columns, left: -1 };
export const column = (cell: number) => cell % columns;
export const row = (cell: number) => Math.floor(cell / columns);

function lake(alternate: boolean, mirror: boolean) {
  const reflect = (cell: number) => mirror ? cell + columns - 1 - 2 * column(cell) : cell;
  const rocks = [alternate ? 19 : 8, 33].map(reflect);
  const flock = [0, 6, 16, alternate ? 11 : 18, 30, 32].map(reflect);
  const footprint = Array<number>(cells).fill(0);
  flock.forEach((cell, i) => { footprint[cell] = 1 << i; });
  // The direction and obstacles are fixed. Only occupied stops change during play.
  const paths = Array.from({ length: cells }, (_, from) => {
    const ray = (d: Direction) => {
      const result: number[] = [];
      for (let to = from + stride[d]; to >= 0 && to < cells && !rocks.includes(to); to += stride[d]) {
        if (Math.abs(stride[d]) === 1 && row(to) !== row(from)) break;
        result.push(to);
        if (to === reflect(2)) break;
      }
      return result;
    };
    return { up: ray('up'), right: ray('right'), down: ray('down'), left: ray('left') };
  });
  return { start: reflect(14), camp: reflect(2), rocks, flock, footprint, paths };
}

export const lakes = [lake(false, false), lake(true, false), lake(false, true), lake(true, true)];
export type Lake = typeof lakes[number];
export type State = {
  lake: number;
  position: number;
  waiting: number;
  aboard: number;
  home: number;
  left: number;
  last: { direction: Direction; from: number; pickup: boolean; delivered: number } | null;
};

export function stop(board: Lake, position: number, waiting: number, direction: Direction) {
  let end = position;
  for (const cell of board.paths[position]![direction]) {
    end = cell;
    if (board.footprint[cell]! & waiting) break;
  }
  return end;
}

export function remaining(s: State) {
  const guests = total - s.aboard - s.home;
  return [guests ? `湖上还有 ${guests} 只` : '', s.aboard ? `车上还有 ${s.aboard} 只` : ''].filter(Boolean).join('，');
}

export function moves(s: State) {
  if (!s.left || s.home === total) return [];
  const paths = lakes[s.lake]!.paths[s.position]!;
  return directions.filter(d => paths[d].length);
}

export const rules: Rules<State> = {
  openingPeriod: lakes.length,
  start(seed) {
    const lake = seed % lakes.length;
    return { lake, position: lakes[lake]!.start, waiting: initial, home: 0, aboard: 0, left: allowance, last: null };
  },
  moves,
  apply(s, move) {
    const direction = directions.find(d => d === move);
    if (!direction || !s.left || s.home === total) return s;
    const board = lakes[s.lake]!;
    const position = stop(board, s.position, s.waiting, direction);
    if (position === s.position) return s;
    const bit = board.footprint[position]! & s.waiting;
    const delivered = position === board.camp ? s.aboard : 0;
    return {
      lake: s.lake, position, waiting: s.waiting ^ bit, home: s.home + delivered,
      aboard: s.aboard + Number(!!bit) - delivered, left: s.left - 1,
      last: { direction, from: s.position, pickup: !!bit, delivered },
    };
  },
  end(s) {
    const won = s.home === total;
    if (!won && s.left) return null;
    return { won, score: s.home * 100 + s.left,
      title: won ? '六只都到家了' : '划数用完',
      detail: won ? `营灯全亮了，共用 ${allowance - s.left} 划。` : `到家 ${s.home} 只，${remaining(s)}。接走后，原来的脚印不再刹车。` };
  },
};
