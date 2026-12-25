import { summarizeBalanceValues } from './statistics';
import type { BalanceMetricSummary } from './types';

/** The adapter supplies the legal choices immediately before the action. */
export interface EconomyObservation {
  readonly turn: number;
  readonly channel: string;
  readonly affordable: readonly string[];
  readonly purchased?: string;
  readonly insufficientFunds: boolean;
}

interface TurnFlow {
  income: number;
  spend: number;
  net: number;
}

export interface EconomyDecisions {
  readonly firstAffordableTurn: BalanceMetricSummary;
  /** Each item contributes at most one sample per run. Absent items have no observations. */
  readonly firstAffordableTurnByItem: Readonly<Record<string, BalanceMetricSummary>>;
  readonly firstPurchaseTurnByItem: Readonly<Record<string, BalanceMetricSummary>>;
  readonly insufficientFundsAttempts: number;
  /** One opportunity per eligible item per decision, even if available again later. */
  readonly affordableButSkipped: Readonly<Record<string, number>>;
  readonly byTurn: Readonly<Record<number, Readonly<TurnFlow>>>;
  readonly byChannel: Readonly<Record<string, { readonly spend: number; readonly share: number | null }>>;
}

export interface EconomyLedger {
  add(observation: EconomyObservation, income: number, spend: number, run: number): void;
  summary(totalSpend: number): EconomyDecisions | null;
}

interface ItemTurns {
  lastRun: number;
  turns: number[];
}

function recordFirst(items: Record<string, ItemTurns>, id: string, run: number, turn: number): void {
  const item = items[id] ??= { lastRun: 0, turns: [] };
  if (item.lastRun === run) return;
  item.lastRun = run;
  item.turns.push(turn);
}

function byItem(items: Record<string, ItemTurns>): Record<string, BalanceMetricSummary> {
  const result: Record<string, BalanceMetricSummary> = Object.create(null);
  for (const id in items) result[id] = summarizeBalanceValues(items[id]!.turns);
  return result;
}

export function createEconomyLedger(): EconomyLedger {
  const turns: Record<number, TurnFlow> = Object.create(null);
  const channels: Record<string, number> = Object.create(null);
  const skipped: Record<string, number> = Object.create(null);
  const first: number[] = [];
  const affordable: Record<string, ItemTurns> = Object.create(null);
  const purchased: Record<string, ItemTurns> = Object.create(null);
  let lastOpportunityRun = 0;
  let failed = 0;
  let observed = false;
  return {
    add(obs, income, spend, run) {
      observed = true;
      const turn = turns[obs.turn] ??= { income: 0, spend: 0, net: 0 };
      turn.income += income;
      turn.spend += spend;
      turn.net += income - spend;
      if (spend > 0) channels[obs.channel] = (channels[obs.channel] ?? 0) + spend;
      if (obs.insufficientFunds) failed++;
      if (lastOpportunityRun !== run && obs.affordable.length) {
        first.push(obs.turn);
        lastOpportunityRun = run;
      }
      if (obs.purchased !== undefined) recordFirst(purchased, obs.purchased, run, obs.turn);
      for (const id of obs.affordable) {
        recordFirst(affordable, id, run, obs.turn);
        if (id !== obs.purchased) skipped[id] = (skipped[id] ?? 0) + 1;
      }
    },
    summary(totalSpend) {
      if (!observed) return null;
      const byChannel = Object.fromEntries(Object.entries(channels).map(([id, spend]) => [id,
        { spend, share: totalSpend > 0 ? spend / totalSpend : null },
      ]));
      return { firstAffordableTurn: summarizeBalanceValues(first), insufficientFundsAttempts: failed,
        firstAffordableTurnByItem: byItem(affordable), firstPurchaseTurnByItem: byItem(purchased),
        affordableButSkipped: skipped, byTurn: turns, byChannel };
    },
  };
}
