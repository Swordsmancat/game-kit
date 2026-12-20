import { mixSeed, Rng } from '@game-kit/core';

export type Rain = readonly [left: number, right: number];
const leftFlood: Rain = [4, 0];
const rightFlood: Rain = [0, 3];
const both: Rain = [2, 2];
const leftShower: Rain = [1, 0];
const rightShower: Rain = [0, 1];

function shuffle(rng: Rng, rains: Rain[]): Rain[] {
  for (let i = rains.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [rains[i], rains[j]] = [rains[j]!, rains[i]!];
  }
  return rains;
}

// After borrowing the two outlets on beat one, separate banks can end round one at (3, 2).
// A second early left flood needs the outlets again and a lull between the other two peaks.
export function forecast(seed: number): readonly Rain[] {
  const rng = new Rng(mixSeed(seed, 1));
  const rightFirst = rng.chance(50);
  const first = [leftFlood, rightFirst ? rightFlood : both,
    ...shuffle(rng, [rightFirst ? both : rightFlood, leftShower, leftShower, rightShower])];
  if (rng.chance(50)) {
    return [...first, ...shuffle(rng, [rightFlood, both, leftShower, leftShower, rightShower]), leftFlood];
  }
  const earlyRight = rng.chance(50);
  return [...first, leftFlood, earlyRight ? rightFlood : both, leftShower,
    ...shuffle(rng, [earlyRight ? both : rightFlood, leftShower, rightShower])];
}
