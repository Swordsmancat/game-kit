/**
 * Paired multi-policy, multi-seed comparison engine for Balance Lab.
 * Correctly handles terminal checks on the last step, excludes non-completed runs
 * from terminal metrics, and keeps uncovered metrics strictly `null`.
 */
import { Rng } from '@game-kit/core';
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
  RunOutcome,
} from './types';

interface RawSeedMetricTable {
  readonly byPolicyAndSeed: Map<string, Map<number, Readonly<Record<string, number | null>>>>;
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
  const byPolicy: Record<string, PolicyRunSummary<TAction, TCheckpoint>> = {};
  const pairedDeltasByPolicy: Record<string, readonly PairedMetricDelta[]> = {};
  const overallBuckets = new Map<string, number[]>();
  const byPolicyAndSeed = new Map<string, Map<number, Readonly<Record<string, number | null>>>>();
  let totalInvalid = 0;
  const totalRunsAllPolicies = options.seeds.length * options.policies.length;

  for (const m of options.metrics) overallBuckets.set(m.id, []);

  for (const policy of options.policies) {
    const seedMap = new Map<number, Readonly<Record<string, number | null>>>();
    byPolicyAndSeed.set(policy.id, seedMap);
    const policyBuckets = new Map<string, number[]>();
    for (const m of options.metrics) policyBuckets.set(m.id, []);

    let completedRuns = 0;
    let earlyStoppedRuns = 0;
    let timedOutRuns = 0;
    let invalidStateCount = 0;
    let firstAnomaly: BalanceAnomalyEvidence<TAction, TCheckpoint> | null = null;
    const seedScores: Array<{ seed: number; primary: number }> = [];

    for (const seed of options.seeds) {
      const rng = new Rng((seed ^ 0x9e3779b9) >>> 0);
      let state = options.createInitialState(seed, overrides);
      const history: TState[] = [state];
      const inputs: TAction[] = [];
      let stepIndex = 0;
      let outcome: RunOutcome | null = options.isTerminal?.(state) ? 'completed' : null;
      let anomalyHit = false;

      while (outcome === null && stepIndex < options.maxStepsPerRun) {
        const action = policy.decideAction(state, stepIndex, rng);
        if (action === null) {
          outcome = options.isTerminal ? (options.isTerminal(state) ? 'completed' : 'early_stopped') : 'completed';
          break;
        }
        inputs.push(action);
        state = options.applyAction(state, action, overrides);
        history.push(state);
        stepIndex += 1;

        if (!anomalyHit && options.detectAnomaly) {
          const reason = options.detectAnomaly(state, stepIndex);
          if (reason) {
            anomalyHit = true;
            invalidStateCount += 1;
            totalInvalid += 1;
            if (!firstAnomaly) {
              firstAnomaly = {
                candidateId,
                policyId: policy.id,
                seed,
                stepIndex,
                reason,
                inputs: [...inputs],
                checkpoint: options.extractCheckpoint ? options.extractCheckpoint(state) : null,
              };
            }
          }
        }

        if (options.isTerminal?.(state)) {
          outcome = 'completed';
          break;
        }
      }

      const finalOutcome: RunOutcome = outcome ?? 'timed_out';
      if (finalOutcome === 'completed') completedRuns += 1;
      else if (finalOutcome === 'early_stopped') earlyStoppedRuns += 1;
      else timedOutRuns += 1;

      const extracted: Record<string, number | null> = {};
      for (const m of options.metrics) {
        const val =
          m.requireCompleted && finalOutcome !== 'completed'
            ? null
            : m.extract(state, stepIndex, history, finalOutcome);
        extracted[m.id] = val !== null && Number.isFinite(val) ? val : null;
        if (extracted[m.id] !== null) {
          policyBuckets.get(m.id)!.push(extracted[m.id]!);
          overallBuckets.get(m.id)!.push(extracted[m.id]!);
        }
      }
      seedMap.set(seed, extracted);
      const firstMetricId = options.metrics[0]?.id;
      if (firstMetricId && typeof extracted[firstMetricId] === 'number') {
        seedScores.push({ seed, primary: extracted[firstMetricId]! });
      }
    }

    const metricDist: Record<string, BalanceMetricDistribution> = {};
    for (const m of options.metrics) {
      const vals = policyBuckets.get(m.id)!;
      metricDist[m.id] = {
        stats: summarizeBalanceValues(vals),
        applicableRuns: vals.length,
        totalRuns: options.seeds.length,
        uncovered: vals.length === 0,
      };
    }

    let representativeSeed: number | null = options.seeds[0] ?? null;
    if (seedScores.length > 0) {
      const sortedSeeds = [...seedScores].sort((a, b) => a.primary - b.primary || a.seed - b.seed);
      representativeSeed = sortedSeeds[Math.floor(sortedSeeds.length / 2)]!.seed;
    }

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
      const basePolicySeeds = baseTable.byPolicyAndSeed.get(policy.id);
      const deltas: PairedMetricDelta[] = [];
      for (const m of options.metrics) {
        const diffs: number[] = [];
        const baseVals: number[] = [];
        const candVals: number[] = [];
        let improved = 0;
        let regressed = 0;
        for (const seed of options.seeds) {
          const b = basePolicySeeds?.get(seed)?.[m.id] ?? null;
          const c = seedMap.get(seed)?.[m.id] ?? null;
          if (typeof b === 'number' && typeof c === 'number') {
            const delta = c - b;
            baseVals.push(b);
            candVals.push(c);
            diffs.push(delta);
            const better = m.higherIsBetter === false ? delta < 0 : delta > 0;
            const worse = m.higherIsBetter === false ? delta > 0 : delta < 0;
            if (better) improved += 1;
            else if (worse) regressed += 1;
          }
        }
        const diffStats = summarizeBalanceValues(diffs);
        const baseStats = summarizeBalanceValues(baseVals);
        const candStats = summarizeBalanceValues(candVals);
        deltas.push({
          metric: m.id,
          pairedCount: diffs.length,
          baseMean: baseStats.mean,
          candidateMean: candStats.mean,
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

  const overallMetrics: Record<string, BalanceMetricDistribution> = {};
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
    evaluateExperimentConstraint(c, overallMetrics, totalInvalid),
  );

  return {
    rawTable: { byPolicyAndSeed },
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
  const candidates = options.candidates.map((cand) => {
    const merged = { ...baseOverrides, ...cand.overrides };
    return evaluateCandidate(cand.id, merged, options, baseEval.rawTable).result;
  });
  return {
    gameVersion: options.gameVersion,
    contentVersion: options.contentVersion,
    seeds: [...options.seeds],
    policies: options.policies.map((p) => p.id),
    base: baseEval.result,
    candidates,
  };
}
