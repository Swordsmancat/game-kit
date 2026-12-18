/**
 * Budgeted constrained candidate search with lazy/seeded sampling (no Cartesian blowup),
 * full cross-parameter validation, and uncovered-safe Pareto dominance.
 */
import { Rng } from '@game-kit/core';
import { runPairedComparison } from './comparison';
import { buildInfeasibilityDiagnosis } from './diagnosis';
import type {
  BalanceParamValue,
  CandidateComparisonResult,
  ConstrainedSearchOptions,
  ConstrainedSearchReport,
  ExperimentCandidate,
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

/**
 * Strict Pareto dominance: uncovered (`null`) objective values can NEVER dominate.
 */
export function dominates<TAction, TCheckpoint>(
  a: CandidateComparisonResult<TAction, TCheckpoint>,
  b: CandidateComparisonResult<TAction, TCheckpoint>,
  objectives: readonly SearchObjective[],
): boolean {
  let strictlyBetterInOne = false;
  for (const obj of objectives) {
    const left = a.overallMetrics[obj.metric];
    const right = b.overallMetrics[obj.metric];
    if (!left || !right || left.uncovered || right.uncovered) return false;
    const va = left.stats.mean;
    const vb = right.stats.mean;
    if (va === null || vb === null) return false;
    const better = obj.direction === 'max' ? va > vb : va < vb;
    const worse = obj.direction === 'max' ? va < vb : va > vb;
    if (worse) return false;
    if (better) strictlyBetterInOne = true;
  }
  return strictlyBetterInOne;
}

function computeGridSize(space: readonly SearchDimension[]): bigint {
  let total = 1n;
  for (const dim of space) {
    total *= BigInt(dim.values.length);
  }
  return total;
}

function* iterateGridLazily(
  space: readonly SearchDimension[],
): Generator<Record<string, BalanceParamValue>> {
  const indices = new Array<number>(space.length).fill(0);
  while (true) {
    const combo: Record<string, BalanceParamValue> = Object.create(null);
    for (let d = 0; d < space.length; d += 1) {
      const dim = space[d]!;
      combo[dim.param] = dim.values[indices[d]!]!;
    }
    yield combo;

    let pos = space.length - 1;
    while (pos >= 0) {
      indices[pos] = indices[pos]! + 1;
      if (indices[pos]! < space[pos]!.values.length) break;
      indices[pos] = 0;
      pos -= 1;
    }
    if (pos < 0) break;
  }
}

/** Draw an unbiased grid index even when the product exceeds Number.MAX_SAFE_INTEGER. */
function drawIndex(rng: Rng, size: bigint): bigint {
  let range = 1n << 32n;
  while (range < size) range <<= 32n;
  const limit = range - range % size;
  let value: bigint;
  do {
    value = 0n;
    for (let n = range; n > 1n; n >>= 32n) value = (value << 32n) | BigInt(rng.nextU32());
  } while (value >= limit);
  return value % size;
}

function* sampleCombinations(
  space: readonly SearchDimension[],
  budget: number,
  searchSeed: number,
): Generator<Record<string, BalanceParamValue>> {
  if (!space.length || space.some((dim) => !dim.values.length)) return;
  const size = computeGridSize(space);
  if (size <= BigInt(budget)) {
    yield* iterateGridLazily(space);
    return;
  }

  // Floyd's sampling algorithm picks exactly budget distinct indices without building the grid.
  const rng = new Rng(searchSeed);
  const sampled = new Set<bigint>();
  for (let last = size - BigInt(budget); last < size; last += 1n) {
    const pick = drawIndex(rng, last + 1n);
    let index = sampled.has(pick) ? last : pick;
    sampled.add(index);
    const combo: Record<string, BalanceParamValue> = Object.create(null);
    for (let d = space.length - 1; d >= 0; d -= 1) {
      const dim = space[d]!;
      const radix = BigInt(dim.values.length);
      combo[dim.param] = dim.values[Number(index % radix)]!;
      index /= radix;
    }
    yield combo;
  }
}

/**
 * Budgeted constrained candidate search:
 * Lazily enumerates or deterministically samples combinations up to `budget` without
 * materializing huge Cartesian grids, validates every merged combination against
 * cross-parameter rules, filters hard constraints, and returns covered Pareto tradeoffs.
 */
export function runConstrainedSearch<TState, TAction, TCheckpoint = unknown>(
  options: ConstrainedSearchOptions<TState, TAction, TCheckpoint>,
): ConstrainedSearchReport<TAction, TCheckpoint> {
  const { budget } = options;
  if (!Number.isSafeInteger(budget) || budget <= 0) throw new RangeError('Expected a positive search budget');
  const baseOverrides = options.baseOverrides ?? {};
  const rawCombos = sampleCombinations(options.space, budget, options.searchSeed ?? 2026);

  const validCandidates: ExperimentCandidate[] = [];
  const rejectedInvalid: RejectedSearchCandidate[] = [];

  let index = 0;
  for (const overrides of rawCombos) {
    const id = `cand-${++index}`;
    if (options.validateOverrides) {
      const merged = { ...baseOverrides, ...overrides };
      const reasons = options.validateOverrides(merged);
      if (reasons.length > 0) {
        rejectedInvalid.push({ id, overrides, reasons });
        continue;
      }
    }
    validCandidates.push({ id, overrides });
  }

  const compared = runPairedComparison({ ...options, candidates: validCandidates });
  const feasible = compared.candidates.filter((c) => c.constraintsPassed);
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
          compared.candidates,
          options.space,
          options.constraints ?? [],
          compared.policies,
          options.objectives[0]?.metric ?? options.metrics[0]?.id,
        )
      : null;

  return {
    gameVersion: options.gameVersion,
    contentVersion: options.contentVersion,
    evaluatedCount: compared.candidates.length,
    feasibleCount: feasible.length,
    rejectedCount: rejectedInvalid.length + (compared.candidates.length - feasible.length),
    rejectedInvalid,
    base: compared.base,
    feasible,
    paretoFront,
    infeasibilityDiagnosis,
  };
}
