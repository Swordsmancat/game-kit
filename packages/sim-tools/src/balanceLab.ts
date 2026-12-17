/**
 * Pure Balance Lab engine: paired multi-policy/multi-seed comparisons,
 * single-parameter sweeps, and budgeted constrained candidate search.
 * ZERO DOM / ZERO Node I/O.
 */
import { Rng } from '@game-kit/core';
import type { MetricSummary } from './batchSim';

export type BalanceParamValue = number | string | boolean;
export type ConstraintOp = 'equals' | 'notEquals' | 'gte' | 'lte' | 'gt' | 'lt';

export interface ExperimentConstraint {
  readonly metric: string;
  readonly op: ConstraintOp;
  readonly value: number;
}

export interface ExperimentCandidate {
  readonly id: string;
  readonly overrides: Readonly<Record<string, BalanceParamValue>>;
}

export interface BalancePolicy<TState, TAction> {
  readonly id: string;
  readonly decideAction: (state: TState, stepIndex: number, rng: Rng) => TAction | null;
}

export interface BalanceMetricSpec<TState> {
  readonly id: string;
  readonly higherIsBetter?: boolean;
  /** Return `null` when this run is not applicable (e.g. player never bought item -> excluded from mean, counted in uncovered). */
  readonly extract: (finalState: TState, stepsExecuted: number, history: readonly TState[]) => number | null;
}

export interface BalanceExperimentOptions<TState, TAction, TCheckpoint = unknown> {
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly baseOverrides?: Readonly<Record<string, BalanceParamValue>>;
  readonly candidates: readonly ExperimentCandidate[];
  readonly policies: readonly BalancePolicy<TState, TAction>[];
  readonly seeds: readonly number[];
  readonly maxStepsPerRun: number;
  readonly metrics: readonly BalanceMetricSpec<TState>[];
  readonly constraints?: readonly ExperimentConstraint[];
  readonly createInitialState: (
    seed: number,
    overrides: Readonly<Record<string, BalanceParamValue>>,
  ) => TState;
  readonly applyAction: (
    state: TState,
    action: TAction,
    overrides: Readonly<Record<string, BalanceParamValue>>,
  ) => TState;
  readonly detectAnomaly?: (state: TState, stepIndex: number) => string | null;
  readonly extractCheckpoint?: (state: TState) => TCheckpoint;
}

export interface BalanceMetricDistribution {
  readonly stats: MetricSummary;
  readonly applicableRuns: number;
  readonly totalRuns: number;
  readonly uncovered: boolean;
}

export interface BalanceAnomalyEvidence<TAction, TCheckpoint = unknown> {
  readonly candidateId: string;
  readonly policyId: string;
  readonly seed: number;
  readonly stepIndex: number;
  readonly reason: string;
  readonly inputs: readonly TAction[];
  readonly checkpoint: TCheckpoint | null;
}

export interface PolicyRunSummary<TAction, TCheckpoint = unknown> {
  readonly policyId: string;
  readonly runs: number;
  readonly completedRuns: number;
  readonly timedOutRuns: number;
  readonly invalidStateCount: number;
  readonly metrics: Readonly<Record<string, BalanceMetricDistribution>>;
  readonly representativeSeed: number | null;
  readonly firstAnomaly: BalanceAnomalyEvidence<TAction, TCheckpoint> | null;
}

export interface PairedMetricDelta {
  readonly metric: string;
  readonly pairedCount: number;
  readonly baseMean: number;
  readonly candidateMean: number;
  readonly meanDelta: number;
  readonly p50Delta: number;
  readonly p95Delta: number;
  readonly improvedCount: number;
  readonly regressedCount: number;
}

export interface ConstraintEvaluation {
  readonly constraint: ExperimentConstraint;
  readonly actual: number;
  readonly passed: boolean;
}

export interface CandidateComparisonResult<TAction, TCheckpoint = unknown> {
  readonly id: string;
  readonly overrides: Readonly<Record<string, BalanceParamValue>>;
  readonly byPolicy: Readonly<Record<string, PolicyRunSummary<TAction, TCheckpoint>>>;
  readonly pairedDeltasByPolicy: Readonly<Record<string, readonly PairedMetricDelta[]>>;
  readonly overallMetrics: Readonly<Record<string, BalanceMetricDistribution>>;
  readonly invalidStateCount: number;
  readonly constraints: readonly ConstraintEvaluation[];
  readonly constraintsPassed: boolean;
}

export interface PairedComparisonReport<TAction, TCheckpoint = unknown> {
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly seeds: readonly number[];
  readonly policies: readonly string[];
  readonly base: CandidateComparisonResult<TAction, TCheckpoint>;
  readonly candidates: readonly CandidateComparisonResult<TAction, TCheckpoint>[];
}

