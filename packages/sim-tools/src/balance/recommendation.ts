import { runAdaptiveSearch } from './adaptiveSearch';
import { evaluateCandidate, runPairedComparison } from './comparison';
import { runConstrainedSearch } from './search';
import type {
  BalanceParamValue, CandidateComparisonResult, ConstrainedSearchOptions, ExperimentConstraint,
} from './types';

type Params = Readonly<Record<string, BalanceParamValue>>;

export interface RecommendationOptions<S, A, C = unknown> extends ConstrainedSearchOptions<S, A, C> {
  /** Include the resolved defaults of every adjustable parameter. */
  readonly baseOverrides: Params;
  readonly constraints: readonly ExperimentConstraint[];
  readonly holdoutSeeds: readonly number[];
  readonly strategy?: 'grid' | 'adaptive';
}

/** Never mix units to break ties: prefer fewer changes, then first in deterministic search order. */
function changes(base: Params, values: Params) {
  return Object.keys(values).filter(key => values[key] !== base[key]);
}

/**
 * Repair an observed constraint failure. Only the tuning split participates in selection
 * and rollback probes. The first holdout result is final, including a failed result.
 */
export function runBalanceRecommendation<S, A, C = unknown>(options: RecommendationOptions<S, A, C>) {
  const { holdoutSeeds, strategy, ...tuning } = options;
  const { baseOverrides, constraints, objectives, seeds, space } = tuning;
  const used = new Set<number>();
  for (const split of [seeds, holdoutSeeds]) {
    if (!split.length) throw new RangeError('Both tuning and holdout seeds are required');
    for (const seed of split) {
      if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || used.has(seed)) {
        throw new RangeError(`Expected distinct uint32 tuning and holdout seeds, got ${seed}`);
      }
      used.add(seed);
    }
  }
  if (!space.length || !space.every(dim => Object.hasOwn(baseOverrides, dim.param))) {
    throw new TypeError('Supply a search space and a baseline value for each dimension');
  }
  if (!constraints.some(c => c.metric !== 'invalidStateCount')) throw new TypeError('A gameplay constraint is required');
  const valid: ExperimentConstraint = { metric: 'invalidStateCount', op: 'equals', value: 0 };
  const guards = constraints.some(c => c.metric === valid.metric && c.op === valid.op && c.value === 0)
    ? constraints : [...constraints, valid];
  const search = strategy === 'adaptive' ? runAdaptiveSearch : runConstrainedSearch;
  const result = search({ ...tuning, constraints: guards });
  const { base, paretoFront, evaluatedCount, feasibleCount, rejectedInvalid, infeasibilityDiagnosis } = result;
  const failures = (candidate: CandidateComparisonResult<A, C>) => candidate.constraints.filter(c => !c.passed);
  const problems = failures(base);
  const evidence = {
    gameVersion: result.gameVersion, contentVersion: result.contentVersion,
    tuningSeeds: seeds, strategy: strategy ?? 'grid', evaluatedCount, feasibleCount,
    rejectedInvalid, infeasibilityDiagnosis, base, problems,
    frontier: paretoFront.map(c => ({ id: c.id,
      overrides: Object.fromEntries(changes(baseOverrides, c.overrides).map(key => [key, c.overrides[key]!])),
      objectives: Object.fromEntries(objectives.map(({ metric }) => [metric, c.overallMetrics[metric]!.stats.mean])),
    })),
  };
  const abstain = (status: 'invalid-baseline' | 'insufficient-baseline' | 'baseline-passed' | 'no-candidate' | 'uncovered-objectives') =>
    ({ ...evidence, status, proposal: null, holdout: null } as const);
  if (base.invalidStateCount) return abstain('invalid-baseline');
  if (problems.some(p => p.status === 'uncovered')) return abstain('insufficient-baseline');
  if (!problems.length) return abstain('baseline-passed');
  if (!feasibleCount) return abstain('no-candidate');

  // A partial objective distribution can hide systematically omitted runs.
  const complete = (candidate: CandidateComparisonResult<A, C>) => objectives.every(({ metric }) => {
    const dist = candidate.overallMetrics[metric]!;
    return dist.totalRuns > 0 && dist.applicableRuns === dist.totalRuns && Number.isFinite(dist.stats.mean);
  });
  let chosen: CandidateComparisonResult<A, C> | undefined;
  let changed: string[] = [];
  for (const candidate of paretoFront) {
    if (!complete(candidate)) continue;
    const keys = changes(baseOverrides, candidate.overrides);
    if (!chosen || keys.length < changed.length) {
      chosen = candidate;
      changed = keys;
    }
  }
  if (!chosen) return abstain('uncovered-objectives');
  const selected = chosen;
  const patch = Object.fromEntries(changed.map(key => [key, selected.overrides[key]!])) as Params;
  const rollback = changed.map(param => {
    const from = baseOverrides[param]!;
    const change = { param, from, to: patch[param]! };
    if (changed.length === 1) return { ...change, problems, blocked: [] };
    const reverted = { ...selected.overrides, [param]: from };
    const blocked = tuning.validateOverrides?.(reverted) ?? [];
    if (blocked.length) return { ...change, problems: null, blocked };
    const check = evaluateCandidate(`undo-${param}`, reverted,
      { ...tuning, constraints: guards, candidates: [] }, null);
    return { ...change, problems: failures(check.result), blocked };
  });
  const proposal = { id: selected.id, overrides: patch, rollback,
    constraints: selected.constraints, pairedDeltasByPolicy: selected.pairedDeltasByPolicy };
  const holdout = runPairedComparison({ ...tuning, constraints: guards, seeds: holdoutSeeds,
    candidates: [{ id: proposal.id, overrides: patch }] });
  const replay = holdout.candidates[0]!;
  const status = holdout.base.invalidStateCount || replay.invalidStateCount ? 'invalid-holdout'
    : !complete(replay) || [holdout.base, replay].some(c => c.constraints.some(e => e.status === 'uncovered')) ? 'insufficient-holdout'
    : replay.constraintsPassed ? 'verified' : 'holdout-failed';
  return { ...evidence, status, proposal, holdout } as const;
}
