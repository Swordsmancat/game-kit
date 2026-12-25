import { describe, expect, it } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters } from '@game-kit/game-cli';
import { analyzeEconomyFlow, type EconomyFlowReport, type EconomyMovement } from '@game-kit/sim-tools';

interface Wallet { turn: number; gold: number }
const wallet = {
  resource: 'gold', seeds: [17], maxStepsPerRun: 2,
  policies: [{ id: 'trade', decideAction: () => 'trade' }],
  createInitialState: () => ({ turn: 1, gold: 8 }),
  extractResource: (s: Wallet) => s.gold,
  isTerminal: (s: Wallet) => s.turn === 3,
};
const pay: EconomyMovement = { kind: 'source', turn: 1, channel: 'wage', amount: 6 };
const rent: EconomyMovement = { kind: 'sink', turn: 1, channel: 'rent', amount: -6 };

describe('Resource flows at an account boundary', () => {
  it('keeps gross receipts, outgoing legs and purchase timing even when a step nets to zero', () => {
    const report = analyzeEconomyFlow({ ...wallet, seeds: [17, 18], episodeCache: new Map(),
      applyActionWithEconomy: state => state.turn === 1
        ? { state: { turn: 2, gold: state.gold }, movements: [pay, rent] }
        : { state: { turn: 3, gold: 10 }, movements: [
          { kind: 'transfer', turn: 2, channel: 'player', amount: 7 },
          { kind: 'conversion', turn: 2, channel: 'ore', amount: -3 },
          { kind: 'reset', turn: 2, channel: 'expiry', amount: -2 },
        ] },
      observe: (_, state) => ({ turn: state.turn, channel: 'ore', affordable: ['ore', 'wood'],
        purchased: state.turn === 2 ? 'ore' : undefined, insufficientFunds: false }),
    });
    expect(report).toMatchObject({
      mode: 'events', movementIssues: [], income: 4, spend: 0, net: 4,
      gross: { opening: 16, closing: 20, inflow: 26, outflow: 22, net: 4,
        byStep: { 1: { inflow: 12, outflow: 12, net: 0 } }, byTurn: { 2: { inflow: 14, outflow: 10 } },
        byChannel: { rent: { outflow: 12 } }, byKind: { transfer: { net: 14 }, conversion: { net: -6 }, reset: { net: -4 } } },
      decisions: { firstAffordableTurnByItem: { ore: { count: 2, min: 1, max: 1 } },
        firstPurchaseTurnByItem: { ore: { count: 2, min: 2, max: 2 } } },
    });
    expect(report.decisions!.firstPurchaseTurnByItem.wood).toBeUndefined();
  });

  it.each([
    { reason: 'missing-movements', movements: null },
    { reason: 'invalid-movement', movements: [{ ...pay, amount: -6 }] },
    { reason: 'invalid-movement', movements: [{ ...pay, amount: NaN }] },
    { reason: 'balance-mismatch', movements: [pay] },
  ])('withholds bad totals without hiding a healthy policy: $reason', ({ reason, movements }) => {
    const report = analyzeEconomyFlow({ ...wallet, policies: [...wallet.policies, { id: 'other', decideAction: () => 'other' }],
      applyActionWithEconomy: (state, action) => ({ state: { ...state, turn: state.turn + 1 },
        movements: action === 'other' ? [] : state.turn === 1 ? movements : [rent] }),
    });
    expect(report).toMatchObject({
      mode: 'events', status: 'warn', gross: null, net: 0,
      movementIssues: [{ reason, policyId: 'trade', seed: 17, step: 1 }],
      byPolicy: { trade: { gross: null }, other: { gross: { opening: 8, closing: 8, net: 0 }, movementIssues: [] } },
    });
  });

  it('does not bridge a missing balance or guess gross movement from the final state', () => {
    const report = analyzeEconomyFlow({ ...wallet, extractResource: state => state.turn === 2 ? null : state.gold,
      applyActionWithEconomy: state => ({ state: { turn: state.turn + 1, gold: 8 }, movements: [] }),
    });
    expect(report).toMatchObject({ runs: 0, gross: null, net: null, movementIssues: [{ reason: 'missing-balance', step: 1 }] });
  });

  it('accounts for the actual opening bonus and shop purchase and leaves other fields net-only', () => {
    const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
    const experiment = { game: 'p1-2d-outpost', policies: ['merchant-first', 'naive-bot'], metrics: ['finalGold'],
      seeds: [101], base: { 'opening.merchant.bonusGold': 25, 'shop.relic-compass.cost': 12 } };
    const args = { command: 'analyze', analyzer: 'economy-flow', experiment } as const;
    const result = cli.dispatch({ ...args, field: 'gold' });
    const report = result.data as EconomyFlowReport;
    expect(report).toMatchObject({ mode: 'events', movementIssues: [],
      gross: { opening: 40, byChannel: { merchant: { inflow: 25 }, 'relic-compass': { outflow: 12 },
        'convoy-t2': { inflow: 18 } } },
      decisions: { firstAffordableTurnByItem: { 'relic-compass': { count: 2 } },
        firstPurchaseTurnByItem: { 'relic-compass': { count: 1 } } },
    });
    expect(report.gross!.closing).toBe(report.gross!.opening + report.gross!.inflow - report.gross!.outflow);
    expect(cli.dispatch({ ...args, field: 'hull' }).data).toMatchObject({ mode: 'net-only', gross: null, movementIssues: [] });
  });
});
