import { describe, expect, it } from 'vitest';
import { analyzeDuel, sampleDuel, type DuelBranch, type DuelWindow } from '@game-kit/sim-tools/pure';
import { createExercise, opening } from '../scripts/balance-duel/exercise';

const window: DuelWindow = { hp: 20, hitTicks: [2, 6, 10], counterTick: 6, sameTick: 'attack-first' };
const fair = [{ damage: 5, probability: 0.5 }, { damage: 15, probability: 0.5 }];

describe('Duel odds at a single counter deadline', () => {
  it('flips the choice at equal mean and keeps unfinished paths out of conditional kill time', () => {
    const low = createExercise(opening);
    const high = createExercise({ ...opening, hp: 15 });
    expect([low.mean, low.fixed.kill, low.variable.kill]).toEqual([10, 1, 0.5]);
    expect([high.mean, high.fixed.kill, high.variable.kill]).toEqual([10, 0, 0.5]);
    expect(high.fixed.meanKillTick).toBeNull();
    expect(high.variable.meanKillTick).toBe(2);
    expect(high.variable.alive).toBe(0.5);
  });

  it('resolves simultaneous hits in order, stopping after death even within a tick', () => {
    const plan = { ...window, hp: 15, hitTicks: [2, 6, 6, 7] };
    expect(analyzeDuel(plan, fair)).toMatchObject({
      hits: [{ tick: 2, firstKill: 0.5, alive: 0.5 }, { tick: 6, firstKill: 0.25, alive: 0.25 },
        { tick: 6, firstKill: 0.25, alive: 0 }],
      damage: [{ damage: 15, probability: 0.625 }, { damage: 20, probability: 0.25 }, { damage: 25, probability: 0.125 }],
      meanKillTick: 4, kill: 1, counter: 0,
    });
    expect(analyzeDuel({ ...plan, sameTick: 'counter-first' }, fair)).toMatchObject({ kill: 0.5, counter: 0.5 });
    expect(analyzeDuel({ ...plan, counterTick: 1 }, fair)).toMatchObject({ hits: [], damage: [{ damage: 0, probability: 1 }], counter: 1 });
  });

  it('keeps both memory and interruption with equal HP, respects explicit reset and never double counts cancellation', () => {
    const result = analyzeDuel(window, (state, index) => index === 0 ? [
      { damage: 5, probability: 0.3, memory: '0' }, { damage: 5, probability: 0.2, memory: 0, interrupt: true },
      { damage: 5, probability: 0.5, memory: 0 },
    ] : [{ probability: 1, damage: state.memory === '0' ? 15 : 1 }]);
    expect(result).toMatchObject({ kill: 0.3, interruptedAlive: 0.2, counter: 0.5, alive: 0.7 });
  });

  it('supports project critical and combo order, rounding before adding the next strike', () => {
    const crit = (i: number) => Math.floor(5 * 1.5 * (i === 0 ? 1 : 1.8));
    expect(analyzeDuel({ ...window, hp: 21 }, (_, i) => [{ damage: crit(i), probability: 1 }]))
      .toMatchObject({ kill: 0, damage: [{ damage: 20, probability: 1 }] });
    const rounded = createExercise({ ...opening, hp: 23, counterTick: 7, mode: 'bag', bag: 'high', comboPercent: 150 });
    expect(rounded.variable.damage).toEqual([{ damage: 22, probability: 0.5 }, { damage: 37, probability: 0.5 }]);
  });

  it('carries pity to its guarantee and resets on success before the next hit', () => {
    const before = createExercise({ ...opening, mode: 'pity', misses: 2, hp: 30, counterTick: 7 });
    expect(before.chance).toBe(0.75);
    expect(before.longRun).toBeCloseTo(1 / (1 + 0.5 + 0.25 + 0.0625));
    expect(before.variable.damage).toEqual([{ damage: 20, probability: 0.625 }, { damage: 30, probability: 0.375 }]);
    const guaranteed = createExercise({ ...opening, mode: 'pity', misses: 3, hp: 30, counterTick: 7 });
    expect(guaranteed.chance).toBe(1);
    expect(guaranteed.variable.kill).toBe(0.5);
    expect(() => createExercise({ ...opening, mode: 'pity', misses: 4 })).toThrow(/保证抽/);
  });

  it('distinguishes PRD nominal chance, the current roll and the reset after a proc', () => {
    const fresh = createExercise({ ...opening, mode: 'prd', hp: 15 });
    const loaded = createExercise({ ...opening, mode: 'prd', misses: 1, hp: 30, counterTick: 7 });
    expect(fresh.chance).toBeLessThan(fresh.longRun);
    expect(loaded.chance).toBeGreaterThan(loaded.longRun);
    expect(loaded.variable.kill).toBeCloseTo(loaded.chance * fresh.chance, 12);
  });

  it('refills the bag only after exhaustion and preserves the last remaining item', () => {
    const c = { ...opening, mode: 'bag' as const, hp: 40, counterTick: 11 };
    expect(createExercise(c).variable.damage).toEqual([{ damage: 25, probability: 0.5 }, { damage: 35, probability: 0.5 }]);
    expect(createExercise({ ...c, bag: 'low' }).variable.damage).toEqual([{ damage: 25, probability: 1 }]);
  });

  it.each(['independent', 'pity', 'bag', 'prd'] as const)('cross-checks %s against seeded game draws', mode => {
    const { plan, draw, variable } = createExercise({ ...opening, mode, hp: 36, counterTick: 11, interrupt: true });
    const report = sampleDuel(plan, Array.from({ length: 4096 }, (_, i) => i), 2000, draw);
    expect(report.kind).toBe('sample');
    expect(variable.kill + variable.alive).toBeCloseTo(1, 12);
    expect(variable.damage.reduce((s, d) => s + d.probability, 0)).toBeCloseTo(1, 12);
    for (const key of ['kill', 'counter'] as const) {
      expect(report[key].lower).toBeLessThanOrEqual(variable[key]);
      expect(report[key].upper).toBeGreaterThanOrEqual(variable[key]);
    }
  });

  it('reports budget limits and rejects malformed probabilities instead of renormalizing', () => {
    expect(analyzeDuel(window, fair, 2)).toEqual({ kind: 'limit', hitIndex: 1, maxTransitions: 2 });
    for (const probabilities of [[], [0.6], [0.8, 0.3], [-0.1, 1.1], [NaN]]) {
      const bad: DuelBranch[] = probabilities.map(probability => ({ probability, damage: 1 }));
      expect(() => analyzeDuel(window, bad)).toThrow(RangeError);
    }
    expect(() => analyzeDuel({ ...window, hitTicks: [4, 3] }, fair)).toThrow(RangeError);
    expect(() => analyzeDuel(window, [{ probability: 1, damage: 1.5 }])).toThrow(RangeError);
    expect(() => sampleDuel(window, [1, 1], 1, () => null)).toThrow(/distinct/);
  });

  it('merges a broad uniform table without mistaking accumulated rounding error for missing branches', () => {
    const law = Array<DuelBranch>(100_000).fill({ probability: 1 / 100_000, damage: 15 });
    const result = analyzeDuel({ ...window, sameTick: 'counter-first' }, law, law.length);
    if (result.kind !== 'exact') throw new Error('Uniform table fits the transition budget');
    expect(result.counter).toBeCloseTo(1, 10);
    expect(result.damage).toEqual([{ damage: 15, probability: result.counter }]);
  });

  it('keeps truncated, insufficient and zero-sample results separate from observed failures', () => {
    const none = sampleDuel(window, [], 10, () => null);
    expect(none).toMatchObject({ kind: 'insufficient', kill: { estimate: null, lower: 0, upper: 1 } });
    const interrupted = sampleDuel(window, [1, 2], 1, (_, i) => i === 0 ? { damage: 0, interrupt: true } : null);
    expect(interrupted).toMatchObject({ kind: 'insufficient', interruptedAlive: 0, truncated: 2, counter: { observed: 0, estimate: null } });
    const few = sampleDuel(window, [1, 2], 10, () => ({ damage: 0 }));
    expect(few).toMatchObject({ kind: 'insufficient', counter: { observed: 2, estimate: null }, killTicks: { count: 0, mean: null } });
    expect(few.kill.upper).toBeGreaterThan(0);
  });
});
