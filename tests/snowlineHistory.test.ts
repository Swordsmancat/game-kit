import { describe, expect, it } from 'vitest';
import { createMemoryStorage, type HostStorageBridge } from '@game-kit/core';
import { createVersionedSaveStore } from '@game-kit/plugin-runtime';
import { replayRepro, type ReproRecord } from '@game-kit/sim-tools';
import {
  migrateTicket, move, readPatrol, start, type Move, type Patrol,
} from '../.agents/skills/game-design/examples/snowline-patrol';

// Independent tickets from the exercise book, not serialized by the reader under test.
const old = {
  formatVersion: 1, gameVersion: '1.0', contentVersion: 'winter-4',
  state: { rules: 4, seed: 7, formation: 'fox/hawk', cache: 'A-17', bag: null, stamina: 3 },
};
const key = 'snowline.patrol';
function open(storage: HostStorageBridge) {
  return createVersionedSaveStore({
    key, formatVersion: 2, gameVersion: '2.0', contentVersion: 'winter-5',
    migrations: { 1: migrateTicket }, validate: readPatrol, getStorage: () => storage,
  });
}
function isolated(ticket: unknown) {
  const storage = createMemoryStorage();
  storage.setItem(key, JSON.stringify(ticket));
  return storage;
}

// Hand ledger. The current recorder can play an older expedition. Checkpoint 1
// identifies the promised item and enemy order, not just aggregate health or loot.
const seen: Patrol = { rules: 4, seed: 7, formation: 'fox/hawk', drop: 'A-17', carried: false, stamina: 3 };
const packed: Patrol = { ...seen, carried: true };
const escaped: Patrol = { ...packed, stamina: 2 };
const current: Patrol = { rules: 5, seed: 7, formation: 'hawk/fox', drop: 'B-04', carried: false, stamina: 3 };
const history: ReproRecord<Patrol, Move, Patrol> = {
  gameVersion: '2.0', contentVersion: 'winter-5', sceneId: 'patrol-4', seed: 7,
  initialState: { rules: 4, seed: 7, formation: null, drop: null, carried: false, stamina: 3 },
  steps: [{ input: 'scout' }, { input: 'take' }, { input: 'left' }],
  checkpoints: [{ stepIndex: 1, value: seen }, { stepIndex: 2, value: packed }, { stepIndex: 3, value: escaped }],
};

// Only a complete, correctly identified patrol can answer the history question.
function recount(record: typeof history) {
  if (record.sceneId !== `patrol-${record.initialState.rules}` || record.seed !== record.initialState.seed ||
      !readPatrol(record.initialState) || record.initialState.formation !== null) throw new Error('wrong expedition');
  if (record.steps.length !== 3 || record.checkpoints.length !== 3 ||
      record.checkpoints.some((cp, i) => cp.stepIndex !== i + 1) || record.checkpoints[2]!.value.stamina === 3) {
    throw new Error('missing battle');
  }
  return replayRepro(record, move, state => state);
}

