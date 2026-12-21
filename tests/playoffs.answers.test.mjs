import { expect, it } from 'vitest';
import { analyzeAnswer } from '../experiments/playoffs/answers.mjs';
import { accept, begin, present } from '../experiments/playoffs/session.mjs';
import { rules } from '../experiments/playoffs/entries/334d838d41/src/core/game';
import { render } from '../experiments/playoffs/entries/334d838d41/src/view';
import { rules as flight } from '../experiments/playoffs/entries/0af5faee8c/src/core/game';
import { lesson } from '../experiments/playoffs/v32/courses/kite/core/lesson';
import { describeAttempt, measure } from '../experiments/playoffs/v32/core/learning';
import { compareOpenings } from '../experiments/playoffs/v32/learning.mjs';

// Reuse a real deterministic game on both sides to exercise storage independently of presentation order.
const briefs = ['one', 'two', 'three', 'four', 'five'].map(id => ({ id, name: id }));
const slots = Object.fromEntries(briefs.flatMap(({ id }) => ['kit', 'direct'].map(condition => [id + condition, { brief: id, condition }])));
const catalog = Object.fromEntries(Object.keys(slots).map(key => [key, { rules, render }]));
const context = { buildId: 'answers', briefs, catalog, slots };

it('keeps the same wind on retry and alternates the two actual layouts on new flights', () => {
  const session = begin(briefs, slots, context.buildId, 'e2e', 2);
  const pair = session.pairs[0];
  const games = { [pair.entries.a]: { rules: flight } };
  const wind = [];
  for (const restart of ['new', 'retry', 'new', 'new']) {
    expect(accept(session, { type: 'play', move: 'up', revision: session.revision }, games)).toBe(true);
    expect(accept(session, { type: restart, revision: session.revision }, games)).toBe(true);
    wind.push(flight.start(pair.runs.a.seed).vy);
  }
  expect(wind).toEqual([1, 1, -1, 1]);
});

it('separates the reflected course from later seeds that cycle back to the fixed opening', () => {
  const result = compareOpenings(flight, lesson, [2, 3, 7, 8], measure);
  expect(result.repeatsOpening).toEqual([2, 8]);
  expect(result.newLayouts.map(board => board.seeds)).toEqual([[3, 7]]);
  expect(result.variants.basicToLocal.paired).toBe(4);
  expect(result.variants.localToPlan.changes.map(r => r.seed)).toEqual([2, 3, 7, 8]);
  expect(result.opening.plan.runs[0].seed).toBe(0);
});

function complete() {
  const session = begin(briefs, slots, context.buildId, 'local-play', 2);
  const send = (type, params = {}) => expect(accept(session, { type, revision: session.revision, ...params }, catalog)).toBe(true);
  const action = move => send('play', { move });
  for (const [i, pair] of session.pairs.entries()) {
    action('grow-3');
    send('retry');
    let state = rules.start(0);
    while (!rules.end(state)) {
      const move = rules.moves(state).find(m => m !== 'grow-3') ?? rules.moves(state)[0];
      action(move);
      state = rules.apply(state, move);
    }
    send('side', { side: 'b' });
    action('grow-3');
    send('new');
    action(rules.moves(rules.start(pair.runs.b.seed))[0]);
    send('vote', { vote: i === 4 ? 'tie' : pair.kit });
    expect(session.index).toBe(i);
    expect(accept(session, { type: 'reveal', revision: session.revision }, catalog)).toBe(false);
    send('return', { choice: ['neither', 'unsure', 'both', pair.kit, pair.kit === 'a' ? 'b' : 'a'][i], reason: '<forest>' });
  }
  const saved = JSON.parse(JSON.stringify(session));
  expect(present(saved, catalog, briefs).results[0]).toEqual(expect.objectContaining({ reason: '<forest>', returnChoice: 'neither' }));
  expect(accept(saved, { type: 'reveal', revision: saved.revision }, catalog)).toBe(true);
  return saved;
}

it('keeps a final unreset ending and separates retries, changed seeds and conditional replay from votes', () => {
  const result = analyzeAnswer(complete(), context);
  expect(result.preference).toEqual({ kit: 4, direct: 0, tie: 1 });
  expect(result.reachedTarget).toBe(true);
  expect(result.willingness).toEqual({ kit: { yes: 2, no: 2, unsure: 1 }, direct: { yes: 2, no: 2, unsure: 1 } });
  for (const row of result.pairs) {
    const [a, b] = row.kit.side === 'a' ? [row.kit, row.direct] : [row.direct, row.kit];
    expect(a).toMatchObject({ completed: 1, retry: 1, abandoned: 1, unfinished: 0 });
    expect(a.attempts[1]).toMatchObject({ firstChanged: 1, end: { won: expect.any(Boolean) } });
    expect(b).toMatchObject({ completed: 0, new: 1, abandoned: 1, unfinished: 1 });
    expect(b.attempts[1].firstChanged).toBeNull();
  }
});

it('compares retry progress only within one layout and keeps the independent runs uncovered', () => {
  const session = complete();
  const lessons = Object.fromEntries(Object.keys(slots).filter(key => slots[key].condition === 'kit').map(key => [key, {
    metric: '已采珠分', progress: s => s.score, impossible: () => null,
  }]));
  const result = analyzeAnswer(session, { ...context, learning: { describeAttempt, lessons } });
  for (const { kit, direct } of result.pairs) {
    expect(direct.attempts.map(a => a.coverage)).toEqual(['uncovered', 'uncovered']);
    const [first, next] = kit.attempts;
    expect(first).toMatchObject({ finalProgress: 0, retryProgressDelta: null, repeatsOpening: true });
    if (kit.side === 'a') {
      expect(next.retryProgressDelta).toBe(next.end.score);
      expect(next.retryProgressDelta).toBeGreaterThan(0);
    } else expect(next).toMatchObject({ start: 'new', retryProgressDelta: null });
  }
});

it('excludes QA, old builds, missing answers, swapped identities and inconsistent replays', () => {
  const saved = complete();
  for (const change of [{ source: 'e2e' }, { build: 'earlier' }, { revealed: false }, { pairs: [] }]) {
    expect(analyzeAnswer({ ...saved, ...change }, context).excluded).toBeTruthy();
  }
  for (const change of [p => delete p.returnChoice, p => p.kit = p.kit === 'a' ? 'b' : 'a',
    p => p.runs.a.inputs.push('grow-3'), p => p.runs.a.end = null, p => p.runs.b.history[0].restart = 'retry']) {
    const copy = structuredClone(saved);
    change(copy.pairs[0]);
    expect(analyzeAnswer(copy, context).excluded).toBeTruthy();
  }
});