function summarizeValues(values: readonly number[]): MetricSummary {
  if (values.length === 0) {
    return { count: 0, min: 0, max: 0, mean: 0, p50: 0, p95: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const pick = (q: number): number => {
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))));
    return sorted[idx] ?? 0;
  };
  return {
    count: sorted.length,
    min: sorted[0] ?? 0,
    max: sorted[sorted.length - 1] ?? 0,
    mean: Number((sum / sorted.length).toFixed(4)),
    p50: pick(0.5),
    p95: pick(0.95),
  };
}

function evalConstraint(c: ExperimentConstraint, actual: number): boolean {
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

interface RawSeedMetricTable {
  readonly byPolicyAndSeed: Map<string, Map<number, Readonly<Record<string, number | null>>>>;
}

function evaluateCandidate<TState, TAction, TCheckpoint>(
  candidateId: string,
  overrides: Readonly<Record<string, BalanceParamValue>>,
  options: BalanceExperimentOptions<TState, TAction, TCheckpoint>,
  baseTable: RawSeedMetricTable | null,
): { readonly result: CandidateComparisonResult<TAction, TCheckpoint>; readonly rawTable: RawSeedMetricTable } {
  const byPolicy: Record<string, PolicyRunSummary<TAction, TCheckpoint>> = {};
  const pairedDeltasByPolicy: Record<string, readonly PairedMetricDelta[]> = {};
  const overallBuckets = new Map<string, number[]>();
  const byPolicyAndSeed = new Map<string, Map<number, Readonly<Record<string, number | null>>>>();
  let totalInvalid = 0;
  const totalRunsAllPolicies = options.seeds.length * options.policies.length;

  for (const m of options.metrics) {
    overallBuckets.set(m.id, []);
  }

  for (const policy of options.policies) {
    const seedMap = new Map<number, Readonly<Record<string, number | null>>>();
    byPolicyAndSeed.set(policy.id, seedMap);
    const policyBuckets = new Map<string, number[]>();
    for (const m of options.metrics) policyBuckets.set(m.id, []);

    let completedRuns = 0;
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
      let endedNaturally = false;
      let anomalyHit = false;

      while (stepIndex < options.maxStepsPerRun) {
        const action = policy.decideAction(state, stepIndex, rng);
        if (action === null) {
          endedNaturally = true;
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
      }

      if (endedNaturally) completedRuns += 1;
      else timedOutRuns += 1;

      const extracted: Record<string, number | null> = {};
      for (const m of options.metrics) {
        const val = m.extract(state, stepIndex, history);
        extracted[m.id] = val;
        if (val !== null && Number.isFinite(val)) {
          policyBuckets.get(m.id)!.push(val);
          overallBuckets.get(m.id)!.push(val);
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
        stats: summarizeValues(vals),
        applicableRuns: vals.length,
        totalRuns: options.seeds.length,
        uncovered: vals.length === 0,
      };
    }

    // Pick median seed by primary metric (or first seed if none)
    let representativeSeed: number | null = options.seeds[0] ?? null;
    if (seedScores.length > 0) {
      const sortedSeeds = [...seedScores].sort((a, b) => a.primary - b.primary || a.seed - b.seed);
      representativeSeed = sortedSeeds[Math.floor(sortedSeeds.length / 2)]!.seed;
    }

    byPolicy[policy.id] = {
      policyId: policy.id,
      runs: options.seeds.length,
      completedRuns,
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
        const diffStats = summarizeValues(diffs);
        const baseStats = summarizeValues(baseVals);
        const candStats = summarizeValues(candVals);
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
      stats: summarizeValues(vals),
      applicableRuns: vals.length,
      totalRuns: totalRunsAllPolicies,
      uncovered: vals.length === 0,
    };
  }

  const constraints: ConstraintEvaluation[] = (options.constraints ?? []).map((constraint) => {
    const actual =
      constraint.metric === 'invalidStateCount'
        ? totalInvalid
        : (overallMetrics[constraint.metric]?.stats.mean ?? 0);
    return {
      constraint,
      actual,
      passed: evalConstraint(constraint, actual),
    };
  });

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

export interface ParameterSweepOptions<TState, TAction, TCheckpoint = unknown>
  extends Omit<BalanceExperimentOptions<TState, TAction, TCheckpoint>, 'candidates'> {
  readonly param: string;
  readonly values: readonly BalanceParamValue[];
}

export interface ParameterSweepReport<TAction, TCheckpoint = unknown>
  extends PairedComparisonReport<TAction, TCheckpoint> {
  readonly param: string;
  readonly values: readonly BalanceParamValue[];
}

/** Sweeps a single parameter across candidate values on paired seeds and policies. */
export function runParameterSweep<TState, TAction, TCheckpoint = unknown>(
  options: ParameterSweepOptions<TState, TAction, TCheckpoint>,
): ParameterSweepReport<TAction, TCheckpoint> {
  const candidates: ExperimentCandidate[] = options.values.map((v) => ({
    id: `${options.param}=${String(v)}`,
    overrides: { [options.param]: v },
  }));
  const report = runPairedComparison({ ...options, candidates });
  return {
    ...report,
    param: options.param,
    values: [...options.values],
  };
}

export interface SearchDimension {
  readonly param: string;
  readonly values: readonly BalanceParamValue[];
}

export interface ConstrainedSearchOptions<TState, TAction, TCheckpoint = unknown>
  extends Omit<BalanceExperimentOptions<TState, TAction, TCheckpoint>, 'candidates'> {
  readonly space: readonly SearchDimension[];
  readonly objectives: readonly { readonly metric: string; readonly direction: 'max' | 'min' }[];
  readonly budget: number;
  readonly searchSeed?: number;
}

export interface ConstrainedSearchReport<TAction, TCheckpoint = unknown> {
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly evaluatedCount: number;
  readonly feasibleCount: number;
  readonly rejectedCount: number;
  readonly base: CandidateComparisonResult<TAction, TCheckpoint>;
  readonly feasible: readonly CandidateComparisonResult<TAction, TCheckpoint>[];
  readonly paretoFront: readonly CandidateComparisonResult<TAction, TCheckpoint>[];
}

function dominates<TAction, TCheckpoint>(
  a: CandidateComparisonResult<TAction, TCheckpoint>,
  b: CandidateComparisonResult<TAction, TCheckpoint>,
  objectives: readonly { readonly metric: string; readonly direction: 'max' | 'min' }[],
): boolean {
  let strictlyBetterInOne = false;
  for (const obj of objectives) {
    const va = a.overallMetrics[obj.metric]?.stats.mean ?? 0;
    const vb = b.overallMetrics[obj.metric]?.stats.mean ?? 0;
    const better = obj.direction === 'max' ? va > vb : va < vb;
    const worse = obj.direction === 'max' ? va < vb : va > vb;
    if (worse) return false;
    if (better) strictlyBetterInOne = true;
  }
  return strictlyBetterInOne;
}

/**
 * Budgeted constrained candidate search:
 * Enumerates grid combinations up to `budget` (deterministic seeded sampling if grid > budget),
 * filters out candidates violating hard constraints, and returns feasible Pareto tradeoffs.
 */
export function runConstrainedSearch<TState, TAction, TCheckpoint = unknown>(
  options: ConstrainedSearchOptions<TState, TAction, TCheckpoint>,
): ConstrainedSearchReport<TAction, TCheckpoint> {
  const allCombos: Array<Record<string, BalanceParamValue>> = [{}];
  for (const dim of options.space) {
    const next: Array<Record<string, BalanceParamValue>> = [];
    for (const prefix of allCombos) {
      for (const val of dim.values) {
        next.push({ ...prefix, [dim.param]: val });
      }
    }
    allCombos.length = 0;
    allCombos.push(...next);
  }

  const budget = Math.max(1, Math.floor(options.budget));
  let chosen = allCombos;
  if (allCombos.length > budget) {
    const rng = new Rng((options.searchSeed ?? 2026) >>> 0);
    const pool = [...allCombos];
    chosen = [];
    for (let i = 0; i < budget && pool.length > 0; i += 1) {
      const idx = rng.range(0, pool.length - 1);
      chosen.push(pool.splice(idx, 1)[0]!);
    }
  }

  const candidates: ExperimentCandidate[] = chosen.map((overrides, idx) => ({
    id: `cand-${idx + 1}`,
    overrides,
  }));
  const compared = runPairedComparison({ ...options, candidates });
  const feasible = compared.candidates.filter((c) => c.constraintsPassed);
  const paretoFront =
    options.objectives.length === 0
      ? feasible
      : feasible.filter(
          (cand) => !feasible.some((other) => other !== cand && dominates(other, cand, options.objectives)),
        );

  return {
    gameVersion: options.gameVersion,
    contentVersion: options.contentVersion,
    evaluatedCount: compared.candidates.length,
    feasibleCount: feasible.length,
    rejectedCount: compared.candidates.length - feasible.length,
    base: compared.base,
    feasible,
    paretoFront,
  };
}
