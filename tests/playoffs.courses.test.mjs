import { it, expect } from 'vitest';
import { rules } from '../experiments/playoffs/entries/334d838d41/src/core/game';
import { analysis } from '../experiments/playoffs/entries/334d838d41/src/core/analysis';
import { describeAttempt } from '../experiments/playoffs/v32/core/learning';
import { accept, begin, present } from '../experiments/playoffs/v32/courses/session.mjs';
import { analyzeSession, continuation } from '../experiments/playoffs/v32/courses/results.mjs';

// Use a real prior game so changes to this year's content cannot alter the session invariants.
const stages = ['潮起', '潮落'].map(title => ({ title, rules }));
const catalog = [{ id: 'pearls', stages }];
const context = { catalog, buildId: 'series', describeAttempt };
const enter = stage => ({ type: 'enter', game: 0, stage });
function series() {
  const session = begin(catalog, 'series', 'local-play');
  const send = cmd => expect(accept(session, { revision: session.revision, ...cmd }, catalog)).toBe(true);
  const deny = cmd => {
    const before = structuredClone(session);
    expect(accept(session, { revision: session.revision, ...cmd }, catalog)).toBe(false);
    expect(session).toEqual(before);
  };
  const win = () => {
    let state = rules.start(0);
    while (!rules.end(state)) {
      const move = analysis.strategy(state);
      send({ type: 'play', move });
      state = rules.apply(state, move);
    }
    expect(rules.end(state).won).toBe(true);
  };
  const results = () => analyzeSession(structuredClone(session), context);
  return { session, send, deny, win, results };
}

it('requires an actual move on the next board and counts each first clear only once', () => {
  const { session, send, deny, win, results } = series();
  deny(enter(1));
  send(enter(0));
  deny({ type: 'play', move: 'illegal' });
  deny({ type: 'retry' });
  deny(enter(1));
  win();
  expect(session.current.stage).toBe(0);
  send({ type: 'retry' });
  deny({ type: 'play', move: 'grow-3', revision: 0 });
  win();
  send(enter(1));
  send({ type: 'home' });
  const rows = () => continuation([results()], catalog)[0].transitions;
  expect(rows()).toEqual([{ from: 1, to: 2, eligible: 1, entered: 1, continued: 0, rate: 0 }]);
  expect(present(session, catalog).games[0].levels[1].unlocked).toBe(true);
  send(enter(1));
  send({ type: 'play', move: 'grow-3' });
  send({ type: 'home' });
  send({ type: 'comment', game: 0, text: ' 我在试另一条路 ' });
  expect(rows()).toEqual([{ from: 1, to: 2, eligible: 1, entered: 1, continued: 1, rate: 1 }]);
  expect(results().games[0]).toMatchObject({ comment: '我在试另一条路', highestPlayed: 2, cleared: 1 });
  expect(results().games[0].levels[1].firstOutcome).toBe('unfinished');
  expect(continuation([], catalog)[0].transitions[0].rate).toBeNull();
});

it('excludes empty visits, stale builds, QA and endings contradicted by the moves', () => {
  const { session, send, results } = series();
  send(enter(0));
  expect(results().excluded).toBe('noInput');
  send({ type: 'play', move: 'grow-3' });
  send({ type: 'retry' });
  expect(results().games[0].levels[0].attempts.map(a => a.status)).toEqual(['restarted']);
  expect(analyzeSession({ ...session, source: 'e2e' }, context).excluded).toBe('source');
  expect(analyzeSession({ ...session, build: 'other' }, context).excluded).toBe('build');
  session.games[0].levels[0].history[0].end = { won: true };
  expect(results().excluded).toBe('replay');
});
