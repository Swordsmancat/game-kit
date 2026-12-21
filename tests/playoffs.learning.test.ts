import { expect, it } from 'vitest';
import { count, rules, type State } from '../experiments/playoffs/entries/6cf47d8291/src/core/game';
import { describeAttempt } from '../experiments/playoffs/v32/core/learning';
import { rules as sled } from '../experiments/playoffs/entries/fb19c64bf2/src/core/game';
import { lesson as rescue } from '../experiments/playoffs/entries/fb19c64bf2/src/core/lesson';

it('slides through the old boarding point and counts passengers returned on the last move', () => {
  const inputs = ['right','right','up','down','left','up','left','down','up','down','up','right','right','left'];
  const trace = [sled.start(0)];
  for (const move of inputs) {
    const state = trace.at(-1)!;
    expect(sled.moves(state)).toContain(move);
    trace.push(sled.apply(state, move));
  }
  expect(trace[5]).toMatchObject({ aboard: 4, home: 0 });
  expect(trace[6]).toMatchObject({ aboard: 0, home: 4 });
  const last = trace.at(-1)!;
  expect(last.left).toBe(0);
  expect(sled.end(last)?.won).toBe(true);
  expect(describeAttempt(trace, inputs, sled.end(last), rescue).loss).toBeNull();
  const detour = [...trace.slice(0, -1), sled.apply(trace.at(-2)!, 'down')];
  expect(detour.at(-1)).toMatchObject({ aboard: 1, home: 5 });
  expect(sled.end(detour.at(-1)!)?.won).toBe(false);
});

// Six boats each have one five-strike window. Missing two boats rules out a five-lamp win.
const lamps = {
  metric: '亮船数',
  progress: (s: State) => count(s.lights),
  impossible(s: State) {
    const departed = Math.floor(s.step / 5);
    const lit = count(s.lights & ((1 << departed) - 1));
    return lit + 6 - departed < 5 ? '已错过两艘船' : null;
  },
};

function replay(posts: number[]) {
  const trace = [rules.start(0)];
  const inputs = posts.map(post => {
    const state = trace.at(-1)!;
    const move = rules.moves(state)[post - 1]!;
    trace.push(rules.apply(state, move));
    return move;
  });
  return { trace, inputs, end: rules.end(trace.at(-1)!) };
}

it('locates the second missed departure even when a later boat still lights', () => {
  const { trace, inputs, end } = replay([2,6,3,4,3, 3,4,5,6,7, 2,1,3,3,4, 4,3,5,4,6, 7,1,2,2,2, 1,1,3,2,1]);
  expect(end?.score).toBe(3);
  expect(describeAttempt(trace, inputs, end, lamps)).toMatchObject({
    unknownPrefixes: 20, loss: { step: 20, after: 10, reason: '已错过两艘船' },
  });
  expect(describeAttempt(trace.slice(0, 20), inputs.slice(0, 19), null, lamps)).toMatchObject({ coverage: 'unknown', loss: null });
  expect(describeAttempt(trace.slice(0, 21), inputs.slice(0, 20), null, lamps).loss).toMatchObject({ step: 20, after: 0 });
  expect(describeAttempt(trace, inputs, end)).toMatchObject({ coverage: 'uncovered', loss: null });
  expect(describeAttempt(trace, inputs, end, { ...lamps, impossible: () => null }).loss)
    .toMatchObject({ step: 30, after: 0, proof: 'terminal' });
});
