import { createEconomyLedger, type EconomyDecisions, type EconomyLedger, type EconomyObservation } from './economyLedger';
export type { EconomyObservation, EconomyDecisions } from './economyLedger';
import { runEpisode } from './episode';
import { summarizeBalanceValues } from './statistics';
import type { BalanceMetricSummary, BalanceRunOptions } from './types';

interface ResourceFlow {
  readonly runs: number;
  /** Totals over covered runs. Each transition reveals only the change in the balance. */
  readonly income: number | null;
  readonly spend: number | null;
  readonly net: number | null;
  /** Spend divided by starting balance plus observed income. */
  readonly spendRatio: number | null;
  readonly remainingRatio: number | null;
  /** Spend divided by new income alone. */
  readonly spendToIncomeRatio: number | null;
}

export interface EconomyStepFlow extends ResourceFlow {
  readonly step: number;
  readonly meanIncome: number;
  readonly meanSpend: number;
  readonly meanNet: number;
}

export interface EconomyFlowSummary extends ResourceFlow {
  readonly status: 'pass' | 'warn' | 'uncovered';
  readonly totalRuns: number;
  readonly finalStats: BalanceMetricSummary;
  readonly minObserved: number | null;
  readonly maxObserved: number | null;
  readonly byStep: readonly EconomyStepFlow[];
  readonly decisions: EconomyDecisions | null;
}

export interface EconomyFlowReport extends EconomyFlowSummary {
  readonly resource: string;
  readonly byPolicy: Readonly<Record<string, EconomyFlowSummary>>;
  readonly summary: string;
}

interface FlowTotals {
  runs: number;
  opening: number;
  income: number;
  spend: number;
}

interface FlowAccumulator extends FlowTotals {
  min: number;
  max: number;
  finals: number[];
  steps: FlowTotals[];
  ledger: EconomyLedger;
}

function totals(): FlowTotals {
  return { runs: 0, opening: 0, income: 0, spend: 0 };
}

function accumulator(): FlowAccumulator {
  return { ...totals(), min: Infinity, max: -Infinity, finals: [], steps: [], ledger: createEconomyLedger() };
}

function flow({ runs, opening, income, spend }: FlowTotals): ResourceFlow {
  const available = opening + income;
  return {
    runs,
    income: runs ? income : null,
    spend: runs ? spend : null,
    net: runs ? income - spend : null,
    spendRatio: available > 0 ? spend / available : null,
    remainingRatio: available > 0 ? (available - spend) / available : null,
    spendToIncomeRatio: income > 0 ? spend / income : null,
  };
}

function summarize(
  data: FlowAccumulator,
  totalRuns: number,
  threshold?: number,
): EconomyFlowSummary {
  const finalStats = summarizeBalanceValues(data.finals);
  const overall = flow(data);
  const warn = data.min < 0 || (threshold !== undefined && finalStats.mean !== null && finalStats.mean > threshold);
  return {
    ...overall, totalRuns, finalStats,
    decisions: data.ledger.summary(data.spend),
    status: overall.spendRatio === null || !data.steps.length ? 'uncovered' : warn ? 'warn' : 'pass',
    minObserved: data.runs ? data.min : null,
    maxObserved: data.runs ? data.max : null,
    byStep: data.steps.map((step, i) => ({
      ...flow(step), step: i + 1,
      meanIncome: step.income / step.runs,
      meanSpend: step.spend / step.runs,
      meanNet: (step.income - step.spend) / step.runs,
    })),
  };
}

/** A missing intermediate observation invalidates the trajectory. Never bridge a missing step. */
export function analyzeEconomyFlow<TState, TAction>(options: BalanceRunOptions<TState, TAction> & {
  readonly resource: string;
  readonly extractResource: (state: TState) => number | null;
  readonly hoardingThreshold?: number;
  readonly observe?: (resource: string, state: TState, action: TAction) => EconomyObservation | null;
}): EconomyFlowReport {
  const overall = accumulator();
  const byPolicy: Record<string, EconomyFlowSummary> = Object.create(null);
  const values: number[] = [];
  for (const policy of options.policies) {
    const individual = accumulator();
    const groups = [individual, overall];
    seeds: for (const seed of options.seeds) {
      const episode = runEpisode(options, policy, seed);
      if (episode.outcome !== 'completed' || !episode.stepsExecuted) continue;
      values.length = 0;
      for (const state of episode.history) {
        const value = options.extractResource(state);
        if (value === null || !Number.isFinite(value)) continue seeds;
        values.push(value);
      }
      for (const group of groups) {
        group.runs += 1;
        group.opening += values[0]!;
        group.min = Math.min(group.min, values[0]!);
        group.max = Math.max(group.max, values[0]!);
        group.finals.push(values[values.length - 1]!);
      }
      let firstOpportunity = true;
      for (let i = 0; i < episode.stepsExecuted; i += 1) {
        const before = values[i]!;
        const after = values[i + 1]!;
        const income = Math.max(0, after - before);
        const spend = Math.max(0, before - after);
        const observation = options.observe?.(options.resource, episode.history[i]!, episode.inputs[i]!);
        if (observation) {
          for (const group of groups) group.ledger.add(observation, income, spend, firstOpportunity);
          if (observation.affordable.length) firstOpportunity = false;
        }
        for (const group of groups) {
          group.min = Math.min(group.min, after);
          group.max = Math.max(group.max, after);
          group.income += income;
          group.spend += spend;
          const step = group.steps[i] ??= totals();
          step.runs += 1;
          step.opening += before;
          step.income += income;
          step.spend += spend;
        }
      }
    }
    byPolicy[policy.id] = summarize(individual, options.seeds.length, options.hoardingThreshold);
  }
  const result = summarize(overall, options.seeds.length * options.policies.length, options.hoardingThreshold);
  return {
    ...result, byPolicy, resource: options.resource,
    summary: `Observed changes in ${options.resource} across ${result.runs}/${result.totalRuns} runs with complete trajectories. Income and spend reflect net changes within each step.`,
  };
}
