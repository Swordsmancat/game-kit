/**
 * Pure Balance Lab types shared across comparison, sweep, search, and analyzers.
 * ZERO DOM / ZERO Node I/O.
 */
import type { Rng } from '@game-kit/core';
import type { InfeasibilityDiagnosis } from './diagnosis';

export type BalanceParamValue = number | string | boolean;
export type ConstraintOp = 'equals' | 'notEquals' | 'gte' | 'lte' | 'gt' | 'lt';
export type RunOutcome = 'completed' | 'early_stopped' | 'timed_out' | 'invalid';

export interface ExperimentConstraint {
  readonly metric: string;
  readonly op: ConstraintOp;
  readonly value: number;
  /** Omit to pool all selected policies. invalidStateCount is global and accepts no qualifiers. */
  readonly policy?: string;
  readonly stat?: 'mean' | 'p50' | 'p95';
  /** Minimum applicable runs divided by all runs in scope, inclusive (default 0). */
  readonly minCoverage?: number;
  /** Minimum applicable runs in scope, inclusive (default 1). */
  readonly minSamples?: number;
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
  /** When true, timed-out / non-completed runs are excluded (`null`) from this metric. */
  readonly requireCompleted?: boolean;
  /** Return `null` when this run is not applicable (excluded from mean, counted in uncovered). */
  readonly extract: (
    finalState: TState,
    stepsExecuted: number,
    history: readonly TState[],
    outcome?: RunOutcome,
  ) => number | null;
}

export interface EpisodeOptions<TState, TAction> {
  readonly baseOverrides?: Readonly<Record<string, BalanceParamValue>>;
  readonly maxStepsPerRun: number;
  readonly createInitialState: (
    seed: number,
    overrides: Readonly<Record<string, BalanceParamValue>>,
  ) => TState;
  readonly applyAction: (
    state: TState,
    action: TAction,
    overrides: Readonly<Record<string, BalanceParamValue>>,
  ) => TState;
  /** Returns true when state has naturally reached a terminal state (e.g. settled / victory / defeat). */
  readonly isTerminal?: (state: TState) => boolean;
  readonly detectAnomaly?: (state: TState, stepIndex: number) => string | null;
  /**
   * Shares deterministic episodes between analyzers that replay the same policy, seed and overrides.
   * Scope one cache to one set of episode options (same rules, step cap and policies).
   */
  readonly episodeCache?: Map<string, unknown>;
  /** An independent policy stream can be paired by trial number without revealing the scenario seed. */
  readonly policySeed?: (scenarioSeed: number) => number;
}

export interface BalanceRunOptions<TState, TAction> extends EpisodeOptions<TState, TAction> {
  readonly policies: readonly BalancePolicy<TState, TAction>[];
  readonly seeds: readonly number[];
}

export interface BalanceExperimentOptions<TState, TAction, TCheckpoint = unknown>
  extends BalanceRunOptions<TState, TAction> {
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly candidates: readonly ExperimentCandidate[];
  readonly metrics: readonly BalanceMetricSpec<TState>[];
  readonly constraints?: readonly ExperimentConstraint[];
  /** Optional full cross-parameter validator for merged candidate overrides; returns error messages if invalid. */
  readonly validateOverrides?: (
    merged: Readonly<Record<string, BalanceParamValue>>,
  ) => readonly string[];
  readonly extractCheckpoint?: (state: TState) => TCheckpoint;
}

export interface BalanceMetricSummary {
  readonly count: number;
  readonly min: number | null;
  readonly max: number | null;
  readonly mean: number | null;
  readonly p50: number | null;
  readonly p95: number | null;
}

export interface BalanceMetricDistribution {
  readonly stats: BalanceMetricSummary;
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
  readonly earlyStoppedRuns: number;
  readonly timedOutRuns: number;
  readonly invalidStateCount: number;
  readonly metrics: Readonly<Record<string, BalanceMetricDistribution>>;
  readonly representativeSeed: number | null;
  readonly firstAnomaly: BalanceAnomalyEvidence<TAction, TCheckpoint> | null;
}

export interface PairedMetricDelta {
  readonly metric: string;
  readonly pairedCount: number;
  readonly baseMean: number | null;
  readonly candidateMean: number | null;
  readonly meanDelta: number | null;
  readonly p50Delta: number | null;
  readonly p95Delta: number | null;
  readonly improvedCount: number;
  readonly regressedCount: number;
  readonly uncovered: boolean;
}

export interface ConstraintEvaluation {
  readonly constraint: ExperimentConstraint;
  readonly actual: number | null;
  /** Evidence for a qualified constraint, including when the requested threshold was not met. */
  readonly coverage?: { readonly applicableRuns: number; readonly totalRuns: number };
  readonly status: 'pass' | 'fail' | 'uncovered';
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

/** All policies must have a valid observation on a seed for it to enter this comparison. */
export interface MatchedPolicyMetric {
  readonly higherIsBetter: boolean;
  readonly pairedCount: number;
  readonly policyMeans: Readonly<Record<string, number | null>>;
  /** Number of matched seeds on which this policy was worse than the best policy. */
  readonly lossesByPolicy: Readonly<Record<string, number>>;
}

export interface PairedComparisonReport<TAction, TCheckpoint = unknown> {
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly seeds: readonly number[];
  readonly policies: readonly string[];
  readonly matchedBaseMetrics: Readonly<Record<string, MatchedPolicyMetric>>;
  readonly base: CandidateComparisonResult<TAction, TCheckpoint>;
  readonly candidates: readonly CandidateComparisonResult<TAction, TCheckpoint>[];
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

export interface SearchDimension {
  readonly param: string;
  readonly values: readonly BalanceParamValue[];
}

export interface SearchObjective {
  readonly metric: string;
  readonly direction: 'max' | 'min';
}

export interface RejectedSearchCandidate {
  readonly id: string;
  readonly overrides: Readonly<Record<string, BalanceParamValue>>;
  readonly reasons: readonly string[];
}

export interface ConstrainedSearchOptions<TState, TAction, TCheckpoint = unknown>
  extends Omit<BalanceExperimentOptions<TState, TAction, TCheckpoint>, 'candidates'> {
  readonly space: readonly SearchDimension[];
  readonly objectives: readonly SearchObjective[];
  readonly budget: number;
  readonly searchSeed?: number;
}

export interface ConstrainedSearchReport<TAction, TCheckpoint = unknown> {
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly evaluatedCount: number;
  readonly feasibleCount: number;
  readonly rejectedCount: number;
  readonly rejectedInvalid: readonly RejectedSearchCandidate[];
  readonly base: CandidateComparisonResult<TAction, TCheckpoint>;
  readonly feasible: readonly CandidateComparisonResult<TAction, TCheckpoint>[];
  readonly paretoFront: readonly CandidateComparisonResult<TAction, TCheckpoint>[];
  readonly infeasibilityDiagnosis: InfeasibilityDiagnosis | null;
}
