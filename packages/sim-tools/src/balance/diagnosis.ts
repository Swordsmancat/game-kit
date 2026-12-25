/**
 * Pure infeasibility attribution diagnosis for constrained parameter search (ZERO DOM, ZERO Node I/O).
 * Reuses already-evaluated search candidates (zero extra simulations) to compute:
 * 1. Constraint violation rate ranking
 * 2. Parameter-vs-violation Spearman rank correlations (detects structural deadlocks)
 * 3. Constraint conflict pairs (strong negative correlation where improving A worsens B)
 * 4. Search-domain min/max boundary saturation among best candidates
 */
import type {
  CandidateComparisonResult,
  ConstraintEvaluation,
  ExperimentConstraint,
  SearchDimension,
} from './types';

export interface ConstraintViolationStats {
  readonly constraintKey: string;
  readonly constraint: ExperimentConstraint;
  readonly violationCount: number;
  readonly uncoveredCount: number;
  readonly evaluatedCount: number;
  readonly violationRate: number;
  readonly meanViolation: number | null;
  readonly structuralDeadlockSuspected: boolean;
}

export interface ParameterViolationCorrelation {
  readonly param: string;
  readonly constraintKey: string;
  readonly spearmanCorrelation: number | null;
  readonly samples: number;
}

export interface ConstraintConflictPair {
  readonly constraintA: string;
  readonly constraintB: string;
  readonly spearmanCorrelation: number;
  readonly samples: number;
  readonly summary: string;
}

export interface BoundaryHitSummary {
  readonly param: string;
  readonly minVal: number;
  readonly maxVal: number;
  readonly topCandidateCount: number;
  readonly atMinRatio: number;
  readonly atMaxRatio: number;
}

export interface InfeasibilityDiagnosis {
  readonly evaluatedCount: number;
  readonly feasibleCount: number;
  readonly constraintRanking: readonly ConstraintViolationStats[];
  readonly parameterCorrelations: readonly ParameterViolationCorrelation[];
  readonly conflictPairs: readonly ConstraintConflictPair[];
  readonly boundaryHits: readonly BoundaryHitSummary[];
  readonly dominantPolicyAcrossCandidates: { readonly policyId: string; readonly leadRatio: number } | null;
  readonly summary: string;
}

/** Keep legacy keys readable while distinguishing policy, quantile and evidence requirements. */
export function formatConstraintKey(c: ExperimentConstraint): string {
  let key = `${c.metric} ${c.op} ${c.value}`;
  if (c.policy !== undefined) key += ` policy=${JSON.stringify(c.policy)}`;
  if (c.stat !== undefined && c.stat !== 'mean') key += ` stat=${c.stat}`;
  if (c.minCoverage !== undefined && c.minCoverage !== 0) key += ` minCoverage=${c.minCoverage}`;
  if (c.minSamples !== undefined && c.minSamples !== 1) key += ` minSamples=${c.minSamples}`;
  return key;
}

/** Signed non-negative violation magnitude (0 when passed, null when uncovered). */
export function computeConstraintViolation(ev: ConstraintEvaluation): number | null {
  if (ev.status === 'uncovered' || ev.actual === null) return null;
  if (ev.passed) return 0;
  const { op, value } = ev.constraint;
  const actual = ev.actual;
  switch (op) {
    case 'lte':
    case 'lt':
      return Math.max(0, actual - value);
    case 'gte':
    case 'gt':
      return Math.max(0, value - actual);
    case 'equals':
      return Math.abs(actual - value);
    case 'notEquals':
      return 1;
  }
}

function averageRanks(values: readonly number[]): number[] {
  const indexed = values.map((value, idx) => ({ value, idx })).sort((a, b) => a.value - b.value);
  const ranks = new Array<number>(values.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1]!.value === indexed[i]!.value) j += 1;
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k += 1) ranks[indexed[k]!.idx] = avgRank;
    i = j + 1;
  }
  return ranks;
}

