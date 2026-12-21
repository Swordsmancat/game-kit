import { expect, it } from 'vitest';
import { adapt } from '../experiments/playoffs/adapter';
import { measureExperience } from '../experiments/playoffs/experience';
import { finish, limit, rules } from '../experiments/playoffs/entries/988536fa8c/src/core/game';
import { analysis, family } from '../experiments/playoffs/entries/988536fa8c/src/core/analysis';

const brief = { id: 'snow', name: '雪怪下山', prompt: '越过山口' };
const examples = new Map([['route', 'upper']]);
const snow = adapt(brief, rules, { analysis, family }, examples);
const trial = { seeds: [0], maxStepsPerRun: limit, policies: ['random', 'humanized', 'heuristic'] };

// In the opening, upper misses the gap. Lower crosses it, but another lower hits the gate and resets the slope.
it.each([
  { cross: 1, from: 2, to: limit },
  { cross: limit, from: 1, to: limit - 1 },
  { cross: null, from: 1, to: limit },
])('counts both ends of a dry spell with the sole crossing on $cross', ({ cross, from, to }) => {
  const route = adapt(brief, rules, { family, analysis: { ...analysis,
    strategy: s => s.cleared || s.steps + 1 === cross ? 'lower' : 'upper',
  } }, examples);
  const { heuristic } = measureExperience(route, trial).policies;
  const first = { covered: 1, byStep: cross === null ? {} : { [cross]: 1 }, never: cross === null ? 1 : 0,
    neverSeeds: cross === null ? [0] : [] };
  expect(heuristic.firstOutput).toMatchObject(first);
  expect(heuristic.firstSynergy).toMatchObject(first);
  const length = to - from + 1;
  expect(heuristic.longestDrought).toMatchObject({ byLength: { [length]: 1 }, worst: { seed: 0, from, to, length } });
  const replay = heuristic.longestDrought!.worst!.decisions.reduce(rules.apply, rules.start(0));
  expect(replay.steps).toBe(limit);
  expect(replay.cleared).toBe(cross === limit ? 1 : 0);
});

it('measures positive output on every crossing even when the latest output shrinks', () => {
  const { heuristic } = measureExperience(snow, trial).policies;
  expect(heuristic.longestDrought).toEqual({ byLength: { 0: 1 }, worst: null });
  expect(heuristic.actions).toEqual({ total: finish, choiceSteps: finish, families: { route: finish },
    availableSteps: { route: finish }, distinctSequences: 1 });
});

it('keeps a missing output separate from a measured absence of synergy and from the progress metric', () => {
  const { heuristic } = measureExperience({ ...snow,
    extractPacing: (_state, step) => ({ pressure: 0, output: step === 1 ? null : 1, synergyTriggered: false }),
  }, trial).policies;
  expect(heuristic.firstOutput).toMatchObject({ covered: 0, never: null, uncoveredSeeds: [0] });
  expect(heuristic.longestDrought).toBeNull();
  expect(heuristic.firstSynergy).toMatchObject({ covered: 1, never: 1, neverSeeds: [0] });
});

it('excludes a truncated run from both timing and same-seed win gaps', () => {
  const { policies, pairs } = measureExperience(snow, { ...trial, maxStepsPerRun: 1 });
  expect(policies.heuristic).toMatchObject({ completed: 0, winRate: null, firstOutput: { covered: 0, never: null },
    excluded: [{ seed: 0, outcome: 'timed_out', steps: 1 }] });
  expect(pairs).toMatchObject({ pairedRuns: 0, excludedSeeds: [0], skillGap: { winRateGap: null },
    mistakeSensitivity: { winRateGap: null } });
});

it('pairs each policy on the same boards and preserves reversals when the intended move loses', () => {
  // Leave one decision on the clock. Each final fork admits exactly one winning input.
  const finalFork = { ...rules, start(seed: number) {
    let state = rules.start(seed);
    const miss = rules.moves(state).find(move => rules.apply(state, move).cleared === 0)!;
    for (let i = 0; i < limit - finish; i++) state = rules.apply(state, miss);
    for (let i = 0; i < finish - 1; i++) state = rules.apply(state, analysis.strategy(state)!);
    return state;
  } };
  const seeds = Array.from({ length: 24 }, (_, i) => i + 1);
  const options = { ...trial, seeds, maxStepsPerRun: 1 };
  const good = measureExperience(adapt(brief, finalFork, { analysis, family }, examples), options);
  const bad = measureExperience(adapt(brief, finalFork, { family, analysis: { ...analysis,
    strategy: s => analysis.strategy(s) === 'upper' ? 'lower' : 'upper',
  } }, examples), options);
  expect(good.pairs.pairedRuns).toBe(seeds.length);
  expect(good.policies.heuristic.wins).toBe(seeds.length);
  expect(bad.policies.heuristic.wins).toBe(0);
  expect(bad.pairs.skillGap.otherOnly).toEqual(good.pairs.skillGap.bothWon);
  for (const metric of ['skillGap', 'mistakeSensitivity'] as const) {
    const { heuristicOnly, winRateGap } = good.pairs[metric];
    expect(heuristicOnly.length).toBeGreaterThan(0);
    expect(winRateGap).toBe(heuristicOnly.length / seeds.length);
    expect(bad.pairs[metric].winRateGap).toBeLessThan(0);
  }
});
