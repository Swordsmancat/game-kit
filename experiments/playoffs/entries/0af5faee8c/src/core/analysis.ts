import type { Analysis } from '../../../../game';
import { budget, directions, fly, goal, limit, outside, required } from './game';
import type { Point, State } from './game';

export function family(move: string): string {
  // The player chooses which velocity component to adjust and in which direction.
  return move === 'left' || move === 'right' ? 'horizontal' : 'vertical';
}

const distance = (x: number, y: number, target: Point) => Math.max(Math.abs(x - target.x), Math.abs(y - target.y));

// Keep a small preference for a flag that the current wind will carry us towards.
function approach(s: State): number {
  const x = s.x + s.vx, y = s.y + s.vy;
  if (s.tail.length >= required) return distance(s.x, s.y, goal) + 0.4 * distance(x, y, goal);
  let nearest = Infinity;
  for (let i = 0; i < s.flags.length; i++) {
    if (s.tail.includes(i)) continue;
    const f = s.flags[i]!;
    nearest = Math.min(nearest, distance(s.x, s.y, f) + 0.4 * distance(x, y, f));
  }
  return nearest;
}

function progress(s: State): number {
  if (s.result === 'won') return 1;
  const flags = Math.min(required, s.tail.length) / required;
  const crossing = Math.max(0, 1 - distance(s.x, s.y, goal) / 28);
  const alignment = 1 / (1 + approach(s));
  const value = 0.64 * flags + 0.24 * crossing + 0.08 * alignment;
  return s.result ? value * 0.4 : value;
}

function outlook(s: State, depth: number): number {
  if (s.result === 'won') return 2000 + 100 * s.tail.length + depth;
  if (s.result) return -1000 + 100 * s.tail.length - depth;
  if (!depth) return 100 * s.tail.length - 2 * distance(s.x, s.y, goal) - 5 * approach(s);
  let best = -Infinity;
  for (const direction of directions) best = Math.max(best, outlook(fly(s, direction), depth - 1));
  return best + s.tail.length;
}

function strategy(s: State): string | null {
  if (s.result) return null;
  let action: string | null = null, high = -Infinity;
  for (const direction of directions) {
    const score = outlook(fly(s, direction), 2);
    if (score > high) {
      high = score;
      action = direction;
    }
  }
  return action;
}

function pacing(s: State) {
  const needed = Math.max(0, required - s.tail.length);
  const minimum = Math.ceil(Math.max(distance(s.x, s.y, goal), needed) / 2);
  const urgency = Math.min(1, minimum / Math.max(1, s.left));
  let risk = 0;
  if (!s.result) {
    for (const direction of directions) if (fly(s, direction).result === 'outside') risk += 0.25;
  }
  const last = s.last;
  return {
    pressure: s.result ? (s.result === 'won' ? 0 : 1) : urgency + (1 - urgency) * risk,
    output: (last?.caught ?? 0) + Number(s.result === 'won'),
    synergyTriggered: !!last && (last.caught === 2 || (last.caught > 0 && last.dy !== s.vy)),
  };
}

function anomaly(s: State): string | null {
  if (![s.x, s.y, s.vx, s.vy, s.left, s.best].every(Number.isInteger)) return '位置或速度非整数';
  if (s.left < 0 || s.left > budget || (s.left === budget) !== !s.last) return '余划与航迹不符';
  if (limit(s.vx) !== s.vx || limit(s.vy) !== s.vy) return '超过限速';
  if (outside(s.x, s.y) !== (s.result === 'outside')) return '越界判定不符';
  if ((s.result === 'spent' && s.left) || (!s.result && !s.left)) return '步数结算不符';
  if ((s.result === 'won') !== (s.tail.length >= required && s.x === goal.x && s.y === goal.y)) return '塔灯判定不符';
  if (s.tail.some((i, n) => !s.flags[i] || s.tail.indexOf(i) !== n)) return '尾旗有误';
  if (s.best > 2 || s.best > s.tail.length || !!s.best !== !!s.tail.length) return '连响纪录有误';
  if (s.last) {
    const { from, dx, dy, caught } = s.last;
    if (caught < 0 || caught > s.best || dx !== s.vx) return '本划信息不符';
    const factor = s.result === 'won' && (from.x + dx !== s.x || from.y + dy !== s.y) ? 0.5 : 1;
    if (from.x + dx * factor !== s.x || from.y + dy * factor !== s.y) return '航迹与落点不符';
    let wind = dy;
    for (let n = s.tail.length - caught; n < s.tail.length; n++) {
      const f = s.flags[s.tail[n]!]!;
      if (!(f.x === s.x && f.y === s.y) && !(f.x === from.x + dx / 2 && f.y === from.y + dy / 2)) return '收旗偏离航迹';
      if (s.result !== 'outside' && s.result !== 'won') wind = limit(wind + f.wind);
    }
    if (s.vy !== wind) return '风扣未正确改速';
  }
  return null;
}

export const analysis: Analysis<State> = { progress, strategy, redraw: s => s, pacing, anomaly };
