import type { Ending, Rules } from '../../../../game';

export type State = {
  readonly route: readonly number[];
  readonly step: number;
  readonly buds: number;
  readonly lights: number;
  readonly largest: number;
  readonly last: number;
  readonly burst: number;
  readonly rang: boolean;
};

export const posts = [1, 2, 3, 4, 5, 6, 7] as const;
export const bit = (post: number) => 1 << (post - 1);
const pairs = [[2, 4], [5, 7], [1, 5], [3, 6], [2, 7], [1, 4]] as const;
const normal = pairs.map(([a, b]) => bit(a) | bit(b));
const mirror = pairs.map(([a, b]) => bit(8 - b) | bit(8 - a));
const counts = Array.from({ length: 128 }, (_, n) => {
  let size = 0;
  for (; n; n &= n - 1) size++;
  return size;
});
export const count = (mask: number) => counts[mask]!;
export const boat = (state: State) => Math.min(5, Math.floor(state.step / 5));
export const remaining = (state: State) => Math.min(30 - state.step, 5 - state.step % 5);
export const illuminated = (state: State) => !!(state.lights & (1 << boat(state)));

// Each post has a bit. Expand only through immediate occupied neighbours.
export function segment(buds: number, hit: number): number {
  if (!(buds & hit)) return 0;
  let span = hit;
  for (let left = hit >> 1; left & buds; left >>= 1) span |= left;
  for (let right = hit << 1; right & buds; right <<= 1) span |= right;
  return span;
}

const choices = Array.from({ length: 128 }, (_, buds) => posts.map(post => {
  const size = count(segment(buds, bit(post)));
  return `${size === 0 ? 'hang' : size === 1 ? 'burst' : 'cascade'}-${post}`;
}));

function end(state: State): Ending | null {
  if (state.step < 30) return null;
  const score = count(state.lights);
  const won = score >= 5;
  const trace = state.route.map((_, i) => state.lights & (1 << i) ? '亮' : '暗').join(' · ');
  return {
    won, score,
    title: score === 6 ? '六船齐明，金柳满江' : won ? '五船灯火映江心' : '江灯未齐',
    detail: `同一场金雨淋到双旗，点亮了 ${score} 艘船。${won ? '已达五船！' : `还差 ${5 - score} 艘。`}\n${trace}`,
    chain: { label: '最长连爆', value: state.largest, unit: '架' },
  };
}

export const rules: Rules<State> = {
  openingPeriod: 2,
  start(seed) {
    const mirrored = !!(seed & 1);
    return {
      route: mirrored ? mirror : normal,
      buds: bit(2) | bit(4) | bit(6) | bit(mirrored ? 5 : 3),
      step: 0, lights: 0, largest: 0, last: 0, burst: 0, rang: false,
    };
  },
  moves(state) {
    return state.step === 30 ? [] : choices[state.buds]!;
  },
  apply(state, move) {
    const last = choices[state.buds]!.indexOf(move) + 1;
    if (!last || state.step === 30) throw new Error('无效的击打');
    const hit = bit(last);
    const burst = segment(state.buds, hit);
    const current = boat(state);
    const flags = state.route[current]!;
    const rang = (burst & flags) === flags && !illuminated(state);
    return {
      route: state.route, step: state.step + 1,
      buds: burst ? state.buds ^ burst : state.buds | hit,
      lights: rang ? state.lights | (1 << current) : state.lights,
      largest: Math.max(state.largest, count(burst)), last, burst, rang,
    };
  },
  end,
};
