import { it, expect } from 'vitest';
import { fresh, record, replay, continues } from '../experiments/playoffs/v33/core/tape';
import { idle, Right, Pointer, Up, Left } from '../experiments/playoffs/v33/core/types';
import { rules as stops } from '../experiments/playoffs/v33/stops/core/game';
import { rules as tail } from '../experiments/playoffs/v33/tail/core/game';
import { rules as floes } from '../experiments/playoffs/v33/floes/core/game';
import { rules as drums } from '../experiments/playoffs/v33/drums/core/game';
import { rules as swarm } from '../experiments/playoffs/v33/swarm/core/game';
import { begin, accept, present } from '../experiments/playoffs/v33/session.mjs';
import { analyze } from '../experiments/playoffs/v33/results.mjs';

const catalog = new Map(Object.entries({ stops, tail, floes }).map(([id, rules]) => [id, { id, turns: true, rules }]));
const protocol = { groups: [{ id: 'snow', games: [...catalog.values()], paper: 'stops' }] };
const context = { catalog, protocol, replay, continues };
const press = mask => ({ ...idle, mask });
function steps(...moves) {
  const tape = fresh(0);
  for (const m of moves) record(tape, press(m), true);
  return tape;
}

it('counts distinct consecutive snow turns and rejects invalid, missing or backdated inputs', () => {
  const t = steps(Right, Right);
  expect(replay(stops, t, true).stats).toMatchObject({ hits: 2, duration: 2, presses: 2, first: 1, longestGap: 1 });
  expect(replay(stops, steps(Left), true)).toBeNull();
  expect(replay(stops, { ...t, frames: 3 }, true)).toBeNull();
  expect(continues(t, steps(Right, Up))).toBe(false);
  expect(continues({ seed: 0, frames: 2, changes: [] }, t)).toBe(false);
});

it('includes the opening and final silence and keeps timed key edges across refresh', () => {
  const tape = fresh(0);
  for (let t = 0; t < 120; t++) record(tape, idle, false);
  record(tape, press(Left), false);
  const partial = structuredClone(tape);
  for (let t = 0; t < 180; t++) record(tape, press(Left), false);
  expect(continues(partial, tape)).toBe(true);
  expect(replay(drums, tape, false).stats).toMatchObject({ first: 2.02, longestGap: 3, hits: 1, special: 1, presses: 1 });
  expect(replay(drums, { ...tape, changes: [[120, Left, 0, 0], [120, Right, 0, 0]] }, false)).toBeNull();
  expect(replay(drums, { ...tape, frames: 3601 }, false)).toBeNull();
});

it('replays pointer movement while held and rejects out-of-field coordinates', () => {
  const tape = fresh(1);
  let state = swarm.init(1);
  for (const x of [580, 660, 700, 280]) {
    const command = { mask: Pointer, x, y: 251 };
    record(tape, command, false);
    state = swarm.step(state, command);
  }
  expect(replay(swarm, tape, false).state.player).toEqual(state.player);
  tape.changes[1][2] = 801;
  expect(replay(swarm, tape, false)).toBeNull();
});

it('keeps one resumable run per game, reveals paper choice only after voting and excludes QA and altered data', () => {
  const s = begin(context, 'match', 'local-play');
  const send = command => accept(s, { build: 'match', revision: s.revision, ...command }, context);
  const attempt = { type: 'save', id: 'stops', start: 'first', index: 0, status: 'pause', tape: steps(Right) };
  const vote = { type: 'pick', id: 'snow', value: 'tail' };
  expect(send(vote)).toBe(false);
  expect(send({ ...attempt, status: 'end' })).toBe(false);
  expect(send(attempt)).toBe(true);
  expect(send({ ...attempt, revision: 0 })).toBe(false);
  expect(send({ ...attempt, tape: steps(Up) })).toBe(false);
  expect(send({ ...attempt, tape: steps(Right, Up), status: 'home' })).toBe(true);
  expect(send({ ...attempt, start: 'new', index: 1 })).toBe(false);
  expect(send({ ...attempt, start: 'new', index: 1, tape: { ...steps(Right), seed: 1 } })).toBe(true);
  expect(send({ ...attempt, id: 'tail' })).toBe(true);
  expect(send(vote)).toBe(false);
  expect(send({ ...attempt, id: 'floes', tape: steps(Up) })).toBe(true);
  expect(present(s, context).groups[0].paper).toBeUndefined();
  expect(send(vote)).toBe(true);
  expect(present(s, context).groups[0].paper).toBe('stops');
  expect(send({ type: 'note', id: 'tail', answer: 'yes', comment: '挪队尾' })).toBe(true);
  const report = () => analyze(s, 'match', context);
  expect(report().groups[0]).toMatchObject({ eligible: true, replacedPaper: true });
  expect(report().groups[0].games.find(g => g.id === 'stops')).toMatchObject({ played: 2, new: 1, retry: 0 });
  expect(send({ ...vote, value: 'none' })).toBe(true);
  expect(report().groups[0].replacedPaper).toBeNull();
  expect(analyze({ ...s, source: 'e2e' }, 'match', context)).toEqual({ excluded: 'source' });
  expect(analyze(s, 'wrong', context)).toEqual({ excluded: 'build' });
  s.games.stops.runs[0].stats.hits++;
  expect(report()).toEqual({ excluded: 'replay' });
});
