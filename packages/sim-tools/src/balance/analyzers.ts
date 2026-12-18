/**
 * Generic Balance Lab design analyzers (D5):
 * - dominant-strategy: flags when one policy dominates across seeds/metrics
 * - dead-stat: flags when a state attribute has zero variance or zero correlation with outcome
 * - economy-flow: reports resource trajectory (surplus/shortage/hoarding)
 * ZERO DOM / ZERO Node I/O.
 */
import { Rng } from '@game-kit/core';
import { summarizeBalanceValues } from './statistics';
import type { BalanceMetricSummary, BalancePolicy, PairedComparisonReport } from './types';

export interface DominantStrategyReport {
  readonly status: 'pass' | 'warn' | 'uncovered';
  readonly metric: string;
  readonly dominantPolicy: string | null;
  readonly policyMeans: Readonly<Record<string, number | null>>;
  readonly summary: string;
}

export function analyzeDominantStrategy<TAction, TCheckpoint>(
  report: PairedComparisonReport<TAction, TCheckpoint>,
  options: { readonly metric: string; readonly marginRatio?: number },
): DominantStrategyReport {
  const marginRatio = options.marginRatio ?? 0.25;
  const entries: Array<{ policyId: string; mean: number }> = [];
  const policyMeans: Record<string, number | null> = {};

  for (const [policyId, summary] of Object.entries(report.base.byPolicy)) {
    const mean = summary.metrics[options.metric]?.stats.mean ?? null;
    policyMeans[policyId] = mean;
    if (mean !== null) entries.push({ policyId, mean });
  }
  if (entries.length < 2) {
    return {
      status: 'uncovered',
      metric: options.metric,
      dominantPolicy: null,
      policyMeans,
      summary: `Need >= 2 covered policies on metric "${options.metric}" to check dominance.`,
    };
  }
  entries.sort((a, b) => b.mean - a.mean);
  const best = entries[0]!;
  const second = entries[1]!;
  const denom = Math.max(Math.abs(second.mean), 1e-6);
  const gapRatio = (best.mean - second.mean) / denom;
  if (gapRatio >= marginRatio) {
    return {
      status: 'warn',
      metric: options.metric,
      dominantPolicy: best.policyId,
      policyMeans,
      summary: `Policy "${best.policyId}" (${best.mean}) outperforms "${second.policyId}" (${second.mean}) by ${(gapRatio * 100).toFixed(1)}% on ${options.metric}.`,
    };
  }
  return {
    status: 'pass',
    metric: options.metric,
    dominantPolicy: null,
    policyMeans,
    summary: `No single policy dominates on ${options.metric} (top gap ${(gapRatio * 100).toFixed(1)}%).`,
  };
}

export interface DeadStatReport {
  readonly status: 'pass' | 'warn' | 'uncovered';
  readonly field: string;
  readonly samples: number;
  readonly fieldStats: BalanceMetricSummary;
  readonly correlationWithOutcome: number | null;
  readonly summary: string;
}

function pearsonCorrelation(xs: readonly number[], ys: readonly number[]): number | null {
  if (xs.length < 2 || xs.length !== ys.length) return null;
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
  if (denX === 0 || denY === 0) return 0;
  return Number((num / Math.sqrt(denX * denY)).toFixed(4));
}

