import { describe, expect, it } from 'vitest';
import { isWin, type Action, type State } from '../experiments/press-v1/src/core/model';
import { applyAction, legal } from '../experiments/press-v1/src/core/rules';
import { extractPacing } from '../experiments/press-v1/src/dev/observations';
import { previewAction } from '../experiments/press-v1/src/dev/preview';

const left = { kind: 'press', decision: 'left' } as const;
const right = { kind: 'press', decision: 'right' } as const;
const clear = { kind: 'tear', decision: 'left' } as const;
const cut = { kind: 'trim', decision: '水' } as const;

function order(leftText: string, rightText: string): State {
  return {
    columns: { left: { remaining: leftText, red: '' }, right: { remaining: rightText, red: '' } },
    rack: { 山: '山', 水: '水', 火: '火' }, beatLimit: 18, beatsLeft: 18, lastRun: 0,
  };
}

function play(state: State, ...actions: Action[]): State {
  for (const action of actions) state = applyAction(state, action).state;
  return state;
}

describe('隔栏偷字', () => {
  it('turns the same right-hand copy into a double or a jam by changing which head is borrowed first', () => {
    const initial = order('水山火水山火水山火水山火', '火水火山火水火山火水火山');
    const formed = play(initial, left, right);
    expect(formed.rack.水).toBe('水火');
    expect(extractPacing(formed).synergyTriggered).toBe(false);
    const double = play(formed, right);
    expect(double.columns.right).toEqual({ remaining: '山火水火山火水火山', red: '' });
    expect(double.rack.水).toBe('水火山');
    expect(extractPacing(double).synergyTriggered).toBe(true);

    const reversed = play(initial, right, left, right);
    expect(reversed.columns.right).toEqual({ remaining: '火山火水火山火水火山', red: '水' });
    expect(extractPacing(reversed).synergyTriggered).toBe(false);
  });

  it('keeps the unprinted head available to the other column while a bad tail blocks the press', () => {
    const initial = order('水水山水火山水火山水火山', '火水火山火水火山火水火山');
    const jam = play(initial, left, left);
    expect(jam.columns.left).toEqual({ remaining: '山水火山水火山水火山', red: '火' });
    expect(jam.rack.水).toBe('水火火');
    expect(previewAction(jam, left).legal).toBe(false);
    expect(legal(jam)).not.toContainEqual(left);
    expect(play(jam, right).rack.火).toBe('火山');
    const cleared = play(jam, clear);
    const trimmed = play(initial, left, cut, left);
    expect(trimmed.columns).toEqual(cleared.columns);
    expect(trimmed.beatsLeft).toBe(cleared.beatsLeft);
    expect(trimmed.rack.水).toBe('水火');
    expect(cleared.rack.水).toBe('水火火');
  });

  it('stops at the first wrong letter even if the third matches, and keeps the whole spoiled suffix', () => {
    const state: State = { ...order('水山火', '山'), rack: { 山: '山', 水: '水火火', 火: '火' }, beatsLeft: 5 };
    const result = applyAction(state, left);
    expect(result.state.columns.left).toEqual({ remaining: '山火', red: '火火' });
    expect(result.events).toContainEqual({ kind: 'jammed', side: 'left', red: '火火', expected: '山' });
    expect(result.state.rack.水).toBe('水火火');
  });

  it('loses on overrun at the deadline but can clear the entire strip with one extra beat', () => {
    const end: State = { ...order('水', ''), rack: { 山: '山', 水: '水火山', 火: '火' }, beatsLeft: 1 };
    const preview = previewAction(end, left);
    expect(preview.deltas).toContainEqual({ targetId: 'left', field: 'red', before: 0, after: 2, tag: 'negative' });
    const expired = play(end, left);
    expect(isWin(expired)).toBe(false);
    expect(legal(expired)).toEqual([]);
    const onTime = play({ ...end, beatsLeft: 2 }, left, clear);
    expect(isWin(onTime)).toBe(true);
    expect(onTime.beatsLeft).toBe(0);
    expect(extractPacing(onTime).synergyTriggered).toBe(false);
    expect(legal(onTime)).toEqual([]);
  });
});
