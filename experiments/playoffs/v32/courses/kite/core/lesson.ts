import type { Lesson } from '../../../contract';
import { directions, fly, goal, required } from './flight';
import type { Direction, Point, State } from './flight';

function distance(a: Point, b: Point): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

function nearest(s: State): Point {
  if (s.tail.length >= required) return goal;
  let target: Point = goal, gap = Infinity;
  for (let i = 0; i < s.flags.length; i++) {
    if (s.tail.includes(i)) continue;
    const flag = s.flags[i]!;
    const d = distance(s, flag);
    if (d < gap || (d === gap && flag.x > target.x)) {
      target = flag;
      gap = d;
    }
  }
  return target;
}

// Wind changes only vertical speed. Even perfect horizontal acceleration has this ceiling.
function bound(s: State): string | null {
  if (s.result === 'won') return null;
  if (s.result) return s.result === 'outside' ? '已越界' : '余划已尽';
  let reach = s.x, speed = s.vx;
  for (let n = s.left; n; n--) {
    if (speed === 2) {
      reach += 2 * n;
      break;
    }
    reach += ++speed;
  }
  if (reach < goal.x) return '余划全向右加速也到不了塔';
  const length = 2 * s.left;
  if (distance(s, goal) > length) return '每划至多两格，余程不够抵塔';
  let possible = s.tail.length;
  if (possible >= required) return null;
  // A mid-flight pickup splits a straight segment without increasing its grid length.
  for (let i = 0; i < s.flags.length; i++) {
    if (s.tail.includes(i)) continue;
    const f = s.flags[i]!;
    if (distance(s, f) + distance(f, goal) <= length && ++possible >= required) return null;
  }
  return `按每划两格算，能顺路带到塔的旗最多 ${possible} 面`;
}

function possibleWithin(s: State, depth: number): boolean {
  if (s.result === 'won') return true;
  if (bound(s)) return false;
  if (!depth) return true;
  for (const d of directions) if (possibleWithin(fly(s, d), depth - 1)) return true;
  return false;
}

function impossible(s: State): string | null {
  const reason = bound(s);
  if (reason || s.result) return reason;
  if (s.left > 3 && s.x > 3 && s.x < 27 && s.y > 3 && s.y < 9) return null;
  return possibleWithin(s, 3) ? null : '穷举接下来至多三划，所有分支均失败或超出余程上限';
}

function score(s: State): number {
  if (s.result === 'won') return 5000 + s.left;
  if (s.result) return -5000;
  const target = nearest(s);
  const drift = { x: s.x + s.vx, y: s.y + s.vy };
  return 100 * Math.min(required, s.tail.length) - 5 * distance(s, target)
    - 3 * distance(drift, target) - distance(s, goal);
}

function outlook(s: State, depth: number): number {
  if (!depth || s.result) return score(s);
  if (bound(s)) return -4500;
  let high = -Infinity;
  for (const d of directions) high = Math.max(high, outlook(fly(s, d), depth - 1));
  return high + 0.01 * score(s);
}

function choose(s: State, depth: number): Direction | null {
  if (s.result) return null;
  let best: Direction = directions[0], high = -Infinity;
  for (const d of directions) {
    const value = outlook(fly(s, d), depth - 1);
    if (value > high) {
      high = value;
      best = d;
    }
  }
  return best;
}

export const lesson: Lesson<State> = {
  basic: {
    knowledge: '朝最近的旗扣牵线，先补差距较大的方向，满七旗改追塔灯。',
    choose(s) {
      if (s.result) return null;
      const target = nearest(s), dx = target.x - s.x, dy = target.y - s.y;
      return Math.abs(dx) >= Math.abs(dy) ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up';
    },
  },
  local: {
    knowledge: '试飞四个方向，优先当划收旗，兼看吃风后的惯飞落点离下一目标有多近。',
    choose: s => choose(s, 1),
  },
  plan: {
    knowledge: '向前试四划，把转向、风旗改速和收势连起来，避开余程不够的路线，满七旗优先穿塔。',
    choose: s => choose(s, 4),
  },
  metric: '七旗占七成，齐旗后按距塔的格数再计最多两成半，穿塔才满分。',
  progress(s) {
    if (s.result === 'won') return 1;
    if (s.tail.length < required) return 0.7 * s.tail.length / required;
    return 0.7 + 0.25 * Math.max(0, 1 - distance(s, goal) / goal.x);
  },
  impossible,
};
