import { expect, it } from 'vitest';
import { aim, aligned, dispatch } from '../experiments/playoffs/entries/277519fa3e/src/core/orbit';
import { finish, limit, rules as snow } from '../experiments/playoffs/entries/988536fa8c/src/core/game';
import { analysis as route } from '../experiments/playoffs/entries/988536fa8c/src/core/analysis';
import { rules as pearl } from '../experiments/playoffs/entries/334d838d41/src/core/game';
import { analysis as harvest } from '../experiments/playoffs/entries/334d838d41/src/core/analysis';

it('can deliver both parcels without striking a star on every generated address pair', () => {
  // The generator repeats with the low eight bits and the three-way variation.
  const tried = new Set<string>();
  for (let stage = 0; stage < 3; stage++) {
    for (let roll = 0; roll < 3 * 256; roll++) {
      const { chart } = dispatch(stage, roll);
      const key = JSON.stringify([chart.stage, chart.launch, chart.ports]);
      if (tried.has(key)) continue;
      tried.add(key);
      const [a, b] = chart.rails;
      const reachable = a!.slots.some(y => b
        ? b.slots.some(z => aligned(aim(chart, [y, z])))
        : aligned(aim(chart, [y])));
      expect(reachable, key).toBe(true);
    }
  }
});

it('counts clearing the last crossing with the final move as a win', () => {
  const start = snow.start(0);
  const wrong = snow.moves(start).find(move => snow.apply(start, move).cleared === 0)!;
  let state = start;
  for (let i = 0; i < limit - finish; i++) state = snow.apply(state, wrong);
  for (let i = 0; i < finish; i++) state = snow.apply(state, route.strategy(state)!);
  expect(state.steps).toBe(limit);
  expect(snow.end(state)?.won).toBe(true);
  expect(snow.moves(state)).toEqual([]);
});

it('allows a winning route from every arrangement of three ripe shells in either direction', () => {
  const opening = pearl.start(0);
  for (let startPhase = 0; startPhase < 8; startPhase++) {
    for (let key = 0; key < 3 ** 5; key++) {
      const shells = Array.from({ length: 5 }, (_, i) => 1 + Math.floor(key / 3 ** i) % 3);
      if (shells.filter(n => n === 3).length !== 3) continue;
      let state: typeof opening = { ...opening, shells, startPhase, phase: startPhase };
      for (let i = 0; i < opening.left; i++) state = pearl.apply(state, harvest.strategy(state)!);
      expect(harvest.anomaly(state)).toBeNull();
      expect(pearl.end(state)?.won, `${startPhase}/${shells}`).toBe(true);
    }
  }
});
