import type { Rules } from '../../../../game';
import { budget, goal, required, rules } from '../../../../entries/0af5faee8c/src/core/game';
import type { Flag, State } from '../../../../entries/0af5faee8c/src/core/game';

export type { State };
export { directions, fly, goal, outside, required } from '../../../../entries/0af5faee8c/src/core/game';
export type { Direction, Point } from '../../../../entries/0af5faee8c/src/core/game';

function flag(x: number, y: number, wind: -1 | 0 | 1 = 0): Flag {
  return { x, y, wind };
}

function route(x: number, y: number, vx: number, flags: readonly Flag[]): Rules<State> {
  return {
    start: () => ({ x, y, vx, vy: 0, flags, left: budget, tail: [], best: 0, last: null, result: null }),
    moves: rules.moves,
    apply: rules.apply,
    end(s) {
      const result = rules.end(s);
      if (!result || result.won) return result;
      const margin = s.y - goal.y;
      const cause = s.tail.length < required ? `还差 ${required - s.tail.length} 旗`
        : s.x >= goal.x && margin ? `落点比塔灯${margin < 0 ? '高' : '低'} ${Math.abs(margin)} 格`
        : s.x > goal.x ? '落点与塔灯同高，斜飞时错过了灯心'
        : `距塔灯还差横向 ${Math.abs(goal.x - s.x)} 格，纵向 ${Math.abs(margin)} 格`;
      return { ...result, detail: `${cause}。已收 ${s.tail.length} 旗，用了 ${budget - s.left} 划。` };
    },
  };
}

export const shallows = route(6, 7, 2, [
  flag(8, 7), flag(10, 7), flag(12, 6), flag(16, 5), flag(18, 5),
  flag(20, 6), flag(22, 6), flag(24, 6), flag(26, 6), flag(28, 6),
]);

export const swell = route(2, 8, 2, [
  flag(4, 8, -1), flag(6, 7), flag(8, 6), flag(10, 4, 1), flag(14, 3, 1),
  flag(18, 5), flag(20, 7), flag(22, 9, -1), flag(26, 8), flag(28, 7),
]);

export const fork = route(2, 6, 2, [
  flag(4, 6),
  flag(6, 5), flag(8, 3, 1), flag(12, 2, 1), flag(16, 4),
  flag(6, 7, 1), flag(10, 11, -1), flag(14, 11, -1), flag(16, 10),
  flag(20, 6), flag(22, 6), flag(24, 6), flag(26, 5), flag(28, 3, 1),
]);

export const headland = route(9, 5, -2, [
  flag(7, 5, -1), flag(6, 3, 1),
  flag(10, 5), flag(12, 6, 1), flag(16, 10, -1), flag(20, 9), flag(22, 8), flag(24, 7, -1),
  flag(13, 4, -1), flag(17, 2, 1), flag(19, 3), flag(21, 4), flag(23, 5, 1),
  flag(26, 5), flag(28, 3), flag(27, 9),
]);
