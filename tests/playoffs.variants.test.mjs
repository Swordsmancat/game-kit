import { expect, it } from 'vitest';
import { fresh, record } from '../experiments/playoffs/v33/core/tape';
import { idle, Left } from '../experiments/playoffs/v33/core/types';
import { pilot } from '../experiments/playoffs/v33/duel/core/pilot';
import { games, replay, continues } from '../experiments/playoffs/v34/core/table';
import { nextEighth, arrange, incoming } from '../experiments/playoffs/v34/core/score';
import { begin, accept, present } from '../experiments/playoffs/v34/session.mjs';
import { analyze } from '../experiments/playoffs/v34/results.mjs';
import protocol from '../experiments/playoffs/v34/protocol.json';

const catalog = new Map(protocol.groups.flatMap(g => g.games.map(game => [game.id, { ...game, rules: games[game.id], turns: false }])));
const context = { catalog, protocol, replay, continues };
const hold = () => ({ ...idle, mask: Left });
function make() {
  const s = begin(context, 'playtest', 'local-play');
  function send(command) { return accept(s, { build: s.build, revision: s.revision, ...command }, context); }
  function attempt(id, index, start, seed, policy = hold, max = 20) {
    const tape = fresh(seed), rules = games[id];
    let state = rules.init(seed);
    while (!state.end && tape.frames < max) {
      const input = policy(state);
      state = rules.step(state, input);
      record(tape, input, false);
    }
    expect(send({ type: 'save', id, start, index, tape, status: state.end ? 'end' : 'pause' })).toBe(true);
  }
  return { s, send, attempt, report: () => analyze(s, s.build, context) };
}

it('keeps what to play and what to develop independent through a revote and reload', () => {
  const { s, send, attempt, report } = make();
  const vote = { id: 'rhythm', type: 'idea', value: 'mirror' };
  for (const id of ['beat', 'duel', 'reply']) attempt(id, 0, 'first', 0);
  expect(send(vote)).toBe(false);
  attempt('mirror', 0, 'first', 0);
  expect(report().groups[1].ideaChoice).toBe('unanswered');
  expect(send({ ...vote, value: 'surge' })).toBe(false);
  expect(send({ ...vote, type: 'pick', value: 'duel' })).toBe(true);
  expect(send(vote)).toBe(true);
  expect(present(s, context).groups[1]).toMatchObject({ pick: 'duel', idea: 'mirror' });
  expect(report().groups[1]).toMatchObject({ replayChoice: 'original', ideaChoice: 'variant' });
  expect(send({ ...vote, value: 'none' })).toBe(true);
  expect(send({ ...vote, type: 'pick', value: 'tie' })).toBe(true);
  expect(report().groups[1]).toMatchObject({ replayChoice: 'tie', ideaChoice: 'none' });
  s.groups[1].idea = 'lure';
  expect(report().excluded).toBe('idea');
});

it('separates win, loss, pause-resume, abandoned and alternate-seed attempts by preceding outcome', () => {
  const { s, send, attempt, report } = make();
  attempt('duel', 0, 'first', 0, pilot, 240);
  attempt('duel', 0, 'first', 0, pilot, 3600);
  attempt('duel', 1, 'new', 1, hold, 3600);
  attempt('duel', 2, 'retry', 1);
  attempt('duel', 3, 'new', 0, pilot, 3600);
  expect(send({ type: 'note', id: 'duel', answer: 'no', comment: '最后两刀' })).toBe(true);
  const game = report().groups[1].games.find(g => g.id === 'duel');
  expect(game).toMatchObject({ played: 4, answer: 'no', wins: 2, after: {
    win: { opportunities: 2, retry: 0, new: 1 }, loss: { opportunities: 1, retry: 1, new: 0 },
    unfinished: { opportunities: 1, retry: 0, new: 1 },
  } });
  expect(analyze({ ...s, source: 'e2e' }, s.build, context).excluded).toBe('source');
});

it('validates the replayed variant counters before counting a session', () => {
  const { s, attempt, report } = make();
  attempt('beat', 0, 'first', 0);
  expect(report().groups[1].games.find(g => g.id === 'beat').played).toBe(1);
  s.games.beat.runs[0].stats.metrics.injected = 1;
  expect(report().excluded).toBe('replay');
});

it('plays the authored pitch on the return swing and leaves the player’s rests silent across the bar boundary', () => {
  let s = games.mirror.init(0);
  const pitches = [];
  for (let frame = 1; frame <= 232; frame++) {
    s = games.mirror.step(s, frame === 121 || frame === 166 ? { ...idle, mask: 2 } : idle);
    if (s.tone === 'strike') pitches.push(s.pitch);
  }
  expect([241, 256, 271, 286].map(frame => incoming(s, frame))).toEqual([pitches[0], null, null, pitches[1]]);
});
it('never repeats a sounded downbeat after pause and aligns the next bar to gameplay frame 121', () => {
  for (const style of ['beat', 'reply', 'mirror']) {
    const events = [];
    for (const completed of [0, 1, 29, 30, 31, 119, 120, 121]) {
      const frame = nextEighth(completed);
      arrange(style, frame, voice => { if (voice === 'kick' || voice === 'rim') events.push([completed, frame, voice]); });
    }
    expect(events).toEqual([[0, 1, 'rim'], [29, 31, 'rim'], [30, 31, 'rim'], [119, 121, 'kick'], [120, 121, 'kick']]);
  }
});
