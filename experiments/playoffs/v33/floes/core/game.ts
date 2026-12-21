import type { Rules } from '../../core/types';
import { adjacent, advance, drift, start, type Snow } from '../../snow/turn';

export type State = Snow;
export const rules: Rules<State> = {
  init(seed) {
    const variant = seed % 2;
    return start(variant, 23, 11, [], [variant ? 10 : 8, 24, 19, 27, 33], 16);
  },
  step(s, { mask }) {
    if (s.end) return s;
    const first = adjacent(s.position, mask);
    if (first < 0) return s;
    const second = adjacent(first, mask);
    const position = first === s.camp || second < 0 ? first : second;
    const waiting: number[] = [];
    let intercepted = false;
    for (const cell of s.waiting) {
      if (cell === first || cell === position) continue;
      const to = drift[cell]!;
      if (to === position) intercepted = true;
      else waiting.push(to);
    }
    return advance(s, position, waiting, s.train, intercepted);
  },
};