describe('雪线末班 · 北坡巡线', () => {
  it('reads a v1 ticket without replacing the original, rejects unavailable rules and a double claim', () => {
    const original = isolated(old);
    expect(open(original).load().status).toBe('migrated');
    expect(original.getItem(key)).toBe(JSON.stringify(old));
    for (const ticket of [
      { ...old, state: { ...old.state, rules: 6 } },
      { ...old, state: { ...old.state, bag: 'A-17' } },
      { ...old, state: { ...old.state, cache: null } },
      { ...old, formatVersion: 3 },
    ]) {
      const copy = isolated(ticket);
      const store = open(copy);
      expect(store.load().status).toBe(ticket.formatVersion === 3 ? 'incompatible_future' : 'corrupt');
      expect(store.save(start(7))).toBe(false);
      expect(copy.getItem(key)).toBe(JSON.stringify(ticket));
    }
  });

  it('keeps what was seen through claim, re-save and reopen, and disallows a second claim or battle', () => {
    const storage = isolated(old);
    const store = open(storage);
    const restored = store.load().state!;
    expect(restored).toEqual(seen);
    const after = move(restored, 'take');
    expect(after).toEqual(packed);
    const alreadyTaken = isolated({ ...old, state: { ...old.state, bag: 'A-17', cache: null } });
    const carried = open(alreadyTaken).load().state!;
    expect(carried).toEqual(packed);
    expect(move(carried, 'take')).toEqual(packed);
    expect(store.save(after)).toBe(true);
    expect(JSON.parse(storage.getItem(key)!)).toMatchObject({ formatVersion: 2, contentVersion: 'winter-5', state: packed });
    const next = open(storage).load();
    expect(next).toMatchObject({ status: 'ok', state: packed });
    expect(move(next.state!, 'scout')).toEqual(packed);
    expect(move(next.state!, 'take')).toEqual(packed);
    expect(move(next.state!, 'left')).toEqual(escaped);
    expect(move(next.state!, 'right')).toEqual({ ...packed, stamina: 0 });
    expect(open(storage).save(escaped)).toBe(true);
    expect(move(open(storage).load().state!, 'right')).toEqual(escaped);
  });

  it('can read and preserve an altered promise but cannot authenticate it as the result of that scout', () => {
    for (const wrong of [{ ...seen, drop: 'B-04' }, { ...seen, formation: 'hawk/fox' }] as const) {
      const storage = isolated({ ...old, state: { ...old.state, cache: wrong.drop, formation: wrong.formation } });
      const result = open(storage).load();
      expect(result.status).toBe('migrated');
      expect(result.state).not.toEqual(seen);
      expect(open(storage).save(move(result.state!, 'take'))).toBe(true);
      expect(open(storage).load().state).toEqual({ ...wrong, carried: true });
      const swapped = [{ stepIndex: 1, value: wrong }, ...history.checkpoints.slice(1)];
      expect(recount({ ...history, checkpoints: swapped }).firstDivergence).toEqual({ stepIndex: 1, expected: wrong, actual: seen });
    }
  });

  it('recounts all three actions using expedition rules rather than the recorder version, and locates a wrong result', () => {
    expect(recount(history)).toMatchObject({ ok: true, executedSteps: 3, finalState: escaped });
    const changed = [...history.checkpoints.slice(0, 2), { stepIndex: 3, value: { ...escaped, stamina: 1 } }];
    expect(recount({ ...history, checkpoints: changed }).firstDivergence).toEqual({
      stepIndex: 3, expected: { ...escaped, stamina: 1 }, actual: escaped,
    });
    const otherLane = [...history.steps.slice(0, 2), { input: 'right' } as const];
    expect(recount({ ...history, steps: otherLane }).firstDivergence).toMatchObject({ stepIndex: 3, actual: { stamina: 0 } });
    expect(() => recount({ ...history, sceneId: 'patrol-5' })).toThrow('wrong expedition');
    expect(() => recount({ ...history, seed: 8 })).toThrow('wrong expedition');
    expect(() => recount({ ...history, checkpoints: history.checkpoints.slice(0, 2) })).toThrow('missing battle');
    expect(() => recount({ ...history, steps: history.steps.slice(0, 2) })).toThrow('missing battle');
  });

  it('starts new games under different rules even at the same seed, and cannot substitute their ledger', () => {
    const fresh = start(7);
    const encounter = move(fresh, 'scout');
    expect(encounter).toEqual(current);
    const equipped = move(encounter, 'take');
    expect(move(equipped, 'left')).toEqual({ ...current, carried: true, stamina: 0 });
    expect(move(equipped, 'right')).toEqual({ ...current, carried: true, stamina: 1 });
    const freshRun = { ...history, sceneId: 'patrol-5', initialState: fresh };
    const wrongRun = recount(freshRun);
    expect(wrongRun.firstDivergence).toEqual({ stepIndex: 1, expected: seen, actual: current });
    const failed = { ...current, carried: true, stamina: 0 };
    const checkpoints = [
      { stepIndex: 1, value: current }, { stepIndex: 2, value: { ...current, carried: true } }, { stepIndex: 3, value: failed },
    ];
    expect(recount({ ...freshRun, checkpoints })).toMatchObject({ ok: true, finalState: failed });
  });
});
