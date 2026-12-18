/**
 * Budgeted constrained candidate search with lazy/seeded sampling (no Cartesian blowup),
 * full cross-parameter validation, and uncovered-safe Pareto dominance.
 */
import { Rng } from '@game-kit/core';
import { runPairedComparison } from './comparison';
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
  if (!hasAllObjectivesCovered(a, objectives)) return false;
  let strictlyBetterInOne = false;
  for (const obj of objectives) {
    const va = a.overallMetrics[obj.metric]?.stats.mean ?? null;
    const vb = b.overallMetrics[obj.metric]?.stats.mean ?? null;
    if (va === null) return false;
    if (vb === null) {
      strictlyBetterInOne = true;
      continue;
    }
    const better = obj.direction === 'max' ? va > vb : va < vb;
    const worse = obj.direction === 'max' ? va < vb : va > vb;
    if (worse) return false;
    if (better) strictlyBetterInOne = true;
  }
  return strictlyBetterInOne;
}

function canonicalOverrideKey(overrides: Readonly<Record<string, BalanceParamValue>>): string {
  const keys = Object.keys(overrides).sort((a, b) => a.localeCompare(b));
  return JSON.stringify(keys.map((k) => [k, overrides[k]]));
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
  if (space.length === 0) {
    yield {};
    return;
  }
  const indices = new Array<number>(space.length).fill(0);
  while (true) {
    const combo: Record<string, BalanceParamValue> = {};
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

function sampleCombinations(
  space: readonly SearchDimension[],
  budget: number,
  searchSeed: number,
): Array<Record<string, BalanceParamValue>> {
  if (space.length === 0 || space.some((d) => d.values.length === 0)) return [];
  const totalSize = computeGridSize(space);
  const chosen: Array<Record<string, BalanceParamValue>> = [];

  if (totalSize <= BigInt(budget) && totalSize <= 4096n) {
    for (const combo of iterateGridLazily(space)) {
      chosen.push(combo);
      if (chosen.length >= budget) break;
    }
    return chosen;
  }

  const rng = new Rng(searchSeed >>> 0);
  const seen = new Set<string>();
  const maxAttempts = Math.max(budget * 20, 200);
  for (let attempt = 0; attempt < maxAttempts && chosen.length < budget; attempt += 1) {
    const combo: Record<string, BalanceParamValue> = {};
    for (const dim of space) {
      const idx = rng.range(0, dim.values.length - 1);
      combo[dim.param] = dim.values[idx]!;
    }
    const key = canonicalOverrideKey(combo);
    if (seen.has(key)) continue;
    seen.add(key);
    chosen.push(combo);
  }
  return chosen;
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
  const budget = Math.max(1, Math.floor(options.budget));
  const baseOverrides = options.baseOverrides ?? {};
  const rawCombos = sampleCombinations(options.space, budget, options.searchSeed ?? 2026);

  const validCandidates: ExperimentCandidate[] = [];
  const rejectedInvalid: RejectedSearchCandidate[] = [];

  rawCombos.forEach((overrides, idx) => {
    const id = `cand-${idx + 1}`;
    if (options.validateOverrides) {
      const merged = { ...baseOverrides, ...overrides };
      const reasons = options.validateOverrides(merged);
      if (reasons.length > 0) {
        rejectedInvalid.push({ id, overrides, reasons });
        return;
      }
    }
    validCandidates.push({ id, overrides });
  });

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
  };
}
