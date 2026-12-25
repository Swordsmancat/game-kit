/**
 * Paired multi-policy, multi-seed comparison engine for Balance Lab.
 * Correctly handles terminal checks on the last step, excludes non-completed runs
 * from terminal metrics, and keeps uncovered metrics strictly `null`.
 */
import { runEpisode } from './episode';
import { evaluateExperimentConstraint, summarizeBalanceValues } from './statistics';
import type {
  BalanceAnomalyEvidence,
  BalanceExperimentOptions,
  BalanceMetricDistribution,
  BalanceParamValue,
  CandidateComparisonResult,
  PairedComparisonReport,
  PairedMetricDelta,
  PolicyRunSummary,
  MatchedPolicyMetric,
} from './types';

/** Rows are aligned to options.seeds, including explicit nulls for missing observations. */
type RawSeedMetricTable = Map<string, Array<Readonly<Record<string, number | null>>>>;

function matchPolicies(
  table: RawSeedMetricTable,
  metric: string,
  higherIsBetter: boolean,
  seedCount: number,
): MatchedPolicyMetric {
  const policyMeans: Record<string, number | null> = Object.create(null);
  const lossesByPolicy: Record<string, number> = Object.create(null);
  let pairedCount = 0;
  for (const id of table.keys()) {
    policyMeans[id] = null;
    lossesByPolicy[id] = 0;
  }
  seeds: for (let i = 0; i < seedCount; i += 1) {
    let best = higherIsBetter ? -Infinity : Infinity;
    for (const rows of table.values()) {
      const value = rows[i]![metric];
      if (value == null) continue seeds;
      best = higherIsBetter ? Math.max(best, value) : Math.min(best, value);
    }
    pairedCount += 1;
    for (const [id, rows] of table) {
      const value = rows[i]![metric]!;
      policyMeans[id] = (policyMeans[id] ?? 0) + value;
      if (value !== best) lossesByPolicy[id] = lossesByPolicy[id]! + 1;
    }
  }
  if (pairedCount) {
    for (const id of table.keys()) policyMeans[id] = policyMeans[id]! / pairedCount;
  }
  return { higherIsBetter, pairedCount, policyMeans, lossesByPolicy };
}

