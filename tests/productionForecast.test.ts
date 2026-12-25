import { describe, expect, it } from 'vitest';
import { forecastProduction, type ProductionForecast, type ProductionPlan } from '@game-kit/sim-tools';

const base: ProductionPlan = {
  horizonSec: 5, startingCash: 5, supplyPerSec: 5, haulPerSec: 2, processPerSec: 2, price: 2,
};

function tier(level: number, cost: number, haulPerSec: number, processPerSec: number) {
  return { level, values: { cost, haulPerSec, processPerSec } };
}

describe('production forecasts', () => {
  it('chains purchases immediately and separates lasting bottlenecks from bursts clearing inventory', () => {
    const result = forecastProduction([
      tier(1, 2, 4, 2), tier(2, 3, 4, 4), tier(3, 16, 7, 4), tier(4, 8, 7, 7),
    ], base);
    expect(result.events.map(e => [e.timeSec, e.waitSec, e.after.cash])).toEqual([
      [0, 0, 3], [0, 0, 0], [2, 2, 0], [3, 1, 0],
    ]);
    expect(result.events[0]).toMatchObject({
      before: { limitingStages: ['haul', 'process'], throughputPerSec: 2 },
      after: { limitingStages: ['process'], throughputPerSec: 2 },
    });
    expect(result.events[2]).toMatchObject({
      before: { output: 8, upstreamQueue: 2, processQueue: 0, limitingStages: ['haul', 'process'] },
      after: { limitingStages: ['process'], throughputPerSec: 4 },
    });
    expect(result.events[3]?.after).toMatchObject({
      output: 12, upstreamQueue: 0, processQueue: 3, limitingStages: ['supply'], throughputPerSec: 5,
      nextOutput: 7, nextLimitingStages: ['process'],
    });
    expect(result).toMatchObject({
      longestWaitSec: 2, firstThroughputChangeSec: 0, firstClearSec: 3, clearCount: 1,
      remainingLevels: 0, pending: null,
      ledger: { supplied: 25, hauled: 25, income: 50, spent: 29 },
      terminal: { timeSec: 5, cash: 26, output: 25, upstreamQueue: 0, processQueue: 0, nextOutput: 5 },
    });
  });

  it('floors the price per unit after each additive bonus and reconciles inventory and cash at prestige', () => {
    const result: ProductionForecast = forecastProduction([tier(1, 9, 5, 4)], {
      ...base, horizonSec: 4, startingCash: 4, supplyPerSec: 4, haulPerSec: 3, price: 3,
      prestige: { atLevel: 1, maxResets: 2, bonusPercent: 50 },
    });
    expect(result.events.map(e => [e.kind, e.timeSec, e.waitSec, e.after.unitPrice])).toEqual([
      ['purchase', 1, 1, 3], ['reset', 1, 0, 4], ['purchase', 2, 1, 4],
      ['reset', 2, 0, 6], ['purchase', 3, 1, 6],
    ]);
    expect(result.events[1]).toMatchObject({
      before: { level: 1, cash: 1, upstreamQueue: 1, processQueue: 1 },
      after: { level: 0, cash: 4, upstreamQueue: 0, processQueue: 0, haulPerSec: 3, processPerSec: 2 },
    });
    expect(result).toMatchObject({
      firstClearSec: 1, clearCount: 3, longestWaitSec: 1, firstThroughputChangeSec: 1,
      ledger: {
        supplied: 16, hauled: 14, income: 50, spent: 27, resetCashGranted: 8, resetCashRemoved: 4,
        upstreamDiscarded: 2, processDiscarded: 2,
      },
      terminal: { timeSec: 4, resets: 2, cash: 31, output: 10, upstreamQueue: 0, processQueue: 2 },
    });
  });

  it('distinguishes a completed ladder from its incomplete replay and includes horizon actions', () => {
    const rows = [tier(1, 13, 3, 3)];
    const prestige = { atLevel: 1, maxResets: 1, bonusPercent: 0 };
    expect(forecastProduction(rows, { ...base, prestige, horizonSec: 2 })).toMatchObject({
      firstClearSec: 2, clearCount: 1, remainingLevels: 0, terminal: { timeSec: 2, level: 0, resets: 1 },
      pending: { level: 1, cost: 13, waitSec: 0, reason: 'horizon' },
    });
    expect(forecastProduction([...rows, tier(2, 100, 4, 4)], { ...base, prestige, horizonSec: 10 }))
      .toMatchObject({
        firstClearSec: null, clearCount: 0, remainingLevels: 1, longestWaitSec: 6,
        pending: { level: 2, cost: 100, waitSec: 6, reason: 'horizon' },
      });
  });

  it('finishes all instant resets at time zero without inventing sold units or an idle wait', () => {
    const result = forecastProduction([tier(1, 5, 2, 2), tier(2, 1, 4, 4)], {
      ...base, horizonSec: 0, prestige: { atLevel: 1, maxResets: 3, bonusPercent: 10 },
    });
    expect(result).toMatchObject({
      terminal: { timeSec: 0, resets: 3, level: 1, output: 0, cash: 0 },
      ledger: { spent: 20, income: 0, resetCashGranted: 15 },
      firstThroughputChangeSec: null, remainingLevels: 1, longestWaitSec: 0,
      pending: { level: 2, reason: 'horizon', waitSec: 0 },
    });
  });

  it('uses a finite stock to buy through zero haul and identifies when the same stock falls short', () => {
    const plan = { ...base, startingCash: 0, supplyPerSec: 4, haulPerSec: 4, processPerSec: 1, price: 1 };
    const first = tier(1, 2, 0, 3);
    expect(forecastProduction([first, tier(2, 6, 8, 8)], plan)).toMatchObject({
      firstClearSec: 4, pending: null, terminal: { output: 16, cash: 8, upstreamQueue: 4 },
    });
    expect(forecastProduction([first, tier(2, 7, 8, 8)], plan)).toMatchObject({
      firstClearSec: null, longestWaitSec: 3, terminal: { cash: 6, upstreamQueue: 12, processQueue: 0 },
      pending: { level: 2, waitSec: 3, reason: 'unreachable' },
    });
  });

  it('projects long stalls and post-clear production without iterating over seconds', () => {
    const horizonSec = 1_000_000_000_000;
    expect(forecastProduction([tier(1, 6, 4, 4)], { ...base, horizonSec, price: 0 })).toMatchObject({
      pending: { level: 1, reason: 'unreachable', waitSec: horizonSec }, longestWaitSec: horizonSec,
      terminal: { timeSec: horizonSec, upstreamQueue: horizonSec * 3, output: horizonSec * 2, cash: 5 },
    });
    const max = Number.MAX_SAFE_INTEGER;
    expect(forecastProduction([tier(1, 5, max, max)], { ...base, horizonSec })).toMatchObject({
      terminal: { timeSec: horizonSec, output: horizonSec * 5, cash: horizonSec * 10 },
      longestWaitSec: 0, firstClearSec: 0, pending: null,
    });
  });

  it('matches a second-by-second model through changing capacities and partial waits', () => {
    const rows = [tier(1, 12, 8, 3), tier(2, 18, 12, 7), tier(3, 28, 3, 12), tier(4, 50, 7, 8)];
    const plan = {
      ...base, supplyPerSec: 8, haulPerSec: 5, price: 3, startingCash: 0,
      prestige: { atLevel: 3, maxResets: 2, bonusPercent: 25 },
    };
    let cash = 0, output = 0, upstreamQueue = 0, processQueue = 0, level = 0, resets = 0;
    for (let timeSec = 1; timeSec <= 30; timeSec++) {
      const rates = rows[level - 1]?.values ?? plan;
      upstreamQueue += plan.supplyPerSec;
      const hauled = Math.min(rates.haulPerSec, upstreamQueue);
      upstreamQueue -= hauled;
      processQueue += hauled;
      const sold = Math.min(rates.processPerSec, processQueue);
      processQueue -= sold;
      output += sold;
      cash += sold * Math.floor(plan.price * (100 + resets * plan.prestige.bonusPercent) / 100);
      while (level < rows.length && cash >= rows[level]!.values.cost) {
        cash -= rows[level]!.values.cost;
        level++;
        if (level === plan.prestige.atLevel && resets < plan.prestige.maxResets) {
          resets++;
          cash = plan.startingCash;
          level = upstreamQueue = processQueue = 0;
        }
      }
      expect(forecastProduction(rows, { ...plan, horizonSec: timeSec }).terminal).toMatchObject({
        timeSec, cash, output, upstreamQueue, processQueue, level, resets,
      });
    }
  });

  it('rejects bad plan paths and explosive event counts before simulating', () => {
    const run = (overrides: object) => forecastProduction([tier(1, 1, 1, 1)], { ...base, ...overrides });
    const prestige = { atLevel: 1, maxResets: 2, bonusPercent: 20 };
    expect(() => run({ startingCas: 0 })).toThrow('plan.startingCas');
    expect(() => run({ horizonSec: 0.5 })).toThrow('plan.horizonSec');
    expect(() => run({ price: Infinity })).toThrow('plan.price');
    expect(() => run({ supplyPerSec: -1 })).toThrow('plan.supplyPerSec');
    expect(() => run({ prestige: { ...prestige, bonus: 1 } })).toThrow('plan.prestige.bonus');
    expect(() => run({ prestige: { ...prestige, atLevel: 2 } })).toThrow('plan.prestige.atLevel');
    expect(() => run({ prestige: { ...prestige, maxResets: 50_000 } })).toThrow('plan.prestige.maxResets');
    expect(() => run({ prestige: { ...prestige, bonusPercent: Number.MAX_SAFE_INTEGER }, price: 100 }))
      .toThrow('unitPrice');
    expect(() => run({ horizonSec: Number.MAX_SAFE_INTEGER })).toThrow('ledger.supplied');
    expect(() => run({ startingCash: Number.MAX_SAFE_INTEGER })).toThrow('cash');
    expect(() => run({ price: Number.MAX_SAFE_INTEGER })).toThrow('ledger.income');
  });

  it('checks all levels including unreachable rows while permitting unrelated numeric columns', () => {
    const row = tier(1, 999, 3, 2);
    expect(() => forecastProduction([], base)).toThrow('rows');
    expect(() => forecastProduction([row, tier(3, 1, 1, 1)], base)).toThrow('rows[1].level');
    expect(() => forecastProduction([row, tier(2, 0, 1, 1)], base)).toThrow('rows[1].values.cost');
    expect(() => forecastProduction([tier(1, 1, 2.5, 1)], base)).toThrow('rows[0].values.haulPerSec');
    expect(() => forecastProduction([{ ...row, values: { ...row.values, extra: NaN } }], base))
      .toThrow('rows[0].values.extra');
    expect(forecastProduction([{ ...row, values: { ...row.values, extra: 0.5 } }], base).pending)
      .toMatchObject({ level: 1, cost: 999, reason: 'horizon' });
  });
});
