import type { Rules } from '../../core/types';
import { advance, destination, start, type Snow } from '../../snow/turn';

export type State = Snow;
export const rules: Rules<State> = {
  init(seed) {
    const variant = seed % 2;
    return start(variant, 15, 22, [0, 2, 7, 18, 33], [16, 9, variant ? 10 : 8, 1, 12, 20, 25], 22);
  },
  step(s, { mask }) {
    if (s.end) return s;
    const position = destination(s, mask);
    if (position < 0) return s;
    const pickup = s.waiting.includes(position);
    const waiting = pickup ? s.waiting.filter(cell => cell !== position) : s.waiting;
    const train = position === s.camp ? [] : pickup ? [s.position, ...s.train] : s.train.map((_, i) => i ? s.train[i - 1]! : s.position);
    return advance(s, position, waiting, train, position === s.train[s.train.length - 1]);
  },
};
