/**
 * Pure statistical helpers for Balance Lab.
 * Empty/uncovered sample sets strictly return `null` stats (never `0`).
 */
import type {
  BalanceMetricDistribution,
  BalanceMetricSummary,
  ConstraintEvaluation,
  ExperimentConstraint,
} from './types';

export function summarizeBalanceValues(values: readonly number[]): BalanceMetricSummary {
  if (values.length === 0) {
    return { count: 0, min: null, max: null, mean: null, p50: null, p95: null };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const pick = (q: number): number => {
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))));
    return sorted[idx]!;
  };
  return {
    count: sorted.length,
    min: sorted[0]!,
    max: sorted[sorted.length - 1]!,
    mean: Number((sum / sorted.length).toFixed(4)),
    p50: pick(0.5),
    p95: pick(0.95),
  };
}

export function evalNumericConstraint(c: ExperimentConstraint, actual: number): boolean {
  switch (c.op) {
    case 'equals':
      return Object.is(actual, c.value);
    case 'notEquals':
      return !Object.is(actual, c.value);
    case 'gte':
      return actual >= c.value;
    case 'lte':
      return actual <= c.value;
    case 'gt':
      return actual > c.value;
    case 'lt':
      return actual < c.value;
  }
}

/**
 * Evaluates an experiment constraint against overall metric distributions.
 * Unknown or uncovered metrics (`mean === null`) are explicitly marked `'uncovered'` (`passed: false`).
 */
export function evaluateExperimentConstraint(
  constraint: ExperimentConstraint,
  overallMetrics: Readonly<Record<string, BalanceMetricDistribution>>,
  totalInvalid: number,
): ConstraintEvaluation {
  if (constraint.metric === 'invalidStateCount') {
    const passed = evalNumericConstraint(constraint, totalInvalid);
    return { constraint, actual: totalInvalid, status: passed ? 'pass' : 'fail', passed };
  }
  const dist = overallMetrics[constraint.metric];
  if (!dist || dist.uncovered || dist.stats.mean === null) {
    return { constraint, actual: null, status: 'uncovered', passed: false };
  }
  const passed = evalNumericConstraint(constraint, dist.stats.mean);
  return {
    constraint,
    actual: dist.stats.mean,
    status: passed ? 'pass' : 'fail',
    passed,
  };
}
