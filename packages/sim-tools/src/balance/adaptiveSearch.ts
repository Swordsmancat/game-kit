/**
 * Pure zero-dependency adaptive search optimizer for high-dimensional/continuous spaces
 * (ZERO DOM, ZERO Node I/O).
 *
 * Uses stratified Latin Hypercube exploration followed by iterative evolutionary/coordinate
 * local refinement around the lowest-violation / highest-objective elite candidates.
 */
import { Rng } from '@game-kit/core';
import { evaluateCandidate } from './comparison';
import { buildInfeasibilityDiagnosis, computeConstraintViolation } from './diagnosis';
import { dominates } from './search';
import type {
  BalanceParamValue,
  CandidateComparisonResult,
  ConstrainedSearchOptions,
  ConstrainedSearchReport,
  RejectedSearchCandidate,
  SearchDimension,
  SearchObjective,
} from './types';

function hasAllObjectivesCovered<TAction, TCheckpoint>(
  cand: CandidateComparisonResult<TAction, TCheckpoint>,
  objectives: readonly SearchObjective[],
): boolean {
  for (const obj of objectives) {
    const dist = cand.overallMetrics[obj.metric];
    if (!dist || dist.uncovered || dist.stats.mean === null) return false;
  }
  return true;
}

function scoreCandidate<TAction, TCheckpoint>(
  cand: CandidateComparisonResult<TAction, TCheckpoint>,
  objectives: readonly SearchObjective[],
): { readonly feasible: boolean; readonly violation: number; readonly objectiveScore: number } {
  let violation = 0;
  for (const ev of cand.constraints) {
    const v = computeConstraintViolation(ev);
    violation += v === null ? 1e6 : v;
  }
  let objectiveScore = 0;
  for (const obj of objectives) {
    const mean = cand.overallMetrics[obj.metric]?.stats.mean;
    if (typeof mean === 'number' && Number.isFinite(mean)) {
      objectiveScore += obj.direction === 'max' ? mean : -mean;
    } else {
      objectiveScore -= 1e6;
    }
  }
  return { feasible: cand.constraintsPassed, violation, objectiveScore };
}

function compareRanked<TAction, TCheckpoint>(
  a: CandidateComparisonResult<TAction, TCheckpoint>,
  b: CandidateComparisonResult<TAction, TCheckpoint>,
  objectives: readonly SearchObjective[],
): number {
  const sa = scoreCandidate(a, objectives);
  const sb = scoreCandidate(b, objectives);
  if (sa.feasible !== sb.feasible) return sa.feasible ? -1 : 1;
  if (!sa.feasible) return sa.violation - sb.violation;
  return sb.objectiveScore - sa.objectiveScore;
}

function comboKey(space: readonly SearchDimension[], combo: Readonly<Record<string, BalanceParamValue>>): string {
  return space.map((dim) => `${dim.param}=${String(combo[dim.param])}`).join('|');
}

function buildLatinHypercube(
  space: readonly SearchDimension[],
  count: number,
  rng: Rng,
): Array<Record<string, BalanceParamValue>> {
  const columns: Array<BalanceParamValue[]> = space.map((dim) => {
    const n = dim.values.length;
    const picks: BalanceParamValue[] = [];
    for (let i = 0; i < count; i += 1) {
      const stratumIdx = Math.min(n - 1, Math.floor(((i + rng.nextU32() / 0x1_0000_0000) / count) * n));
      picks.push(dim.values[stratumIdx]!);
    }
    // Fisher-Yates shuffle
    for (let i = picks.length - 1; i > 0; i -= 1) {
      const j = rng.int(i + 1);
      const tmp = picks[i]!;
      picks[i] = picks[j]!;
      picks[j] = tmp;
    }
    return picks;
  });
  const combos: Array<Record<string, BalanceParamValue>> = [];
  for (let i = 0; i < count; i += 1) {
    const combo: Record<string, BalanceParamValue> = Object.create(null);
    for (let d = 0; d < space.length; d += 1) {
      combo[space[d]!.param] = columns[d]![i]!;
    }
    combos.push(combo);
  }
  return combos;
}

