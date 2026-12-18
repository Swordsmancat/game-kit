import { runEpisode } from './episode';
import { summarizeBalanceValues } from './statistics';
import type { BalanceMetricSummary, BalanceRunOptions, MatchedPolicyMetric, PairedComparisonReport } from './types';

export interface DominantStrategyReport extends MatchedPolicyMetric {
  readonly status: 'pass' | 'warn' | 'uncovered';
  readonly metric: string;
  readonly dominantPolicy: string | null;
  readonly totalSeeds: number;
  readonly summary: string;
}

/** A policy must meet the mean margin and never lose on a matched seed. */
export function analyzeDominantStrategy<TAction, TCheckpoint>(
  report: PairedComparisonReport<TAction, TCheckpoint>,
  options: { readonly metric: string; readonly marginRatio?: number },
): DominantStrategyReport {
  const { metric, marginRatio = 0.25 } = options;
  const matched = report.matchedBaseMetrics[metric];
  if (!matched) throw new RangeError(`Unknown dominance metric "${metric}"`);
  const common = { ...matched, metric, totalSeeds: report.seeds.length };
  if (matched.pairedCount === 0 || report.policies.length < 2) {
    return {
      ...common, status: 'uncovered', dominantPolicy: null,
      summary: `Need at least two policies with observations on shared seeds for ${metric}.`,
    };
  }
  const direction = matched.higherIsBetter ? 1 : -1;
  const means = matched.policyMeans;
  const ranked = [...report.policies].sort((a, b) => direction * (means[b]! - means[a]!));
  const best = ranked[0]!;
  const second = ranked[1]!;
  const advantage = direction * (means[best]! - means[second]!);
  const leading = advantage > 0 && advantage >= marginRatio * Math.abs(means[second]!);
  const dominant = leading && matched.lossesByPolicy[best] === 0;
  return {
    ...common, status: dominant ? 'warn' : 'pass', dominantPolicy: dominant ? best : null,
    summary: dominant
      ? `Policy "${best}" leads on ${metric} (${means[best]} vs ${means[second]}) with no losses across ${matched.pairedCount} matched seeds.`
      : `No policy meets the dominance criteria for ${metric} across ${matched.pairedCount} matched seeds.`,
  };
}

export interface DeadStatReport {
  readonly status: 'pass' | 'warn' | 'uncovered';
  readonly field: string;
  readonly samples: number;
  readonly totalRuns: number;
  readonly fieldStats: BalanceMetricSummary;
  readonly correlationWithOutcome: number | null;
  readonly summary: string;
}

function pearsonCorrelation(xs: readonly number[], ys: readonly number[]): number | null {
  if (xs.length < 2 || xs.every((x) => x === xs[0]) || ys.every((y) => y === ys[0])) return null;
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
  const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < xs.length; i += 1) {
    const dx = xs[i]! - meanX;
    const dy = ys[i]! - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  if (denX === 0 || denY === 0) return null;
  const corr = num / Math.sqrt(denX) / Math.sqrt(denY);
  return Number.isFinite(corr) ? Math.max(-1, Math.min(1, corr)) : null;
}

export function analyzeDeadStat<TState, TAction>(options: BalanceRunOptions<TState, TAction> & {
  readonly field: string;
  readonly extractField: (state: TState) => number | null;
  readonly extractOutcome: (state: TState, steps: number, history: readonly TState[]) => number | null;
}): DeadStatReport {
  const fieldVals: number[] = [];
  const outcomeVals: number[] = [];
  for (const policy of options.policies) {
    for (const seed of options.seeds) {
      const episode = runEpisode(options, policy, seed);
      if (episode.outcome !== 'completed') continue;
      const f = options.extractField(episode.state);
      const o = options.extractOutcome(episode.state, episode.stepsExecuted, episode.history);
      if (f !== null && o !== null && Number.isFinite(f) && Number.isFinite(o)) {
        fieldVals.push(f);
        outcomeVals.push(o);
      }
    }
  }
  const corr = pearsonCorrelation(fieldVals, outcomeVals);
  return {
    status: corr === null ? 'uncovered' : Math.abs(corr) < 0.05 ? 'warn' : 'pass',
    field: options.field,
    samples: fieldVals.length,
    totalRuns: options.seeds.length * options.policies.length,
    fieldStats: summarizeBalanceValues(fieldVals),
    correlationWithOutcome: corr,
    summary: corr === null
      ? `Pearson correlation requires at least two completed samples and variation in both ${options.field} and outcome.`
      : `Observed linear association between ${options.field} and outcome (r=${corr}, n=${fieldVals.length}). Causal effect is unknown.`,
  };
}
