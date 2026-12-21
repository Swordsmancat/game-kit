import type { Analysis } from '../../../../game';
import { advance, choices, type State } from './game';

export function family(move: string): string {
  return move.startsWith('take-') ? 'take' : 'swing';
}

// Minimum cost of a return without diving again. Each row can be crossed
// in one direction before rising. A left turn followed by a rise spends
// both pins of one ring, so the next row cannot start with a right turn.
function home(s: State): number {
  const { x, y, pins } = s;
  let clear = x < 4;
  for (let row = 0; clear && row < y; row++) clear = !!pins[4 * row + x];
  if (clear) return y;
  const blocked = 20;
  let up = [0, 0, 0, 0];
  let noRight = up;
  for (let row = 1; row <= y; row++) {
    const base = 4 * (row - 1);
    const left = [blocked, blocked, blocked, blocked, blocked];
    let viaLeft = blocked;
    for (let col = 0; col <= 4; col++) {
      const pin = col < 4 ? pins[base + col] : 0;
      left[col] = Math.min(viaLeft, pin ? 1 + up[col]! : blocked);
      viaLeft = pin ? Math.min(viaLeft + 1, pin === 2 ? 2 + noRight[col]! : blocked) : blocked;
    }
    const best = left.slice();
    let viaRight = blocked;
    for (let col = 3; col >= 0; col--) {
      const pin = row < 4 ? pins[base + 4 + col]! : 0;
      if (pin > (row === y ? 0 : 1)) best[col] = Math.min(best[col]!, 1 + viaRight);
      viaRight = Math.min(pins[base + col] ? 1 + up[col]! : blocked, pin ? 1 + viaRight : blocked);
    }
    up = best;
    noRight = left;
  }
  return up[x]!;
}

function reserveNeeded(s: State): number {
  if (s.bag.length) return home(s);
  if (s.y === 4 && s.floor[s.x - 1]) return 1 + home(s);
  return 9 - s.y + (s.x === 0 || s.x === 4 ? 1 : 0);
}

function progress(s: State): number {
  if (!s.oxygen) return 0;
  if (!s.y && s.last) return s.bag.length ? 0.9 + 0.05 * s.bag.length : 0;
  if (!choices(s).length) return 0;
  const cost = reserveNeeded(s);
  const spare = s.oxygen - cost - 1;
  const time = 0.003 * s.oxygen;
  if (spare < 0) return 0.01 + 0.001 * Math.max(0, 20 + spare);
  const relic = s.y === 4 && s.floor[s.x - 1];
  const canTake = relic && !s.bag.includes(relic);
  if (!s.bag.length) {
    return 0.09 * s.y + (canTake ? 0.09 : 0) + time - 0.009 * Math.abs(s.x - 2);
  }
  const extra = canTake && spare >= 1 ? 0.16 : 0;
  return 0.72 - 0.04 * cost + 0.17 * (s.bag.length - 1) + extra + time;
}

export const analysis: Analysis<State> = {
  progress,
  strategy(s) {
    let best: string | null = null;
    let value = -1;
    for (const choice of choices(s)) {
      const score = progress(advance(s, choice));
      if (score > value) {
        best = choice.id;
        value = score;
      }
    }
    return best;
  },
  redraw: s => s,
  pacing(s) {
    const slack = s.oxygen - reserveNeeded(s) - 1;
    return {
      pressure: Math.min(1, Math.max(0, 1 - slack / 5)),
      output: s.last?.kind === 'take' ? 1 : 0,
      synergyTriggered: s.last?.kind === 'take' && s.bag.length > 1,
    };
  },
  anomaly(s) {
    if (s.x < 0 || s.x > 4 || s.y < 0 || s.y > 4 || !Number.isInteger(s.x) || !Number.isInteger(s.y)) return '落点越界';
    if (s.oxygen < 0 || s.oxygen > 13 || !Number.isInteger(s.oxygen)) return '余氧异常';
    if (s.pins.length !== 16 || s.pins.some(p => p !== 0 && p !== 1 && p !== 2)) return '吊环钉数异常';
    if (24 - s.pins.reduce((sum, n) => sum + n, 0) + s.bag.length !== 13 - s.oxygen) return '耗氧与动作不符';
    if (new Set(s.floor).size !== 3 || new Set(s.bag).size !== s.bag.length || s.bag.some(r => !s.floor.includes(r))) return '宝物重复或缺失';
    if (s.last?.kind === 'swing' && (s.x !== s.last.x || s.y !== s.last.y)) return '摆荡落点错误';
    if (s.last?.kind === 'take' && (s.y !== 4 || s.floor[s.x - 1] !== s.last.relic || s.bag.at(-1) !== s.last.relic)) return '拾取位置错误';
    return null;
  },
};
