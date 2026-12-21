import type { Rules } from '../../../../game.js';

// Decimal coordinates store column first, then row. The lake runs from 11 to 77.
export const lakes = [
  { name: '月牙湾', camp: 44, penguins: [42, 62, 24, 26, 47, 77], reefs: [65, 56, 73] },
  { name: '星灯港', camp: 33, penguins: [31, 11, 53, 52, 36, 76, 73, 77], reefs: [14, 22, 72, 27] },
  { name: '长夜岬', camp: 44, penguins: [41, 21, 14, 12, 64, 66, 47, 17], reefs: [57, 52, 36, 51] },
];
export const directions = ['up', 'right', 'down', 'left'] as const;
export type Direction = typeof directions[number];
const stride = { up: -1, right: 10, down: 1, left: -10 };
export const allowance = 40;

export interface State {
  lake: number;
  position: number;
  waiting: readonly number[];
  aboard: number;
  remaining: number;
  last: { from: number; direction: Direction; aboard: number } | null;
}

export function rescued(s: State): number {
  return lakes[s.lake]!.penguins.length - s.waiting.length - s.aboard;
}

export function stop(s: State, direction: Direction): number {
  const { camp, reefs } = lakes[s.lake]!;
  let here = s.position;
  for (;;) {
    const next = here + stride[direction];
    if (next < 11 || next > 77 || next % 10 < 1 || next % 10 > 7 || reefs.includes(next)) return here;
    here = next;
    if (here === camp || (s.aboard < 2 && s.waiting.includes(here))) return here;
  }
}

function finished(s: State): boolean {
  return s.remaining === 0 || (!s.waiting.length && !s.aboard);
}

export const rules: Rules<State> = {
  openingPeriod: lakes.length,
  start(seed) {
    const lake = seed % lakes.length;
    const { camp, penguins } = lakes[lake]!;
    return { lake, position: camp, waiting: penguins, aboard: 0, remaining: allowance, last: null };
  },
  moves(s) {
    return finished(s) ? [] : directions.filter(direction => stop(s, direction) !== s.position);
  },
  apply(s, move) {
    const direction = directions.find(d => d === move);
    if (!direction || finished(s)) return s;
    const position = stop(s, direction);
    if (position === s.position) return s;
    const pickup = s.aboard < 2 && s.waiting.includes(position);
    return {
      lake: s.lake,
      position,
      waiting: pickup ? s.waiting.filter(p => p !== position) : s.waiting,
      aboard: position === lakes[s.lake]!.camp ? 0 : s.aboard + Number(pickup),
      remaining: s.remaining - 1,
      last: { from: s.position, direction, aboard: s.aboard },
    };
  },
  end(s) {
    if (!finished(s)) return null;
    const won = !s.waiting.length && !s.aboard;
    const count = rescued(s);
    return {
      won,
      title: won ? '全员回家，极光笑了！' : '雪橇停下了',
      detail: `用了 ${allowance - s.remaining} 步，获救 ${count}/${lakes[s.lake]!.penguins.length} 只，点亮 ${count} 盏营灯`,
      score: count,
    };
  },
};
