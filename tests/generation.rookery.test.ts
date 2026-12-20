import { describe, expect, it } from 'vitest';
import { START, WALL_COUNT } from '../experiments/rookery-v1/src/core/canyon';
import { square, type Action, type Wall } from '../experiments/rookery-v1/src/core/formation';
import { applyAction, isWin, legal, type State } from '../experiments/rookery-v1/src/core/rules';
import { createDevAdapter } from '../experiments/rookery-v1/src/dev/adapter';

const straight: Action = { kind: 'fly', decision: 'straight' };
const raiseYellow: Action = { kind: 'fly', decision: 'up-3' };
const lowerViolet: Action = { kind: 'fly', decision: 'down-4' };
const rocks = square(1, 1) | square(2, 4) | square(4, 3);
const opening: Wall = { rocks, ice: square(2, 2) };
const doubleIce: Wall = { rocks, ice: square(2, 2) | square(3, 2) };

function approach(first: Wall, last: Wall): State {
  return {
    flock: START, passed: WALL_COUNT - 2, shattered: 0, rocksPerWall: 3,
    walls: [...Array<Wall>(WALL_COUNT - 2).fill(opening), first, last],
  };
}

describe('夹冰过隙', () => {
  it('raises the whole column to save red, then lets adjacent frozen birds support each other', () => {
    const state = approach(opening, doubleIce);
    const missed = applyAction(state, straight).state;
    expect(missed.flock.map(bird => bird.id)).not.toContain('red');
    expect(legal(missed)).not.toContainEqual({ kind: 'fly', decision: 'up-2' });

    const aligned = applyAction(state, raiseYellow).state;
    expect(aligned.flock.filter(bird => bird.column === 3)).toEqual([
      { id: 'gold', column: 3, row: 2 }, { id: 'amber', column: 3, row: 3 },
    ]);
    const arrival = applyAction(aligned, lowerViolet);
    expect(arrival.events.filter(event => event.kind === 'break')).toMatchObject([
      { bird: { id: 'red' }, left: 'teal', right: 'gold' },
      { bird: { id: 'gold' }, left: 'red', right: 'violet' },
    ]);
    expect(arrival.state.flock.map(bird => bird.id)).toEqual(['teal', 'green', 'red', 'gold', 'amber', 'violet']);
    expect(isWin(arrival.state)).toBe(true);
    expect(legal(arrival.state)).toEqual([]);
  });

  it('can spend the single loss on the second bird in a column while its partner breaks ice', () => {
    const wall = { ...opening, rocks: square(3, 3) | square(1, 1) | square(4, 3) };
    const aligned = applyAction(approach(wall, doubleIce), raiseYellow).state;
    expect(aligned.flock.map(bird => bird.id)).toEqual(['teal', 'green', 'red', 'gold', 'violet']);
    const arrival = applyAction(aligned, lowerViolet).state;
    expect(isWin(arrival)).toBe(true);
    expect(arrival.flock).toHaveLength(5);
    const missed = applyAction(aligned, straight).state;
    expect(isWin(missed)).toBe(false);
    expect(missed.flock.map(bird => bird.id)).toEqual(['teal', 'green', 'red', 'violet']);
  });

  it('removes a rock casualty before checking wings but retains ice support until both checks finish', () => {
    const finalWall = { ...doubleIce, rocks: square(1, 2) | square(2, 4) | square(4, 3) };
    const state = applyAction(approach(opening, finalWall), raiseYellow).state;
    const adapter = createDevAdapter();
    const preview = adapter.previewAction!(state, lowerViolet, {});
    expect(preview?.deltas.filter(delta => delta.lethal).map(delta => delta.targetId)).toEqual(['teal', 'red']);
    expect(preview?.chainNodes).toContainEqual(expect.objectContaining({ sourceId: 'red', targetId: 'gold' }));
    const loss = applyAction(state, lowerViolet);
    expect(loss.events).toContainEqual(expect.objectContaining({ kind: 'blocked', missing: 'left', bird: expect.objectContaining({ id: 'red' }) }));
    expect(loss.state.flock.map(bird => bird.id)).toEqual(['green', 'gold', 'amber', 'violet']);
    expect(isWin(loss.state)).toBe(false);
    expect(legal(loss.state)).toEqual([]);
  });

  it('ends immediately on two losses and does not carry a previous break into the next crossing', () => {
    const state = approach(opening, doubleIce);
    const aligned = applyAction(state, raiseYellow).state;
    const flight = applyAction(aligned, { kind: 'fly', decision: 'up-2' }).state;
    const adapter = createDevAdapter();
    expect(adapter.extractPacing!(aligned, 1, [state, aligned]).synergyTriggered).toBe(true);
    expect(adapter.extractPacing!(flight, 2, [state, aligned, flight]).synergyTriggered).toBe(false);
    const lost = applyAction(approach({ ...opening, rocks: square(3, 4) | square(2, 4) | square(4, 3) }, doubleIce), straight).state;
    expect(lost.passed).toBe(WALL_COUNT - 1);
    expect(legal(lost)).toEqual([]);
    expect(adapter.previewAction!(lost, lowerViolet, {})?.legal).toBe(false);
    expect(() => applyAction(lost, lowerViolet)).toThrow(RangeError);
  });
});
