import type { Ending, Rules } from '../../../../game';

export type Point = { x: number; y: number };
export type Flag = Point & { wind: number };
export const directions = ['left', 'up', 'down', 'right'] as const;
export type Direction = typeof directions[number];
export const push: Record<Direction, Point> = {
  left: { x: -1, y: 0 }, up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, right: { x: 1, y: 0 },
};
export const goal = { x: 30, y: 6 };
export const required = 7;
export const budget = 24;
const course: readonly Flag[] = [
  { x: 3, y: 5, wind: 0 }, { x: 4, y: 4, wind: 1 }, { x: 8, y: 3, wind: 0 },
  { x: 11, y: 5, wind: 0 }, { x: 12, y: 6, wind: 0 }, { x: 16, y: 9, wind: -1 },
  { x: 20, y: 8, wind: 0 }, { x: 24, y: 6, wind: 0 }, { x: 28, y: 5, wind: 0 },
];
const reflected = course.map(({ x, y, wind }) => ({ x, y: 12 - y, wind: -wind }));

export type State = Point & {
  vx: number; vy: number;
  flags: readonly Flag[];
  tail: readonly number[];
  left: number;
  best: number;
  result: 'won' | 'outside' | 'spent' | null;
  last: null | {
    from: Point;
    direction: Direction;
    dx: number; dy: number;
    caught: number;
    missedLight: boolean;
  };
};

export const limit = (v: number) => Math.max(-2, Math.min(2, v));
export const outside = (x: number, y: number) => x < 0 || x > 30 || y < 0 || y > 12;

function start(seed: number): State {
  const mirror = seed & 1;
  return {
    x: 2, y: 6, vx: 2, vy: mirror ? 1 : -1, flags: mirror ? reflected : course,
    left: budget, tail: [], best: 0, last: null, result: null,
  };
}

export function fly(s: State, direction: Direction): State {
  const nudge = push[direction];
  const dx = limit(s.vx + nudge.x);
  const dy = limit(s.vy + nudge.y);
  const steps = dx === 0 && dy === 0 ? 0 : dx % 2 === 0 && dy % 2 === 0 ? 2 : 1;
  let x = s.x, y = s.y, tail = s.tail;
  let result: State['result'] = null;
  let missedLight = false;
  for (let step = 1; step <= steps; step++) {
    x += dx / steps;
    y += dy / steps;
    for (let i = 0; i < s.flags.length; i++) {
      const flag = s.flags[i]!;
      if (flag.x === x && flag.y === y && !tail.includes(i)) {
        tail = [...tail, i];
        break;
      }
    }
    if (x === goal.x && y === goal.y) {
      if (tail.length >= required) {
        result = 'won';
        break;
      }
      missedLight = true;
    }
  }
  let vy = dy;
  if (!result) {
    if (outside(x, y)) result = 'outside';
    else {
      for (let i = s.tail.length; i < tail.length; i++) vy = limit(vy + s.flags[tail[i]!]!.wind);
      if (s.left === 1) result = 'spent';
    }
  }
  const caught = tail.length - s.tail.length;
  return {
    x, y, vx: dx, vy, flags: s.flags, tail, left: s.left - 1,
    best: Math.max(s.best, caught), result,
    last: { from: { x: s.x, y: s.y }, direction, dx, dy, caught, missedLight },
  };
}

function end(s: State): Ending | null {
  if (!s.result) return null;
  const won = s.result === 'won';
  const lost = s.result === 'outside';
  const count = s.tail.length;
  const reason = won ? '携旗穿过塔灯' : lost ? '纸鸢飞出了航区' : count < required
    ? `风停了，还缺${required - count}旗` : '风停前未穿过塔灯';
  return {
    won, title: won ? '塔灯为你点亮' : lost ? '纸鸢越界' : '用尽了风',
    detail: `${reason} · 收旗 ${count} 枚 · 已用 ${budget - s.left} 划`,
    score: count * 100 + (won ? 500 + s.left * 10 : 0),
    chain: { label: '一划连响', value: s.best, unit: '扣' },
  };
}

export const rules: Rules<State> = {
  openingPeriod: 2,
  start,
  moves: s => s.result ? [] : directions,
  apply(s, move) {
    if (s.result || !directions.includes(move as Direction)) return s;
    return fly(s, move as Direction);
  },
  end,
};