export function analyzeDeadStat<TState, TAction>(options: {
  readonly field: string;
  readonly policies: readonly BalancePolicy<TState, TAction>[];
  readonly seeds: readonly number[];
  readonly maxStepsPerRun: number;
  readonly createInitialState: (seed: number) => TState;
  readonly applyAction: (state: TState, action: TAction) => TState;
  readonly extractField: (state: TState) => number | null;
  readonly extractOutcome: (state: TState) => number | null;
}): DeadStatReport {
  const fieldVals: number[] = [];
  const outcomeVals: number[] = [];

  for (const policy of options.policies) {
    for (const seed of options.seeds) {
      const rng = new Rng((seed ^ 0x9e3779b9) >>> 0);
      let state = options.createInitialState(seed);
      for (let step = 0; step < options.maxStepsPerRun; step += 1) {
        const act = policy.decideAction(state, step, rng);
        if (act === null) break;
        state = options.applyAction(state, act);
      }
      const f = options.extractField(state);
      const o = options.extractOutcome(state);
      if (f !== null && o !== null && Number.isFinite(f) && Number.isFinite(o)) {
        fieldVals.push(f);
        outcomeVals.push(o);
      }
    }
  }

  const fieldStats = summarizeBalanceValues(fieldVals);
  if (fieldVals.length < 2) {
    return {
      status: 'uncovered',
      field: options.field,
      samples: fieldVals.length,
      fieldStats,
      correlationWithOutcome: null,
      summary: `Insufficient samples (${fieldVals.length}) to evaluate dead-stat "${options.field}".`,
    };
  }
  const corr = pearsonCorrelation(fieldVals, outcomeVals);
  const zeroVariance = fieldStats.min === fieldStats.max;
  const dead = zeroVariance || (corr !== null && Math.abs(corr) < 0.05);
  return {
    status: dead ? 'warn' : 'pass',
    field: options.field,
    samples: fieldVals.length,
    fieldStats,
    correlationWithOutcome: corr,
    summary: zeroVariance
      ? `Field "${options.field}" never varied across ${fieldVals.length} runs (constant=${fieldStats.min}).`
      : dead
        ? `Field "${options.field}" has near-zero correlation (${corr}) with outcome across ${fieldVals.length} runs.`
        : `Field "${options.field}" correlates with outcome (r=${corr}, n=${fieldVals.length}).`,
  };
}

export interface EconomyFlowReport {
  readonly status: 'pass' | 'warn' | 'uncovered';
  readonly resource: string;
  readonly runs: number;
  readonly finalStats: BalanceMetricSummary;
  readonly minObserved: number | null;
  readonly maxObserved: number | null;
  readonly summary: string;
}

export function analyzeEconomyFlow<TState, TAction>(options: {
  readonly resource: string;
  readonly policies: readonly BalancePolicy<TState, TAction>[];
  readonly seeds: readonly number[];
  readonly maxStepsPerRun: number;
  readonly createInitialState: (seed: number) => TState;
  readonly applyAction: (state: TState, action: TAction) => TState;
  readonly extractResource: (state: TState) => number | null;
  readonly hoardingThreshold?: number;
}): EconomyFlowReport {
  const finals: number[] = [];
  let minObserved: number | null = null;
  let maxObserved: number | null = null;

  for (const policy of options.policies) {
    for (const seed of options.seeds) {
      const rng = new Rng((seed ^ 0x9e3779b9) >>> 0);
      let state = options.createInitialState(seed);
      const track = (st: TState): void => {
        const v = options.extractResource(st);
        if (v !== null && Number.isFinite(v)) {
          minObserved = minObserved === null ? v : Math.min(minObserved, v);
          maxObserved = maxObserved === null ? v : Math.max(maxObserved, v);
        }
      };
      track(state);
      for (let step = 0; step < options.maxStepsPerRun; step += 1) {
        const act = policy.decideAction(state, step, rng);
        if (act === null) break;
        state = options.applyAction(state, act);
        track(state);
      }
      const fin = options.extractResource(state);
      if (fin !== null && Number.isFinite(fin)) finals.push(fin);
    }
  }

  const finalStats = summarizeBalanceValues(finals);
  if (finals.length === 0) {
    return {
      status: 'uncovered',
      resource: options.resource,
      runs: 0,
      finalStats,
      minObserved,
      maxObserved,
      summary: `No samples collected for resource "${options.resource}".`,
    };
  }
  const threshold = options.hoardingThreshold ?? 100;
  const warn = (finalStats.mean ?? 0) > threshold || (minObserved !== null && minObserved < 0);
  return {
    status: warn ? 'warn' : 'pass',
    resource: options.resource,
    runs: finals.length,
    finalStats,
    minObserved,
    maxObserved,
    summary: `Resource "${options.resource}" across ${finals.length} runs: final mean=${finalStats.mean}, range=[${minObserved}, ${maxObserved}].`,
  };
}
