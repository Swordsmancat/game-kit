/**
 * Pure statistical helpers for Balance Lab.
 * Empty/uncovered sample sets strictly return `null` stats (never `0`).
 */
import { constraintQualifierIssue } from './plan';
import type {
  BalanceMetricDistribution,
  BalanceMetricSummary,
  ConstraintEvaluation,
  ExperimentConstraint,
  PolicyRunSummary,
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
    mean: sum / sorted.length,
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

/** A missing policy or an insufficient sample never borrows evidence from the pooled distribution. */
export function evaluateExperimentConstraint(
  constraint: ExperimentConstraint,
  overallMetrics: Readonly<Record<string, BalanceMetricDistribution>>,
  totalInvalid: number,
  byPolicy?: Readonly<Record<string, Pick<PolicyRunSummary<unknown>, 'metrics'>>>,
): ConstraintEvaluation {
  const issue = constraintQualifierIssue(constraint);
  if (issue) throw new TypeError(issue);
  if (constraint.metric === 'invalidStateCount') {
    const passed = evalNumericConstraint(constraint, totalInvalid);
    return { constraint, actual: totalInvalid, status: passed ? 'pass' : 'fail', passed };
  }
  const { metric, policy, stat, minSamples, minCoverage } = constraint;
  const metrics = policy === undefined ? overallMetrics : byPolicy?.[policy]?.metrics;
  const dist = metrics && Object.hasOwn(metrics, metric) ? metrics[metric] : undefined;
  if (!dist) return { constraint, actual: null, status: 'uncovered', passed: false };
  const { applicableRuns, totalRuns } = dist;
  const actual = dist.stats[stat ?? 'mean'];
  const uncovered = dist.uncovered || actual === null || !Number.isFinite(actual) || totalRuns === 0 ||
    applicableRuns < (minSamples ?? 1) || (minCoverage !== undefined && applicableRuns / totalRuns < minCoverage);
  const passed = !uncovered && evalNumericConstraint(constraint, actual);
  return {
    constraint,
    actual: uncovered ? null : actual,
    status: uncovered ? 'uncovered' : passed ? 'pass' : 'fail',
    passed,
    ...(policy !== undefined || stat !== undefined || minSamples !== undefined || minCoverage !== undefined
      ? { coverage: { applicableRuns, totalRuns } } : {}),
  };
}
