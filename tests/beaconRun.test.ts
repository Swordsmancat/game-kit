import { describe, expect, it } from 'vitest';
import { checkContent, projectContent } from '@game-kit/plugin-selector/generate';
import { createBeaconRunDevAdapter } from '../experiments/beacon-run/src/dev/adapter';
import { initialState, legal, step, tables, type Tables } from '../experiments/beacon-run/src/core/game';

const adapter = createBeaconRunDevAdapter();
const contract = adapter.content!;
const source = { version: 1, tables } as const;

describe('守潮灯塔', () => {
  it('replays a perfect defense via the public adapter, then starts a clean harbor', () => {
    const start = initialState();
    let state = start;
    const weapons = { t: 'tide', b: 'bell', f: 'flare' };
    for (const shot of 't1 t1 t0 t0 b1 t2 t1 t1 t2 b0 t0 t0 t1 b0 f2'.split(' ')) {
      const id = weapons[shot[0] as keyof typeof weapons];
      if (id !== state.weapon) state = adapter.applyAction(state, { kind: 'equip', id }, {}).state;
      const input = { kind: 'fire', lane: Number(shot[1]) } as const;
      expect(adapter.isLegalAction!(state, input, {})).toBe(true);
      state = adapter.applyAction(state, input, {}).state;
    }
    expect(adapter.isWin!(state)).toBe(true);
    expect(state).toMatchObject({ turn: 15, kills: 15, hull: 3, enemies: [] });
    expect(state.events.filter(e => e.kind === 'hit').map(e => e.id)).toEqual(['shoal', 'tail']);
    expect(legal(state, { kind: 'fire', lane: 0 })).toBe(false);
    expect(start).toEqual(initialState());
  });

  it('loses by neglecting the other lanes and blocks terminal inputs', () => {
    let state = initialState();
    for (let i = 0; i < 25 && !adapter.isTerminal!(state); i++) state = step(state, { kind: 'fire', lane: 0 });
    expect(state).toMatchObject({ phase: 'lost', hull: 0 });
    expect(adapter.isWin!(state)).toBe(false);
    expect(() => step(state, { kind: 'equip', id: 'bell' })).toThrow();
    expect(legal(initialState(), { kind: 'fire', lane: 3 })).toBe(false);
  });

  it('binds one percentage to each rare weapon, and the projected game uses the new damage', () => {
    const result = projectContent(contract, source, 'base', { intent: '把所有稀有武器的攻击力提高10%' });
    expect(result.issues).toEqual([]);
    expect(result.changes.map(row => [row.id, row.after?.attack])).toEqual([['tide', 110], ['flare', 88]]);
    const data = result.candidate.tables as unknown as Tables;
    expect(step(initialState(data), { kind: 'fire', lane: 1 }, data)).toMatchObject({
      enemies: [{ hp: 70, distance: 3 }], feedback: '潮矛 · 命中 110',
    });
    expect(initialState().attack).toBe(100);
  });

  it('resolves split children once, advances them, and unlocks a new weapon after a multi-kill', () => {
    const data = structuredClone(tables);
    Object.assign(data.enemies.find(e => e.id === 'skiff')!, { behavior: 'split', child: 'shard' });
    data.weapons.push({ id: 'ice', name: '冰矢', rarity: 'rare', attack: 210, unlockKills: 3 });
    data.feedback[0] = { id: 'hit', label: '直击', color: '#89fcf2' };
    expect(checkContent(contract, { version: 1, tables: data }).issues).toEqual([]);
    let state = initialState(data);
    const ice = { kind: 'equip', id: 'ice' } as const;
    for (const lane of [1, 1]) state = step(state, { kind: 'fire', lane }, data);
    expect(state).toMatchObject({ feedback: '潮矛 · 直击 100', feedbackColor: '#89fcf2',
      enemies: [{ lane: 0, distance: 2, hp: 60 }, { lane: 2, distance: 2, hp: 60 }] });
    expect(legal(state, ice, data)).toBe(false);
    state = step(state, { kind: 'equip', id: 'bell' }, data);
    state = step(state, { kind: 'fire', lane: 0 }, data);
    expect(state.events).toContainEqual({ kind: 'unlock', id: 'ice' });
    expect(step(state, ice, data)).toMatchObject({ attack: 210, turn: 3 });
  });

  it('keeps new arrivals out of the current shot and checks their references', () => {
    const spawn = { id: 'reinforcement', turn: 1, lane: 0, distance: 5, enemy: 'shell' };
    const edit = { operation: 'create', target: 'spawns', rows: [spawn] };
    const result = projectContent(contract, source, 'base', { edit });
    expect(result.issues).toEqual([]);
    const data = result.candidate.tables as unknown as Tables;
    expect(step(initialState(data), { kind: 'fire', lane: 0 }, data).enemies).toContainEqual({
      id: spawn.id, enemy: 'shell', lane: 0, hp: 100, distance: 5,
    });
    expect(projectContent(contract, source, 'base', { edit: { ...edit, rows: [{ ...spawn, enemy: 'missing' }] } }).issues)
      .toContainEqual(expect.objectContaining({ code: 'REFERENCE', field: 'enemy' }));
  });

  it('rejects recursive splits, unreadable feedback, unreachable unlocks and unwinnable rushes', () => {
    function codes(data: Tables) {
      return checkContent(contract, { version: 1, tables: data }).issues.map(issue => issue.code);
    }
    const data = structuredClone(tables);
    data.enemies.find(e => e.id === 'shell')!.child = 'shell';
    data.feedback[0]!.color = '#012345';
    expect(codes(data)).toEqual(expect.arrayContaining(['SPLIT', 'FEEDBACK']));
    const short = { ...tables, spawns: tables.spawns.slice(0, 1) };
    expect(codes(short)).toContain('UNREACHABLE_UNLOCK');
    const swarm = [0, 1, 2].map(lane => ({ id: String(lane), turn: 0, lane, distance: 1, enemy: 'skiff' }));
    expect(codes({ ...tables, spawns: swarm })).toContain('UNWINNABLE');
  });
});