function mutateAround(
  space: readonly SearchDimension[],
  parent: Readonly<Record<string, BalanceParamValue>>,
  radiusRatio: number,
  rng: Rng,
): Record<string, BalanceParamValue> {
  const child: Record<string, BalanceParamValue> = Object.create(null);
  const dimsToMutate = Math.max(1, Math.min(space.length, 1 + rng.int(Math.min(3, space.length))));
  const chosen = new Set<number>();
  while (chosen.size < dimsToMutate) chosen.add(rng.int(space.length));

  for (let d = 0; d < space.length; d += 1) {
    const dim = space[d]!;
    const current = parent[dim.param]!;
    if (!chosen.has(d) || dim.values.length <= 1) {
      child[dim.param] = current;
      continue;
    }
    const curIdx = Math.max(0, dim.values.indexOf(current));
    const maxStep = Math.max(1, Math.round(radiusRatio * (dim.values.length - 1)));
    const delta = rng.range(-maxStep, maxStep);
    const nextIdx = Math.min(dim.values.length - 1, Math.max(0, curIdx + (delta === 0 ? (curIdx > 0 ? -1 : 1) : delta)));
    child[dim.param] = dim.values[nextIdx]!;
  }
  return child;
}

export function runAdaptiveSearch<TState, TAction, TCheckpoint = unknown>(
  options: ConstrainedSearchOptions<TState, TAction, TCheckpoint>,
): ConstrainedSearchReport<TAction, TCheckpoint> {
  const { budget } = options;
  if (!Number.isSafeInteger(budget) || budget <= 0) throw new RangeError('Expected a positive search budget');
  const baseOverrides = options.baseOverrides ?? {};
  const rng = new Rng(options.searchSeed ?? 2026);
  const baseEval = evaluateCandidate('base', baseOverrides, { ...options, candidates: [] }, null);

  const evaluated: CandidateComparisonResult<TAction, TCheckpoint>[] = [];
  const rejectedInvalid: RejectedSearchCandidate[] = [];
  const seen = new Set<string>();
  let seq = 0;

  const tryEvaluate = (overrides: Record<string, BalanceParamValue>): boolean => {
    const key = comboKey(options.space, overrides);
    if (seen.has(key)) return false;
    seen.add(key);
    const id = `adapt-${++seq}`;
    const merged = { ...baseOverrides, ...overrides };
    if (options.validateOverrides) {
      const reasons = options.validateOverrides(merged);
      if (reasons.length > 0) {
        rejectedInvalid.push({ id, overrides, reasons });
        return true;
      }
    }
    const res = evaluateCandidate(id, merged, { ...options, candidates: [] }, baseEval.rawTable).result;
    evaluated.push(res);
    return true;
  };

  // Phase 1: Latin Hypercube global exploration (~40% of budget, at least 1)
  const initBudget = Math.max(1, Math.min(budget, Math.ceil(budget * 0.4)));
  for (const combo of buildLatinHypercube(options.space, initBudget, rng)) {
    if (evaluated.length + rejectedInvalid.length >= budget) break;
    tryEvaluate(combo);
  }

  // Phase 2: Iterative local refinement around elite candidates with decaying radius
  let attempts = 0;
  const maxAttempts = budget * 8;
  while (evaluated.length + rejectedInvalid.length < budget && attempts < maxAttempts) {
    attempts += 1;
    const progress = (evaluated.length + rejectedInvalid.length) / budget;
    const radius = Math.max(0.15, 0.65 * (1 - progress));
    let candidate: Record<string, BalanceParamValue>;
    if (evaluated.length > 0) {
      const ranked = [...evaluated].sort((a, b) => compareRanked(a, b, options.objectives));
      const elitePool = ranked.slice(0, Math.max(1, Math.min(4, Math.ceil(ranked.length * 0.25))));
      const parent = rng.pick(elitePool);
      candidate = mutateAround(options.space, parent.overrides, radius, rng);
    } else {
      candidate = buildLatinHypercube(options.space, 1, rng)[0]!;
    }
    tryEvaluate(candidate);
  }

  const feasible = evaluated.filter((c) => c.constraintsPassed);
  const coveredFeasible =
    options.objectives.length === 0
      ? feasible
      : feasible.filter((c) => hasAllObjectivesCovered(c, options.objectives));
  const paretoFront =
    options.objectives.length === 0
      ? feasible
      : coveredFeasible.filter(
          (cand) => !coveredFeasible.some((other) => other !== cand && dominates(other, cand, options.objectives)),
        );

  const infeasibilityDiagnosis =
    feasible.length === 0
      ? buildInfeasibilityDiagnosis(
          evaluated,
          options.space,
          options.constraints ?? [],
          options.policies.map((p) => p.id),
          options.objectives[0]?.metric ?? options.metrics[0]?.id,
        )
      : null;

  return {
    gameVersion: options.gameVersion,
    contentVersion: options.contentVersion,
    evaluatedCount: evaluated.length,
    feasibleCount: feasible.length,
    rejectedCount: rejectedInvalid.length + (evaluated.length - feasible.length),
    rejectedInvalid,
    base: baseEval.result,
    feasible,
    paretoFront,
    infeasibilityDiagnosis,
  };
}
