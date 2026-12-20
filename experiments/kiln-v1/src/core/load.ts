import { Rng, mixSeed } from '@game-kit/core';
import { HEIGHT, LIMIT, STACKS, type State } from './kiln';

// XYXY or XXYYX brings all three recipes to red on the last fire.
// An early piece goes red on the third fire and cracks on the fourth.
// Even in the long row its replacement takes at most one fire before cooling.
const shortRow = { together: ['XXY', 'XYY', 'YXY'], early: 'XYX' };
const longRow = { together: ['XXX', 'XYX', 'YYX'], early: 'XXY' };

export function loadKiln(seed: number, stepLimit: number = LIMIT.default): State {
  if (!Number.isInteger(stepLimit) || stepLimit < LIMIT.min || stepLimit > LIMIT.max) {
    throw new RangeError('开窑步数超出范围');
  }
  const rng = new Rng(mixSeed(seed, 0x6b696c6e));
  const long = rng.int(HEIGHT);
  // One row always has all three aligned. The other rows can each lose one.
  const aligned = rng.int(HEIGHT);
  const stacks = Array.from({ length: STACKS }, () => ({ pieces: [] as string[], lit: 0 }));
  for (let level = 0; level < HEIGHT; level++) {
    const row = level === long ? longRow : shortRow;
    const earlyAt = level !== aligned && rng.chance(50) ? rng.int(STACKS) : -1;
    const fires = rng.chance(50) ? '文武' : '武文';
    // For three positions, choosing a start and either direction covers all six orders.
    let position = rng.int(STACKS);
    const direction = rng.chance(50) ? 1 : -1;
    for (const stack of stacks) {
      const recipe = earlyAt === position ? row.early : row.together[position]!;
      stack.pieces.push(recipe.replace(/[XY]/g, mark => fires[mark === 'X' ? 0 : 1]!));
      position = (position + direction + STACKS) % STACKS;
    }
  }
  return { stepLimit, steps: 0, stacks, delivered: 0, cracked: 0, lastBatch: 0 };
}