export function spearmanCorrelation(xs: readonly number[], ys: readonly number[]): number | null {
  if (xs.length < 3 || xs.length !== ys.length) return null;
  if (xs.every((x) => x === xs[0]) || ys.every((y) => y === ys[0])) return null;
  const rx = averageRanks(xs);
  const ry = averageRanks(ys);
  const meanX = rx.reduce((a, b) => a + b, 0) / rx.length;
  const meanY = ry.reduce((a, b) => a + b, 0) / ry.length;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < rx.length; i += 1) {
    const dx = rx[i]! - meanX;
    const dy = ry[i]! - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  if (denX === 0 || denY === 0) return null;
  const rho = num / Math.sqrt(denX * denY);
  return Number.isFinite(rho) ? Math.max(-1, Math.min(1, rho)) : null;
}

export function buildInfeasibilityDiagnosis<TAction, TCheckpoint>(
  candidates: readonly CandidateComparisonResult<TAction, TCheckpoint>[],
  space: readonly SearchDimension[],
  constraints: readonly ExperimentConstraint[],
  policies: readonly string[],
  primaryMetric?: string,
): InfeasibilityDiagnosis | null {
  if (candidates.length === 0 || constraints.length === 0) return null;
  const feasibleCount = candidates.filter((c) => c.constraintsPassed).length;
  if (feasibleCount > 0) return null;

  const constraintKeys = constraints.map(formatConstraintKey);
  const violationMatrix: Array<Array<number | null>> = constraints.map((_, ci) =>
    candidates.map((cand) => {
      const ev = cand.constraints[ci];
      return ev ? computeConstraintViolation(ev) : null;
    }),
  );

  const numericDims = space
    .map((dim) => {
      const nums = dim.values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      if (nums.length !== dim.values.length || nums.length < 2) return null;
      return { param: dim.param, minVal: Math.min(...nums), maxVal: Math.max(...nums) };
    })
    .filter((d): d is { param: string; minVal: number; maxVal: number } => d !== null);

  const parameterCorrelations: ParameterViolationCorrelation[] = [];
  const constraintRanking: ConstraintViolationStats[] = [];

  for (let ci = 0; ci < constraints.length; ci += 1) {
    const c = constraints[ci]!;
    const key = constraintKeys[ci]!;
    const row = violationMatrix[ci]!;
    let violationCount = 0;
    let uncoveredCount = 0;
    let sumViolation = 0;
    let finiteCount = 0;
    for (let i = 0; i < candidates.length; i += 1) {
      const ev = candidates[i]!.constraints[ci];
      const v = row[i]!;
      if (!ev || ev.status === 'uncovered' || v === null) {
        uncoveredCount += 1;
      } else {
        finiteCount += 1;
        sumViolation += v;
        if (!ev.passed) violationCount += 1;
      }
    }
    let maxAbsRho = 0;
    for (const dim of numericDims) {
      const xs: number[] = [];
      const ys: number[] = [];
      for (let i = 0; i < candidates.length; i += 1) {
        const raw = candidates[i]!.overrides[dim.param];
        const v = row[i]!;
        if (typeof raw === 'number' && Number.isFinite(raw) && v !== null) {
          xs.push(raw);
          ys.push(v);
        }
      }
      const rho = spearmanCorrelation(xs, ys);
      if (rho !== null && Math.abs(rho) > maxAbsRho) maxAbsRho = Math.abs(rho);
      parameterCorrelations.push({ param: dim.param, constraintKey: key, spearmanCorrelation: rho, samples: xs.length });
    }
    constraintRanking.push({
      constraintKey: key,
      constraint: c,
      violationCount,
      uncoveredCount,
      evaluatedCount: candidates.length,
      violationRate: (violationCount + uncoveredCount) / candidates.length,
      meanViolation: finiteCount > 0 ? sumViolation / finiteCount : null,
      structuralDeadlockSuspected: violationCount > 0 && numericDims.length > 0 && maxAbsRho < 0.15,
    });
  }
  constraintRanking.sort((a, b) => b.violationRate - a.violationRate || a.constraintKey.localeCompare(b.constraintKey));

  const conflictPairs: ConstraintConflictPair[] = [];
  for (let a = 0; a < constraints.length; a += 1) {
    for (let b = a + 1; b < constraints.length; b += 1) {
      const xs: number[] = [];
      const ys: number[] = [];
      for (let i = 0; i < candidates.length; i += 1) {
        const va = violationMatrix[a]![i]!;
        const vb = violationMatrix[b]![i]!;
        if (va !== null && vb !== null) {
          xs.push(va);
          ys.push(vb);
        }
      }
      const rho = spearmanCorrelation(xs, ys);
      if (rho !== null && rho <= -0.4) {
        conflictPairs.push({
          constraintA: constraintKeys[a]!,
          constraintB: constraintKeys[b]!,
          spearmanCorrelation: rho,
          samples: xs.length,
          summary: `Improving "${constraintKeys[a]}" tends to worsen "${constraintKeys[b]}" (Spearman r=${rho.toFixed(2)}, n=${xs.length}).`,
        });
      }
    }
  }
  conflictPairs.sort((a, b) => a.spearmanCorrelation - b.spearmanCorrelation);

  // Rank candidates by total violation score to inspect boundary saturation among best attempts.
  const scored = candidates.map((cand, idx) => {
    let score = 0;
    for (let ci = 0; ci < constraints.length; ci += 1) {
      const v = violationMatrix[ci]?.[idx] ?? null;
      score += v === null ? 1e6 : v;
    }
    return { cand, score };
  }).sort((a, b) => a.score - b.score);
  const topCount = Math.max(1, Math.ceil(scored.length * 0.25));
  const topCands = scored.slice(0, topCount).map((s) => s.cand);

  const boundaryHits: BoundaryHitSummary[] = numericDims.map((dim) => {
    let atMin = 0;
    let atMax = 0;
    for (const cand of topCands) {
      const val = cand.overrides[dim.param];
      if (val === dim.minVal) atMin += 1;
      if (val === dim.maxVal) atMax += 1;
    }
    return {
      param: dim.param,
      minVal: dim.minVal,
      maxVal: dim.maxVal,
      topCandidateCount: topCount,
      atMinRatio: atMin / topCount,
      atMaxRatio: atMax / topCount,
    };
  });

  let dominantPolicyAcrossCandidates: { readonly policyId: string; readonly leadRatio: number } | null = null;
  if (policies.length >= 2 && primaryMetric) {
    const leadCounts = new Map<string, number>();
    let counted = 0;
    for (const cand of candidates) {
      let bestPolicy: string | null = null;
      let bestVal = -Infinity;
      for (const pid of policies) {
        const mean = cand.byPolicy[pid]?.metrics[primaryMetric]?.stats.mean;
        if (typeof mean === 'number' && mean > bestVal) {
          bestVal = mean;
          bestPolicy = pid;
        }
      }
      if (bestPolicy) {
        counted += 1;
        leadCounts.set(bestPolicy, (leadCounts.get(bestPolicy) ?? 0) + 1);
      }
    }
    if (counted > 0) {
      for (const [policyId, count] of leadCounts) {
        const ratio = count / counted;
        if (ratio >= 0.8) {
          dominantPolicyAcrossCandidates = { policyId, leadRatio: ratio };
          break;
        }
      }
    }
  }

  const topBottleneck = constraintRanking[0]!;
  const parts = [
    `0/${candidates.length} feasible; primary bottleneck "${topBottleneck.constraintKey}" (${(topBottleneck.violationRate * 100).toFixed(0)}% failed).`,
  ];
  if (topBottleneck.structuralDeadlockSuspected) {
    parts.push('No searched parameter correlates strongly with this violation (structural mechanic bottleneck suspected).');
  }
  if (conflictPairs.length > 0) {
    parts.push(`Detected ${conflictPairs.length} constraint conflict pair(s): ${conflictPairs[0]!.constraintA} vs ${conflictPairs[0]!.constraintB} (r=${conflictPairs[0]!.spearmanCorrelation.toFixed(2)}).`);
  }
  return {
    evaluatedCount: candidates.length,
    feasibleCount,
    constraintRanking,
    parameterCorrelations,
    conflictPairs,
    boundaryHits,
    dominantPolicyAcrossCandidates,
    summary: parts.join(' '),
  };
}
