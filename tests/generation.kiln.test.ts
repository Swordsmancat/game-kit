import { describe, expect, it } from 'vitest';
import { applyAction, legal, outcome, type Action, type State } from '../experiments/kiln-v1/src/core/kiln';
import { pacing, previewAction } from '../experiments/kiln-v1/src/dev/observations';

const gentle = { kind: 'kiln', decision: '文火' } as const;
const fierce = { kind: 'kiln', decision: '武火' } as const;
const vent = { kind: 'kiln', decision: '开风门' } as const;
const load: State = {
  stacks: [
    { pieces: ['武武文', '文文文', '文武武'], lit: 0 },
    { pieces: ['文武文', '文武文', '武文武'], lit: 0 },
    { pieces: ['武文武', '武武文', '文文武'], lit: 0 },
  ],
  steps: 0, stepLimit: 18, delivered: 0, cracked: 0, lastBatch: 0,
};

function fire(s: State, ...moves: Action[]) {
  return moves.reduce((state, action) => applyAction(state, action).state, s);
}

describe('共用风门', () => {
  it('同收两件会抹掉第三件刚亮的文印，直接补武火无效', () => {
    const red = fire(load, gentle, fierce, fierce, gentle);
    expect(red.stacks.map(stack => stack.lit)).toEqual([3, 3, 2]);
    expect(pacing(red).synergyTriggered).toBe(false);
    const preview = previewAction(red, vent);
    expect(preview.deltas).toContainEqual(expect.objectContaining({ targetId: '右摞', field: '亮印', before: 2, after: 1 }));
    const cooled = fire(red, vent);
    expect(cooled.delivered).toBe(2);
    expect(cooled.stacks.map(stack => stack.lit)).toEqual([0, 0, 1]);
    expect(pacing(cooled).synergyTriggered).toBe(true);
    expect(legal(cooled)).not.toContainEqual(fierce);
    expect(() => applyAction(cooled, fierce)).toThrow('全窑无变化');
    const reheated = fire(cooled, gentle, fierce);
    expect(reheated.stacks[2]?.lit).toBe(3);
    expect(pacing(reheated).synergyTriggered).toBe(false);
    expect(pacing(fire(reheated, vent)).synergyTriggered).toBe(false);
  });

  it('追第三只烧裂两只红坯，补位的同火坯不能偷吃本步火', () => {
    const red = fire(load, gentle, fierce, fierce, gentle);
    // Both incoming pieces start with 文. They stay cold even if 文 caused the breakage.
    const gentleBreak = fire(red, gentle);
    expect(gentleBreak.stacks.map(stack => stack.lit)).toEqual([0, 0, 2]);
    const { state, events } = applyAction(red, fierce);
    expect(state.cracked).toBe(2);
    expect(state.stacks.map(stack => stack.lit)).toEqual([0, 0, 3]);
    expect(events.filter(e => e.kind === 'cracked')).toMatchObject([{ stack: 0 }, { stack: 1 }]);
    expect(outcome(state)).toBe('firing');
    const lost = fire(state, gentle);
    expect(lost.cracked).toBe(3);
    expect(outcome(lost)).toBe('shortage');
    expect(legal(lost)).toEqual([]);
    expect(previewAction(lost, vent).legal).toBe(false);
    expect(() => applyAction(lost, vent)).toThrow('已收窑');
  });

  it('末步必须真的开门，亮满三印仍未交货', () => {
    const last: State = {
      steps: 17, stepLimit: 18, delivered: 6, cracked: 2, lastBatch: 0,
      stacks: [{ pieces: [], lit: 0 }, { pieces: [], lit: 0 }, { pieces: ['文文武'], lit: 2 }],
    };
    expect(outcome(fire(last, fierce))).toBe('deadline');
    const onTime = fire({ ...last, steps: 16 }, fierce, vent);
    expect(onTime.delivered).toBe(7);
    expect(outcome(onTime)).toBe('fulfilled');
    expect(legal(onTime)).toEqual([]);
  });
});
