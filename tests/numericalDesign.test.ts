import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters, type ExperimentSpec } from '@game-kit/game-cli';
import { runPairedComparison, type EconomyFlowReport, type PairedComparisonReport } from '@game-kit/sim-tools';
import { applyOutpostAction, canPurchaseOffer, createInitialOutpostState } from '../games/p1-2d-outpost/src/core/outpostState';

// Design exercise, not a simulation of a shipped game. The defender wins simultaneous hits.
interface Duel { hp: number; tick: number; hits: number; countered: boolean }

describe('Numerical design: actions, not sheet averages', () => {
  it('rejects an upgrade that saves a strike but is too late to prevent retaliation', () => {
    const report = runPairedComparison<Duel, 'strike'>({
      gameVersion: 'exercise', contentVersion: '1', seeds: [1], maxStepsPerRun: 4,
      policies: [{ id: 'attack', decideAction: () => 'strike' }],
      baseOverrides: { damage: 10, windup: 2, hp: 30 },
      candidates: [
        { id: 'below-breakpoint', overrides: { damage: 14 } },
        { id: 'heavy', overrides: { damage: 15, windup: 3 } },
        { id: 'same-tick', overrides: { damage: 15, windup: 4 } },
        { id: 'elite', overrides: { damage: 15, windup: 3, hp: 31 } },
      ],
      createInitialState: (_, p) => ({ hp: Number(p.hp), tick: 0, hits: 0, countered: false }),
      applyAction: (state, _, p) => {
        const tick = state.hits ? state.tick + 4 : Number(p.windup);
        return { tick, hits: state.hits + 1, hp: state.hp - Number(p.damage), countered: tick >= 8 };
      },
      isTerminal: state => state.hp <= 0,
      metrics: [
        { id: 'hits', requireCompleted: true, extract: state => state.hits },
        { id: 'countered', requireCompleted: true, extract: state => Number(state.countered) },
      ],
      constraints: [
        { metric: 'invalidStateCount', op: 'equals', value: 0 },
        { metric: 'hits', op: 'equals', value: 2 },
        { metric: 'countered', op: 'equals', value: 0 },
      ],
    });
    expect([report.base, ...report.candidates].map(c => [c.id, c.overallMetrics.hits!.stats.mean,
      c.overallMetrics.countered!.stats.mean, c.constraintsPassed])).toEqual([
      ['base', 3, 1, false], ['below-breakpoint', 3, 1, false], ['heavy', 2, 0, true],
      ['same-tick', 2, 1, false], ['elite', 3, 1, false],
    ]);
  });

  const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
  const plan: ExperimentSpec = JSON.parse(readFileSync('games/p1-2d-outpost/balance/first-purchase.json', 'utf8'));

  it('distinguishes having the sticker price from meeting the prerequisite and buying on schedule', () => {
    const start = createInitialOutpostState();
    const engineer = applyOutpostAction(start, { kind: 'choose_opening', doctrine: 'engineer' }).state;
    const flask = engineer.shop.find(item => item.id === 'ember-flask')!;
    expect(engineer.gold).toBeGreaterThanOrEqual(flask.cost);
    expect(canPurchaseOffer(engineer, flask)).toBe(false);
    const response = cli.dispatch({ command: 'sim.compare', experiment: plan, split: 'tuning' });
    expect(response.ok).toBe(true);
    const report = response.data as PairedComparisonReport<unknown>;
    for (const candidate of report.candidates) {
      expect(candidate.constraintsPassed, candidate.id).toBe(true);
      expect(candidate.byPolicy['merchant-first']!.metrics.firstFlaskTurn!.stats.max).toBe(1);
      expect(candidate.byPolicy['engineer-first']!.metrics.firstFlaskTurn!.stats).toMatchObject({ min: 2, max: 2 });
    }
  });

  it('finds a progression regression hidden by identical first-purchase timing', () => {
    // Same merchant, same seed, same total discount. Only the second run unlocks the astrolabe.
    const offers = (scenario: string, base: ExperimentSpec['base']) => {
      const response = cli.dispatch({ command: 'analyze', analyzer: 'economy-flow', field: 'gold',
        experiment: { ...plan, scenario, base, candidates: [] } });
      expect(response.ok).toBe(true);
      return (response.data as EconomyFlowReport).byPolicy['merchant-first']!.decisions!;
    };
    if (!plan.base || plan.base === 'default') throw new Error('This exercise needs fixed starting funds and prices');
    const compass = plan.candidates!.find(c => c.id === 'discount-compass')!;
    const flask = plan.candidates!.find(c => c.id === 'discount-flask')!;
    const earlyUnlock = { ...plan.base, ...compass.overrides };
    const protectedUnlock = { ...plan.base, ...flask.overrides };
    const item = 'solar-astrolabe';
    expect(offers('outpost-opening', earlyUnlock).firstAffordableTurnByItem[item]).toBeUndefined();
    const early = offers('outpost-meta1', earlyUnlock);
    expect(early.firstAffordableTurnByItem[item]).toMatchObject({ count: 5, max: 1 });
    expect(early.firstPurchaseTurnByItem[item]).toBeUndefined();
    const later = offers('outpost-meta1', protectedUnlock);
    expect(later.firstAffordableTurnByItem[item]!.min).toBeGreaterThan(1);

    const holdout = cli.dispatch({ command: 'sim.compare', split: 'holdout', experiment: { ...plan, candidates: [flask] } });
    expect(holdout.data).toMatchObject({ candidates: [{ id: 'discount-flask', constraintsPassed: true }] });
  });
});
