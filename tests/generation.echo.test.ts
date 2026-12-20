import { describe, expect, it } from 'vitest';
import { createCave, DEADLINE, remaining, type State } from '../experiments/echo-v1/src/core/cave';
import { applyAction, legal, type Action } from '../experiments/echo-v1/src/core/rules';
import { createDevAdapter } from '../experiments/echo-v1/src/dev/adapter';

const hold: Action = { kind: 'whistle', decision: 'hold' };
const upper: Action = { kind: 'whistle', decision: 'upper' };
const lower: Action = { kind: 'whistle', decision: 'lower' };
const adapter = createDevAdapter();

function cave(miners: State['miners'], falls: State['falls']): State {
  return {
    lower: 'gallery', upper: 'left', miners, falls,
    beat: 0, result: 'playing', rockDelay: 0, initialDistance: remaining(miners), lastMoved: 0,
  };
}

describe('echo rescue', () => {
  it('locks both forks on a shared echo and keeps the side passage silent until the boots clear', () => {
    const start = cave(['side1', 'gallery', 'right1'], [{ cell: 'left1', at: 1 }, { cell: 'right1', at: 2 }]);
    const first = applyAction(start, upper).state;
    expect(first.miners).toEqual(['side1', 'lower', 'upper']);
    expect(legal(first)).toEqual([hold]);
    expect(adapter.previewAction!(first, lower, {})?.legal).toBe(false);
    expect(() => applyAction(first, lower)).toThrow(/standing/);
    expect(adapter.extractPacing!(first, 1, [start, first]).synergyTriggered).toBe(true);
    const second = applyAction(first, hold).state;
    expect(second.miners).toEqual(['side1', 'exit', 'gallery']);
    const third = applyAction(second, lower).state;
    expect(third.miners).toEqual(['lower', 'exit', 'gallery']);
    expect(adapter.extractPacing!(third, 3, [start, first, second, third]).synergyTriggered).toBe(false);
  });

  it('distinguishes standing under a falling rock from losing the only exit beyond it', () => {
    const start = cave(['side2', 'exit', 'exit'], [{ cell: 'side1', at: 1 }]);
    const stranded = applyAction(start, hold);
    expect(stranded.state.result).toBe('cut-off');
    expect(stranded.events).toContainEqual({ kind: 'cut-off', miner: 0, cell: 'side1' });
    const buried = applyAction(start, lower);
    expect(buried.state.result).toBe('buried');
    expect(buried.events).toContainEqual({ kind: 'buried', miner: 0, cell: 'side1' });
    expect(adapter.previewAction!(start, lower, {})?.deltas).toContainEqual(expect.objectContaining({ targetId: 'miner0', lethal: true }));
    expect(legal(buried.state)).toEqual([]);
  });

  it('reflects at rubble, still guiding miners on the near side and disabling the collapsed fork', () => {
    const start = cave(['side1', 'exit', 'upper'], [{ cell: 'upper', at: 1 }]);
    const cleared = applyAction(start, hold).state;
    expect(cleared.miners[2]).toBe('gallery');
    expect(legal(cleared)).not.toContainEqual(upper);
    const reflected = applyAction(cleared, hold);
    expect(reflected.events).toContainEqual({ kind: 'echo', route: ['exit', 'lower', 'gallery'], reflection: 'rubble' });
    expect(reflected.state.miners).toEqual(['side1', 'exit', 'lower']);
  });

  it('lets the rear miner keep a fork locked as the front one leaves', () => {
    const start = cave(['side1', 'upper', 'left1'], []);
    const next = applyAction(start, hold).state;
    expect(next.miners).toEqual(['side1', 'gallery', 'upper']);
    expect(legal(next)).not.toContainEqual(upper);
    expect(legal(applyAction(next, hold).state)).toContainEqual(upper);
  });

  it('accepts the last possible escape, while failing a miner one step short', () => {
    const last = { ...cave(['exit', 'exit', 'lower'], []), beat: DEADLINE - 1 };
    const rescued = applyAction(last, hold).state;
    expect(rescued.result).toBe('rescued');
    expect(legal(rescued)).toEqual([]);
    const short = applyAction({ ...cave(['exit', 'exit', 'gallery'], []), beat: DEADLINE - 1 }, hold).state;
    expect(short.result).toBe('timeout');
    expect(short.miners[2]).toBe('lower');
  });

  it('allows a miner to leave a marked cell on the same beat that it falls', () => {
    const start = cave(['side1', 'gallery', 'right1'], [{ cell: 'right1', at: 1 }]);
    expect(applyAction(start, upper).state.result).toBe('playing');
    expect(applyAction(start, hold).state.result).toBe('buried');
    const delayed = createCave(41, 1);
    const immediate = createCave(41, 0);
    expect(delayed.miners).toEqual(immediate.miners);
    expect(delayed.falls).toEqual(immediate.falls.map(f => ({ cell: f.cell, at: Math.min(DEADLINE, f.at + 1) })));
  });
});
