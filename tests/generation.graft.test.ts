import { describe, expect, it } from 'vitest';
import { byDecision, inspect } from '../experiments/graft-v1/src/core/crown';
import { applyAction, legal, type Action, type State } from '../experiments/graft-v1/src/core/game';
import { createDevAdapter } from '../experiments/graft-v1/src/dev/adapter';

const adapter = createDevAdapter();
const graft = (decision: string): Action => ({ kind: 'graft', decision });

function canopy(flowers: number, edges: string[], day = 0): State {
  const branches = Array<boolean>(40).fill(false);
  let nodes = 0;
  for (const edge of edges) {
    const stroke = byDecision.get(edge)!;
    nodes |= stroke.points;
    branches[stroke.first] = true;
    if (stroke.second !== undefined) branches[stroke.second] = true;
  }
  return {
    flowers, branches, nodes, day, frostDays: 8, ...inspect(branches, flowers),
    last: day ? { decision: edges[edges.length - 1]!, ripened: 0 } : null,
  };
}

const ring = ['A1-C1', 'A2-C2', 'A1-A2', 'C1-C2'];

describe('一枝两圈', () => {
  it('shares a divider between two flowers, unlocking a two-edge seal for the next day', () => {
    const tree = canopy(0x0777, [...ring, 'C2-E2', 'E1-E2']);
    expect(tree.fruit).toBe(0);
    expect(legal(tree)).not.toContainEqual(graft('C1-E1'));
    const split = applyAction(tree, graft('B1-B2'));
    expect(split.events).toContainEqual({ kind: 'ripened', cells: 0b11 });
    expect(adapter.extractPacing!(split.state, 1, [tree, split.state]).synergyTriggered).toBe(true);
    const extension = graft('C1-E1');
    expect(legal(split.state)).toContainEqual(extension);
    expect(adapter.previewAction!(split.state, extension, {})?.chainNodes).toContainEqual({
      sourceId: 'C1-E1', targetId: 'C1', label: '结金果',
    });
    const closed = applyAction(split.state, extension).state;
    expect(closed.day).toBe(2);
    expect(closed.fruit).toBe(0b111);
    expect(adapter.extractPacing!(closed, 2, [tree, split.state, closed]).synergyTriggered).toBe(true);
  });

  it('withdraws buds from an empty slice without removing the original fruit or junction', () => {
    const wide = canopy(0x1f71, ring);
    expect(legal(wide)).toContainEqual(graft('C1-E1'));
    const cut = applyAction(wide, graft('B1-B2')).state;
    expect(cut.fruit).toBe(1);
    expect(legal(cut)).toContainEqual(graft('C1-D1'));
    expect(adapter.previewAction!(cut, graft('C1-E1'), {})?.legal).toBe(false);
    expect(() => applyAction(cut, graft('C1-E1'))).toThrow(/绿芽/);
    expect(adapter.extractPacing!(cut, 1, [wide, cut]).synergyTriggered).toBe(false);
  });

  it('settles the final graft before frost, letting a shared divider beat a single seal', () => {
    const lastMorning = canopy(0x0777, [
      ...ring, 'C2-D2', 'A3-C3', 'C3-D3', 'A4-C4', 'C4-D4', 'D1-D2',
      'A2-A4', 'B2-B4', 'C2-C4', 'D2-D4',
    ], 7);
    const harvest = applyAction(lastMorning, graft('B1-B2'));
    const frost = applyAction(lastMorning, graft('C1-D1'));
    expect(harvest.events.at(-1)).toEqual({ kind: 'harvest', fruit: 8, day: 8 });
    expect(frost.events.at(-1)).toEqual({ kind: 'frost', fruit: 7, day: 8 });
    expect(legal(harvest.state)).toEqual([]);
    expect(legal(frost.state)).toEqual([]);
    expect(() => applyAction(frost.state, graft('B1-B2'))).toThrow(/结束/);
    const extraDay = applyAction({ ...lastMorning, frostDays: 9 }, graft('C1-D1'));
    const saved = applyAction(extraDay.state, graft('B1-B2'));
    expect(saved.events.at(-1)).toEqual({ kind: 'harvest', fruit: 9, day: 9 });
  });
});
