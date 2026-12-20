import { mixSeed, Rng } from '@game-kit/core';

export const DEADLINE = 12;
export const ROCK_DELAY = { min: 0, max: 2, defaultValue: 1 } as const;

const trunk = ['exit', 'lower', 'gallery', 'upper'] as const;
const side = ['exit', 'lower', 'side1', 'side2', 'side3'] as const;
const left = [...trunk, 'left1', 'left2', 'left3'] as const;
const right = [...trunk, 'right1', 'right2', 'right3'] as const;
export type Cell = (typeof side | typeof left | typeof right)[number];
export type Fall = { readonly cell: Exclude<Cell, 'exit'>; readonly at: number };
export type Switches = { readonly lower: 'side' | 'gallery'; readonly upper: 'left' | 'right' };
export type State = Switches & {
  readonly rockDelay: number;
  readonly falls: readonly Fall[];
  readonly beat: number;
  readonly miners: readonly Cell[];
  readonly initialDistance: number;
  readonly lastMoved: number;
  readonly result: 'playing' | 'rescued' | 'buried' | 'cut-off' | 'timeout';
};

// Each branch lists its unique path from the portal, including shared cells.
export const paths: Record<Cell, readonly Cell[]> = {
  exit: trunk, lower: trunk, gallery: trunk, upper: trunk,
  side1: side, side2: side, side3: side,
  left1: left, left2: left, left3: left,
  right1: right, right2: right, right3: right,
};

export function distance(cell: Cell): number {
  return paths[cell].indexOf(cell);
}

export function remaining(miners: readonly Cell[]): number {
  return miners.reduce((sum, cell) => sum + distance(cell), 0);
}

export function corridor(switches: Switches): readonly Cell[] {
  return switches.lower === 'side' ? side : switches.upper === 'left' ? left : right;
}

export function createCave(seed: number, rockDelay: number = ROCK_DELAY.defaultValue): State {
  if (!Number.isInteger(rockDelay) || rockDelay < ROCK_DELAY.min || rockDelay > ROCK_DELAY.max) {
    throw new RangeError('Invalid rockDelay');
  }
  const rng = new Rng(mixSeed(seed, 0x6563686f));
  const order = rng.pick(['side-first', 'deep-first', 'dodge'] as const);
  const pair = rng.pick(['split', 'tandem', 'gallery'] as const);
  const first = rng.pick(['left', 'right'] as const);
  const near = first === 'left' ? left : right;
  const other = first === 'left' ? right : left;
  const far = pair === 'split' ? other : near;
  const s = rng.range(order === 'dodge' ? 2 : 1, 3);
  const a = pair === 'split' ? rng.range(1, 3) : 0;
  const b = rng.range(pair === 'tandem' ? 2 : 1, Math.min(3, DEADLINE - 5 - s - a));
  const front = pair === 'gallery' ? 'gallery' : near[3 + (a || b - 1)]!;
  const miners = [side[1 + s]!, front, far[3 + b]!];

  // From the last step onto a fork, budget one more whistle to release it.
  // A dodge spends the first side step early, before turning to the gallery.
  const start = order === 'side-first' ? s + 1 : order === 'dodge' ? 1 : 0;
  const deepSteps = (a ? a + 1 : 0) + b;
  const falls: Fall[] = [];
  function mark(cell: Fall['cell'], clearBy: number) {
    falls.push({ cell, at: Math.min(DEADLINE, clearBy + rockDelay) });
  }
  if (order === 'dodge') mark(s === 2 ? 'side2' : 'side3', 1);
  mark('side1', order === 'side-first' ? s : deepSteps + 3 + s);
  if (a) mark(near[4], start + a);
  else mark(other[4], rng.range(1, 3));
  mark(far[4], start + deepSteps);
  mark('upper', start + deepSteps + 1);
  const lower = order === 'dodge' ? 'side' : rng.pick(['side', 'gallery'] as const);
  const upper = lower === 'side' && order !== 'side-first' ? first : rng.pick(['left', 'right'] as const);
  return {
    miners, lower, upper, falls, rockDelay, beat: 0,
    result: 'playing', lastMoved: 0, initialDistance: remaining(miners),
  };
}