export function evaluateCandidate<TState, TAction, TCheckpoint>(
  candidateId: string,
  overrides: Readonly<Record<string, BalanceParamValue>>,
  options: BalanceExperimentOptions<TState, TAction, TCheckpoint>,
  baseTable: RawSeedMetricTable | null,
): {
  readonly result: CandidateComparisonResult<TAction, TCheckpoint>;
  readonly rawTable: RawSeedMetricTable;
} {
  const byPolicy: Record<string, PolicyRunSummary<TAction, TCheckpoint>> = Object.create(null);
  const pairedDeltasByPolicy: Record<string, readonly PairedMetricDelta[]> = Object.create(null);
  const overallBuckets = new Map<string, number[]>();
  const rawTable: RawSeedMetricTable = new Map();
  let totalInvalid = 0;
  const totalRunsAllPolicies = options.seeds.length * options.policies.length;

  for (const m of options.metrics) overallBuckets.set(m.id, []);

  for (const policy of options.policies) {
    const rows: Array<Readonly<Record<string, number | null>>> = [];
    if (!baseTable) rawTable.set(policy.id, rows);
    const policyBuckets = new Map<string, number[]>();
    for (const m of options.metrics) policyBuckets.set(m.id, []);

    let completedRuns = 0;
    let earlyStoppedRuns = 0;
    let timedOutRuns = 0;
    let invalidStateCount = 0;
    let firstAnomaly: BalanceAnomalyEvidence<TAction, TCheckpoint> | null = null;
    const seedScores: Array<{ seed: number; primary: number }> = [];

    for (const seed of options.seeds) {
      const { state, inputs, history, stepsExecuted: stepIndex, outcome: finalOutcome, anomaly } =
        runEpisode(options, policy, seed, overrides);
      if (finalOutcome === 'completed') completedRuns += 1;
      else if (finalOutcome === 'early_stopped') earlyStoppedRuns += 1;
      else if (finalOutcome === 'timed_out') timedOutRuns += 1;
      else {
        invalidStateCount += 1;
        totalInvalid += 1;
        firstAnomaly ??= {
          candidateId, policyId: policy.id, seed, stepIndex, inputs, reason: anomaly!,
          checkpoint: options.extractCheckpoint ? options.extractCheckpoint(state) : null,
        };
      }

      const extracted: Record<string, number | null> = Object.create(null);
      for (const m of options.metrics) {
        const val =
          finalOutcome === 'invalid' || (m.requireCompleted && finalOutcome !== 'completed')
            ? null
            : m.extract(state, stepIndex, history, finalOutcome);
        extracted[m.id] = val !== null && Number.isFinite(val) ? val : null;
        if (extracted[m.id] !== null) {
          policyBuckets.get(m.id)!.push(extracted[m.id]!);
          overallBuckets.get(m.id)!.push(extracted[m.id]!);
        }
      }
      rows.push(extracted);
      const firstMetricId = options.metrics[0]?.id;
      if (firstMetricId && typeof extracted[firstMetricId] === 'number') {
        seedScores.push({ seed, primary: extracted[firstMetricId]! });
      }
    }

    const metricDist: Record<string, BalanceMetricDistribution> = Object.create(null);
    for (const m of options.metrics) {
      const vals = policyBuckets.get(m.id)!;
      metricDist[m.id] = {
        stats: summarizeBalanceValues(vals),
        applicableRuns: vals.length,
        totalRuns: options.seeds.length,
        uncovered: vals.length === 0,
      };
    }

    seedScores.sort((a, b) => a.primary - b.primary || a.seed - b.seed);
    const representativeSeed = seedScores[Math.floor(seedScores.length / 2)]?.seed ?? null;

    byPolicy[policy.id] = {
      policyId: policy.id,
      runs: options.seeds.length,
      completedRuns,
      earlyStoppedRuns,
      timedOutRuns,
      invalidStateCount,
      metrics: metricDist,
      representativeSeed,
      firstAnomaly,
    };

    if (baseTable) {
      const basePolicySeeds = baseTable.get(policy.id)!;
      const deltas: PairedMetricDelta[] = [];
      for (const m of options.metrics) {
        const diffs: number[] = [];
        let baseSum = 0;
        let candidateSum = 0;
        let improved = 0;
        let regressed = 0;
        for (let i = 0; i < rows.length; i += 1) {
          const b = basePolicySeeds[i]![m.id];
          const c = rows[i]![m.id];
          if (typeof b === 'number' && typeof c === 'number') {
            const delta = c - b;
            baseSum += b;
            candidateSum += c;
            diffs.push(delta);
            const better = m.higherIsBetter === false ? delta < 0 : delta > 0;
            const worse = m.higherIsBetter === false ? delta > 0 : delta < 0;
            if (better) improved += 1;
            else if (worse) regressed += 1;
          }
        }
        const diffStats = summarizeBalanceValues(diffs);
        deltas.push({
          metric: m.id,
          pairedCount: diffs.length,
          baseMean: diffs.length ? baseSum / diffs.length : null,
          candidateMean: diffs.length ? candidateSum / diffs.length : null,
          meanDelta: diffStats.mean,
          p50Delta: diffStats.p50,
          p95Delta: diffStats.p95,
          improvedCount: improved,
          regressedCount: regressed,
          uncovered: diffs.length === 0,
        });
      }
      pairedDeltasByPolicy[policy.id] = deltas;
    } else {
      pairedDeltasByPolicy[policy.id] = [];
    }
  }

  const overallMetrics: Record<string, BalanceMetricDistribution> = Object.create(null);
  for (const m of options.metrics) {
    const vals = overallBuckets.get(m.id)!;
    overallMetrics[m.id] = {
      stats: summarizeBalanceValues(vals),
      applicableRuns: vals.length,
      totalRuns: totalRunsAllPolicies,
      uncovered: vals.length === 0,
    };
  }

  const constraints = (options.constraints ?? []).map((c) =>
    evaluateExperimentConstraint(c, overallMetrics, totalInvalid, byPolicy),
  );

  return {
    rawTable,
    result: {
      id: candidateId,
      overrides,
      byPolicy,
      pairedDeltasByPolicy,
      overallMetrics,
      invalidStateCount: totalInvalid,
      constraints,
      constraintsPassed: constraints.every((c) => c.passed),
    },
  };
}

/** Runs paired comparison of base vs candidate overrides across identical policies and seeds. */
export function runPairedComparison<TState, TAction, TCheckpoint = unknown>(
  options: BalanceExperimentOptions<TState, TAction, TCheckpoint>,
): PairedComparisonReport<TAction, TCheckpoint> {
  const baseOverrides = options.baseOverrides ?? {};
  const baseEval = evaluateCandidate('base', baseOverrides, options, null);
  const matchedBaseMetrics: Record<string, MatchedPolicyMetric> = Object.create(null);
  for (const metric of options.metrics) {
    matchedBaseMetrics[metric.id] = matchPolicies(
      baseEval.rawTable, metric.id, metric.higherIsBetter !== false, options.seeds.length,
    );
  }
  const candidates = options.candidates.map((cand) => {
    const merged = { ...baseOverrides, ...cand.overrides };
    return evaluateCandidate(cand.id, merged, options, baseEval.rawTable).result;
  });
  return {
    gameVersion: options.gameVersion,
    contentVersion: options.contentVersion,
    seeds: [...options.seeds],
    policies: options.policies.map((p) => p.id),
    matchedBaseMetrics,
    base: baseEval.result,
    candidates,
  };
}
