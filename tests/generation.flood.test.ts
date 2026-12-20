import { describe, expect, it } from 'vitest';
import { applyAction, initial, legal, type State } from '../experiments/flood-v1/src/core/rules';
import type { Pair } from '../experiments/flood-v1/src/core/gates';
import { borrowed, preview } from '../experiments/flood-v1/src/dev/planning';

const gates = (decision: Pair) => ({ kind: 'gates', decision } as const);
const play = (state: State, pair: Pair) => applyAction(state, gates(pair)).state;

function storm(): State {
  return { ...initial(1), rain: [
    [4, 0], [2, 2], [0, 3], [1, 0], [1, 0], [0, 1],
    [0, 3], [2, 2], [1, 0], [0, 1], [1, 0], [4, 0],
  ] };
}

describe('借一口塘', () => {
  it('checks the crest before either outlet drains, and distinguishes shared storage from shared drainage', () => {
    const start = storm();
    const separate = applyAction(start, gates('左右'));
    expect(separate.state.status).toBe('flooded');
    expect(separate.events).toContainEqual({ kind: 'overflow', members: [0, 1], excess: 1 });
    expect(separate.state.last!.discharged).toBe(0);
    expect(preview(start, gates('左右')).deltas).toContainEqual(expect.objectContaining({ before: 3, after: 7, lethal: true }));

    const lower = applyAction(start, gates('左下'));
    expect(lower.events).toContainEqual({ kind: 'borrow', members: [0, 1, 2], amount: 1 });
    expect(lower.state.water).toEqual([2, 2, 1, 0]);
    expect(play(start, '左上').water).toEqual([2, 2, 0, 2]);
    const lessWater = initial(1, { startingWater: 2, pondCapacity: 3 });
    expect(play(lessWater, '左右').water).toEqual([3, 2, 0, 0]);
    expect(borrowed(play(lessWater, '左下'))).toBe(false);
  });

  it('keeps the isolated pond full after rain and lets one gate exchange protect it from the next crest', () => {
    const afterFirst = play(storm(), '左下');
    expect(() => play(afterFirst, '右上')).toThrow('每拍只能换一扇闸');
    const isolated = play(afterFirst, '左下');
    expect(isolated.water).toEqual([2, 2, 1, 2]);
    expect(play(isolated, '左下').status).toBe('flooded');
    const rejoined = play(isolated, '左右');
    expect(rejoined.water).toEqual([2, 1, 3, 2]);
    expect(borrowed(rejoined)).toBe(false);
  });

  it('requires surviving the final rain even when all earlier storms were contained', () => {
    let state = play(storm(), '左下');
    for (let beat = 2; beat <= 11; beat++) state = play(state, '左右');
    expect(state.water).toEqual([1, 1, 2, 1]);
    const loss = play(state, '右下');
    expect(loss.status).toBe('flooded');
    expect(legal(loss)).toEqual([]);
    const win = play(state, '左右');
    expect(win.status).toBe('saved');
    expect(win.water).toEqual([3, 2, 1, 1]);
    expect(legal(win)).toEqual([]);
  });
});
