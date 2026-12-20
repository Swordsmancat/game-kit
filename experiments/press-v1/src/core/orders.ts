import { Rng, mixSeed } from '@game-kit/core';
import { columnSize, deadline, glyphs, other, sides, weld, type Glyph, type State } from './model';

function freshRack(): Record<Glyph, string> {
  return { 山: '山', 水: '水', 火: '火' };
}

// Compose the copy in printing order. Only the two finished manuscripts are kept.
// Keeping the leads within four letters leaves at most four single presses at the end.
export function createInitialState(seed: number, beatLimit: number = deadline.standard): State {
  if (!Number.isInteger(beatLimit) || beatLimit < deadline.min || beatLimit > deadline.max) {
    throw new RangeError('Invalid press deadline');
  }
  const rng = new Rng(mixSeed(seed, columnSize));
  const copy = { left: '', right: '' };
  const heads = { left: rng.pick(glyphs), right: rng.pick(glyphs) };
  const rack = freshRack();
  let breakAt = rng.range(6, 14);
  while (copy.left.length + copy.right.length < 2 * columnSize) {
    const lead = copy.left.length - copy.right.length;
    const side = copy.left.length === columnSize || lead >= 2 ? 'right'
      : copy.right.length === columnSize || lead <= -2 ? 'left' : rng.pick(sides);
    const donor = other(side);
    const root = heads[side];
    const word = rack[root];
    const room = columnSize - copy[side].length;
    // One internal mismatch can be cleared in one beat, as can each overrun.
    const split = copy.left.length + copy.right.length >= breakAt && word.length > 1 && word.length <= room;
    if (split) breakAt = Infinity;
    copy[side] += word.slice(0, split ? -1 : room);
    if (copy[donor].length < columnSize) rack[root] = weld(word, heads[donor]);
    if (copy[side].length < columnSize) {
      heads[side] = rng.pick(split ? glyphs.filter(glyph => glyph !== word.at(-1)) : glyphs);
    }
  }
  return {
    columns: { left: { remaining: copy.left, red: '' }, right: { remaining: copy.right, red: '' } },
    rack: freshRack(), beatLimit, beatsLeft: beatLimit, lastRun: 0,
  };
}
