import { describe, expect, it } from 'vitest';
import { generateSelector } from '@game-kit/plugin-selector/generate';
import { applyRailBreachAction, createClimaxReproState, createInitialRailBreachState } from '../games/rail-breach/src/core/railBreach';
import type { RailBreachState } from '../games/rail-breach/src/core/types';
import { createRailBreachDevAdapter } from '../games/rail-breach/src/dev/adapter';
import { createRailSelectors, railSelectorView } from '../games/rail-breach/src/dev/selectors';

const language = createRailSelectors();
const adapter = createRailBreachDevAdapter();
const preview = adapter.previewAction!;

function selectIds(state: RailBreachState, intent: string) {
  const { rule } = generateSelector(language, { intent });
  const view = railSelectorView(state, rule.domain, 'current');
  const selection = language.compile(rule.domain, rule).select(view);
  expect(selection.status).toBe('complete');
  return selection.yes.map(index => view.fact(view.rows.enemy![index], 'id', 'enemy'));
}

describe('Rail Breach semantic targeting', () => {
  it('reports insufficient charge even when the enemy has space to move', () => {
    const state = createInitialRailBreachState(101);
    expect(selectIds(state, '可拉取的敌人')).toEqual([]);
    expect(preview(state, { kind: 'pull', enemyId: 3 }, {})).toMatchObject({
      legal: false, reason: expect.stringContaining('磁能不足'), deltas: [],
    });
  });

  it('keeps the nearest blocked enemy unless the request filters for legal pulls', () => {
    const state = applyRailBreachAction(createClimaxReproState(), { kind: 'end_turn' }).state;
    for (const board of [state, { ...state, enemies: [...state.enemies].reverse() }]) {
      expect(selectIds(board, '距离玩家最近的一个敌人')).toEqual([1]);
      expect(selectIds(board, '最近的一个可拉取的敌人')).toEqual([3]);
      for (const enemyId of [1, 2]) {
        expect(preview(board, { kind: 'pull', enemyId }, {})).toMatchObject({
          legal: false, reason: expect.stringContaining('占用'), deltas: [],
        });
      }
    }
  });

  it('previews the actual displacement and cost without spending charge or advancing the turn', () => {
    const state = createClimaxReproState();
    const before = structuredClone(state);
    const action = { kind: 'pull', enemyId: 1 } as const;
    expect(preview(state, action, {})).toMatchObject({ legal: true, deltas: expect.arrayContaining([
      { targetId: '1', field: 'x', before: 2, after: 1 },
      { targetId: 'player', field: 'magnetCharge', before: 2, after: 0 },
    ]) });
    expect(state).toEqual(before);
    const next = applyRailBreachAction(state, action).state;
    expect(next.turn).toBe(before.turn);
    expect(next.magnetCharge).toBe(0);
    expect(next.enemies.find(enemy => enemy.id === 1)).toMatchObject({ x: 1, y: 2 });
    expect(selectIds(next, '可拉取的敌人')).toEqual([]);
  });

  it('blocks repositioning through an enemy even when the destination is empty', () => {
    const state = createInitialRailBreachState(101);
    expect(preview(state, { kind: 'reposition', x: 3, y: 2 }, {})).toMatchObject({ legal: false, deltas: [] });
  });
});
