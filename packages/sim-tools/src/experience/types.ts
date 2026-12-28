/**
 * Pure experiential diagnostic types for @game-kit/sim-tools.
 * Kept DOM-free and Node-free so games, CLI commands, and calibration suites share one contract.
 */

export type ExperienceGateStatus = 'pass' | 'warn' | 'fail' | 'uncovered';

export type ExperienceDefectCode =
  | 'DECORATIVE_RULE'
  | 'INVERSE_INCENTIVE'
  | 'LOW_MECHANIC_CONTRIBUTION'
  | 'UNPRESSURED_CAP_HOARDING'
  | 'BYPASSABLE_CORE'
  | 'SIGNATURE_NEVER_REALIZED'
  | 'SIGNATURE_NO_IMPACT'
  | 'SIGNATURE_TOO_LATE'
  | 'EMPTY_ACTION_LOOP'
  | 'FEEDBACK_DROUGHT'
  | 'DOOMED_TAIL'
  | 'INSUFFICIENT_REACTION_WINDOW'
  | 'TRIVIAL_RUN1_CLEAR'
  | 'SHOP_BUYOUT_COLLAPSE'
  | 'DEAD_RUN_STALL'
  | 'FLAT_PROGRESSION'
  | 'TIMID_CLIMAX_PAYOFF'
  | 'NO_SETUP_PAYOFF_CASCADE'
  | 'LAYOUT_INDIFFERENCE'
  | 'SINGLE_DOMINANT_BUILD'
  | 'OVERFUNDED_ECONOMY'
  | 'UNDERBUILT_STOMP'
  | 'ZERO_PRESSURE_CRUISE'
  | 'LAZY_WIN_EXPLOIT';

export interface ExperienceFinding {
  readonly code: ExperienceDefectCode;
  readonly severity: 'warn' | 'fail';
  readonly message: string;
  readonly evidence: Readonly<Record<string, number | string | boolean | null>>;
}

export interface MechanicRunObservation {
  readonly seed: number;
  readonly won: boolean;
  /** Primary gameplay performance metric (e.g., score, kills, remaining hull, survival time). */
  readonly metric: number;
  /** Output directly attributable to the claimed new/core mechanic (e.g., lightning kills, blast kills). */
  readonly mechanicOutput?: number;
  /** Total output of the same unit across the run (e.g., total kills). */
  readonly totalOutput?: number;
  /** How many times the mechanic was triggered/activated. */
  readonly mechanicTriggers?: number;
  /** How many triggers visibly altered combat/world state (e.g., >=1 kill or state change). */
  readonly mechanicImpactTriggers?: number;
  /** Fraction [0, 1] of active combat/play time spent sitting at max charge/cap without cost. */
  readonly idleAtCapRatio?: number;
  /** Optional fingerprint of terminal/meaningful state for rule-ablation comparison. */
  readonly stateFingerprint?: string;
}

export interface MechanicBypassOptions {
  readonly mechanicId: string;
  readonly normal: readonly MechanicRunObservation[];
  /** Same seeds/inputs with the claimed core rule disabled/removed (checks decorative rules). */
  readonly ablation?: readonly MechanicRunObservation[];
  /** Same seeds played by ignoring the new/core mechanic (e.g., baseline movement/play only). */
  readonly ignore?: readonly MechanicRunObservation[];
  /** Same seeds played by a greedy single-step / myopic strategy (no lookahead/build planning). */
  readonly myopic?: readonly MechanicRunObservation[];
  /** Same seeds played by blind fixed-rhythm / spam inputs. */
  readonly spam?: readonly MechanicRunObservation[];
  /** Same seeds actively avoiding/minimizing the core mechanic (checks inverse incentives). */
  readonly inverted?: readonly MechanicRunObservation[];
  /** If true, bypass strategies only emit `warn` instead of `fail` (e.g., intentional beginner fallback). */
  readonly allowAlternateVictory?: boolean;
  readonly minContributionShare?: number;
  readonly maxIdleAtCapRatio?: number;
  readonly maxBypassWinGap?: number;
  readonly bypassMetricFloor?: number;
  readonly inverseWinMargin?: number;
  readonly inverseMetricMargin?: number;
}

export interface StrategyComparisonSummary {
  readonly strategy: 'ignore' | 'myopic' | 'spam' | 'inverted';
  readonly pairedSeeds: number;
  readonly normalWinRate: number;
  readonly strategyWinRate: number;
  readonly normalMeanMetric: number;
  readonly strategyMeanMetric: number;
  readonly metricRatio: number | null;
  readonly bypassed: boolean;
  readonly inverseIncentive: boolean;
}

export interface MechanicBypassReport {
  readonly mechanicId: string;
  readonly status: ExperienceGateStatus;
  readonly findings: readonly ExperienceFinding[];
  readonly normalRuns: number;
  readonly normalWinRate: number | null;
  readonly meanContributionShare: number | null;
  readonly impactTriggerRate: number | null;
  readonly meanIdleAtCapRatio: number | null;
  readonly ablationDivergenceRate: number | null;
  readonly comparisons: readonly StrategyComparisonSummary[];
}

export type SignatureMomentKind = 'threat' | 'payoff' | 'combo';

export interface SignatureMomentObservation {
  readonly id: string;
  readonly label?: string;
  readonly kind: SignatureMomentKind;
  readonly seed: number;
  readonly runDurationMs: number;
  readonly attempted: boolean;
  readonly completed: boolean;
  /** Elapsed ms until first completed realization; null if never completed in this run. */
  readonly firstCompletedAtMs: number | null;
  /** True when the completed moment measurably altered HP, position, entities, or board state. */
  readonly alteredState: boolean;
  readonly abortReason?: string | null;
}

export interface SignatureMomentsOptions {
  readonly observations: readonly SignatureMomentObservation[];
  readonly minCompletionRate?: number;
  readonly minStateImpactRate?: number;
  readonly maxFirstCompletionRatio?: number;
  readonly maxFirstCompletionMs?: number;
}

export interface SignatureMomentSummary {
  readonly id: string;
  readonly label: string;
  readonly kind: SignatureMomentKind;
  readonly runs: number;
  readonly attemptRate: number;
  readonly completionRate: number;
  readonly stateImpactRate: number | null;
  readonly medianFirstCompletionMs: number | null;
  readonly medianFirstCompletionRatio: number | null;
  readonly abortReasons: Readonly<Record<string, number>>;
  readonly status: ExperienceGateStatus;
}

export interface SignatureMomentsReport {
  readonly status: ExperienceGateStatus;
  readonly findings: readonly ExperienceFinding[];
  readonly moments: readonly SignatureMomentSummary[];
}

export type FeedbackTier =
  | 'input_ack'
  | 'micro_success'
  | 'state_impact'
  | 'power_shift'
  | 'climax';

export interface FeedbackEvent {
  readonly tier: FeedbackTier;
  readonly atMs: number;
  readonly stepIndex?: number;
  readonly magnitude?: number;
}

export interface ReactionWindow {
  readonly id: string;
  readonly cueAtMs: number;
  readonly judgeAtMs: number;
  /** True when the player's eyes must jump/wrap to a new region (e.g., bar wrap to slot 0). */
  readonly gazeJump?: boolean;
}

export interface FeedbackPacingRun {
  readonly seed: number;
  readonly won: boolean | null;
  readonly durationMs: number;
  readonly totalSteps?: number;
  readonly events: readonly FeedbackEvent[];
  /** Proven step index where winning became impossible (only for losing runs with exact proof). */
  readonly firstProvenUnsolvableStep?: number | null;
  /** Proven timestamp in ms where winning became impossible (alternative to step). */
  readonly firstProvenUnsolvableMs?: number | null;
  readonly reactionWindows?: readonly ReactionWindow[];
}

export interface FeedbackPacingOptions {
  readonly runs: readonly FeedbackPacingRun[];
  readonly minActionsForLoopCheck?: number;
  readonly minMicroSuccessesForLoopCheck?: number;
  readonly minImpactPerMicroSuccess?: number;
  readonly maxImpactGapSteps?: number;
  readonly maxImpactGapMs?: number;
  readonly maxImpactGapRatio?: number;
  readonly maxDoomedTailRatio?: number;
  readonly minGazeJumpLeadMs?: number;
  readonly minContinuousLeadMs?: number;
}

export interface FeedbackPacingReport {
  readonly status: ExperienceGateStatus;
  readonly findings: readonly ExperienceFinding[];
  readonly runs: number;
  readonly tierCounts: Readonly<Record<FeedbackTier, number>>;
  readonly impactPerMicroSuccess: number | null;
  readonly maxImpactGapSteps: number | null;
  readonly maxImpactGapMs: number | null;
  readonly maxImpactGapRatio: number | null;
  readonly maxDoomedTailRatio: number | null;
  readonly worstReactionWindow: {
    readonly id: string;
    readonly leadMs: number;
    readonly requiredMs: number;
    readonly gazeJump: boolean;
  } | null;
}

export type ContinuationState = 'exploration' | 'enjoying_result' | 'satisfied_ending' | 'uninterested' | 'unknown' | 'not_asked' | 'not_applicable';

export interface PivotOrPolishInput {
  readonly executionDefects: readonly ExperienceDefectCode[];
  readonly playerUnderstood: boolean;
  readonly playerSucceeded: boolean;
  readonly playerFoundFun: boolean | null;
  /** A negative answer says nothing about the reason for stopping. */
  readonly playerWantsNextIdea?: boolean | null;
  readonly continuationState?: ContinuationState;
  readonly requireExploration?: boolean;
  /** Legacy observations describe the segment under review. */
  readonly feedbackScope?: 'segment' | 'whole_game' | 'not_reached' | 'not_applicable' | 'unknown';
  readonly motionReadable: boolean | null;
}

export interface PivotOrPolishDecision {
  readonly continuation: ContinuationState;
  readonly reportedFun: boolean | null;
  readonly action: 'polish' | 'pivot' | 'advance' | 'needs_playtest';
  readonly forbidMicroTuning: boolean;
  readonly reasons: readonly string[];
}

// ---------------------------------------------------------------------------
// 4. Multi-Run Progression & Incremental Economy Curve (`analyzeProgressionCurve`)
// ---------------------------------------------------------------------------

export interface ProgressionRunStep {
  readonly run: number;
  readonly won: boolean;
  /** Progress metric along the chapter (e.g. survival seconds, wave reached, rooms cleared). */
  readonly progress: number;
  /** Currency earned in this run. */
  readonly earned: number;
  /** Number of upgrades bought/affordable immediately after this run. */
  readonly upgradesBought: number;
  /** Total distinct upgrade nodes/branches unlocked in the tree after this run. */
  readonly unlockedNodes?: number;
}

export interface ProgressionCurveOptions {
  readonly runs: readonly ProgressionRunStep[];
  /** Total distinct upgrade nodes in the tech tree (used to catch 1-run full buyouts). */
  readonly totalTreeNodes?: number;
  /** Default true for incremental/roguelite meta-wall games: Run 1 (0 upgrades) must hit a real wall. */
  readonly requireRun1Wall?: boolean;
  /** Max upgrades a player should be able to buy after Run 1 (default 2). */
  readonly maxRun1Buys?: number;
  /** Max fraction of total tree nodes unlockable/buyable in Run 1 (default 0.65). */
  readonly maxRun1PoolShare?: number;
  /** Whether runs before first breakthrough must not stall with 0 affordable upgrades (default true). */
  readonly forbidDeadStallRuns?: boolean;
  /** Require eventual chapter victory by the end of the simulated campaign (default true). */
  readonly requireEventualClear?: boolean;
}

export interface ProgressionCurveReport {
  readonly status: ExperienceGateStatus;
  readonly findings: readonly ExperienceFinding[];
  readonly totalRuns: number;
  readonly run1Won: boolean | null;
  readonly run1Buys: number | null;
  readonly firstWinRun: number | null;
  readonly deadStallRuns: number;
  readonly progressLiftRatio: number | null;
}

// ---------------------------------------------------------------------------
// 5. Climax Burst & Setup->Payoff Cascade (`analyzeClimaxBurst`)
// ---------------------------------------------------------------------------

export interface ClimaxBurstSample {
  readonly id: string;
  readonly seed: number;
  /** Baseline per-action / per-second output outside the climax moment. */
  readonly baselineOutput: number;
  /** Peak output achieved during the signature climax payoff window (same unit as baseline). */
  readonly climaxOutput: number;
  /** Number of chained targets / domino pops / synergistic steps in this climax payoff. */
  readonly cascadeDepth: number;
  /** Optional: number of setup marks/charges/nodes prepared before triggering climax. */
  readonly setupCount?: number;
}

export interface ClimaxBurstOptions {
  readonly samples: readonly ClimaxBurstSample[];
  /** Reference burst ratio for comparable output windows (default 2.5). */
  readonly minBurstRatio?: number;
  /** Minimum median cascade chain depth required for domino/combo payoffs (default 2). */
  readonly minCascadeDepth?: number;
  /** Optional minimum setup preparation count (default 1 when setupCount is provided). */
  readonly minSetupCount?: number;
  /** Enforce threshold failures as a gate. Defaults to false for diagnostic readouts. */
  readonly required?: boolean | readonly ('burst' | 'cascade' | 'setup')[];
}

export interface ClimaxBurstReport {
  readonly gateStatus: 'pass' | 'fail' | 'uncovered' | null;
  readonly status: ExperienceGateStatus;
  readonly findings: readonly ExperienceFinding[];
  readonly sampleCount: number;
  /** True when threshold findings were enforced as failures. */
  readonly enforced: boolean;
  readonly medianBurstRatio: number | null;
  readonly medianCascadeDepth: number | null;
  readonly medianSetupCount: number | null;
}

// ---------------------------------------------------------------------------
// 6. Build & Spatial Divergence (`analyzeBuildDivergence`)
// ---------------------------------------------------------------------------

export interface BuildArchetypeObservation {
  readonly archetypeId: string;
  /** True for an intentionally sloppy/unplanned/random placement control baseline. */
  readonly isSloppyControl?: boolean;
  readonly seed: number;
  readonly won: boolean;
  readonly metric: number;
}

export interface BuildDivergenceOptions {
  readonly observations: readonly BuildArchetypeObservation[];
  /** Minimum distinct viable intended build archetypes (default 2). */
  readonly minViableBuilds?: number;
  /** Minimum win rate for an intended archetype to count as viable (default 0.5). */
  readonly viableWinRate?: number;
  /** Max sloppyControlMetric / bestIntendedMetric before flagging LAYOUT_INDIFFERENCE (default 0.80). */
  readonly maxSloppyMetricRatio?: number;
  /** Max win-rate gap within which sloppy play is considered indistinguishable from skilled layout (default 0.20). */
  readonly minSloppyWinGap?: number;
}

export interface BuildArchetypeSummary {
  readonly archetypeId: string;
  readonly isSloppyControl: boolean;
  readonly runs: number;
  readonly winRate: number;
  readonly meanMetric: number;
  readonly viable: boolean;
}

export interface BuildDivergenceReport {
  readonly status: ExperienceGateStatus;
  readonly findings: readonly ExperienceFinding[];
  readonly intendedBuilds: readonly BuildArchetypeSummary[];
  readonly sloppyControl: BuildArchetypeSummary | null;
  readonly viableBuildCount: number;
  readonly sloppyToBestMetricRatio: number | null;
}

// ---------------------------------------------------------------------------
// Build transformation diagnostic (`analyzeBuildTransformation`)
// ---------------------------------------------------------------------------

export type BuildTransformationCategory =
  | 'old_action_value_increased'
  | 'old_action_value_decreased'
  | 'old_action_value_reversed'
  | 'action_became_unavailable'
  | 'action_became_available'
  | 'unchanged_action'
  | 'new_action_appeared';

export interface BuildActionObservation {
  readonly actionId: string;
  readonly available: boolean;
  /** A missing value is distinct from an observed value of zero. */
  readonly value?: number | null;
}

export interface BuildTransformationPair {
  readonly seed: number | string;
  readonly controlId: string;
  readonly before?: readonly BuildActionObservation[];
  readonly after?: readonly BuildActionObservation[];
}

export interface BuildTransformationActionSummary {
  readonly seed: number | string;
  readonly controlId: string;
  readonly actionId: string;
  readonly categories: readonly BuildTransformationCategory[];
  readonly beforeAvailable: boolean | null;
  readonly afterAvailable: boolean | null;
  readonly beforeValue: number | null;
  readonly afterValue: number | null;
  readonly delta: number | null;
}

export interface BuildTransformationFinding {
  readonly category: BuildTransformationCategory;
  readonly actionId: string;
  readonly seed: number | string;
  readonly controlId: string;
  readonly message: string;
  readonly evidence: Readonly<Record<string, number | string | boolean | null>>;
}

export interface BuildTransformationReport {
  readonly status: ExperienceGateStatus;
  readonly findings: readonly BuildTransformationFinding[];
  readonly pairs: number;
  readonly comparablePairs: number;
  readonly uncoveredPairs: number;
  readonly actions: readonly BuildTransformationActionSummary[];
  readonly newActions: readonly BuildTransformationActionSummary[];
}

// ---------------------------------------------------------------------------
// 7. Economy Scarcity & Difficulty Tension (`analyzeEconomyTension`)
// ---------------------------------------------------------------------------

export interface EconomyTensionRun {
  readonly seed: number;
  readonly won: boolean;
  /** Total currency/resources earned over the run. */
  readonly totalEarned: number;
  /** Total currency/resources spent/invested over the run. */
  readonly totalSpent: number;
  /** Idle unspent currency left over when the run ends. */
  readonly endUnspent: number;
  /** Fraction [0, 1] of chapter/wave progress reached (1.0 when won). */
  readonly progressRatio?: number;
  /** Lowest survival health/lives ratio [0, 1] experienced during the run. */
  readonly minHealthRatio?: number;
  /** Mean per-wave/encounter threat penetration depth [0, 1] (0 = spawn-camped, 1 = core reached). */
  readonly meanThreatDepth?: number;
}

export interface EconomyTensionOptions {
  /** Winning / engineered intended builds. */
  readonly intendedRuns: readonly EconomyTensionRun[];
  /** Credible casual/underbuilt control (e.g. Lv.1-only / no-upgrades / no-maze central towers). */
  readonly underbuiltControl?: readonly EconomyTensionRun[];
  /** Max allowed idle unspent currency fraction of totalEarned in winning runs (default 0.30). */
  readonly maxEndUnspentRatio?: number;
  /** Max win rate allowed for underbuiltControl before flagging UNDERBUILT_STOMP (default 0.35). */
  readonly maxUnderbuiltWinRate?: number;
  /** Max progress ratio allowed for underbuiltControl when staying healthy (default 0.90). */
  readonly maxUnderbuiltProgress?: number;
  readonly minUnderbuiltHealthForStomp?: number;
  /** Untouched health threshold combined with shallow threat depth for ZERO_PRESSURE_CRUISE (default 0.98). */
  readonly maxUntouchedHealthRatio?: number;
  /** Minimum mean threat penetration depth required if winning runs take zero damage (default 0.48). */
  readonly minMeanThreatDepth?: number;
}

export interface EconomyTensionReport {
  readonly status: ExperienceGateStatus;
  readonly findings: readonly ExperienceFinding[];
  readonly intendedRunCount: number;
  readonly underbuiltRunCount: number;
  readonly meanEndUnspentRatio: number | null;
  readonly meanMinHealthRatio: number | null;
  readonly meanThreatDepth: number | null;
  readonly underbuiltWinRate: number | null;
  readonly underbuiltMeanProgress: number | null;
}

// ---------------------------------------------------------------------------
// 8. Adversarial Lazy-Win Probe (`analyzeLazyWinProbe`)
// ---------------------------------------------------------------------------

export interface LazyStrategyRun {
  /** A strategy started after a real investment cannot demonstrate an opening bypass. */
  readonly start?: 'opening' | 'after_investment' | 'prebuilt';
  readonly strategyId: string;
  readonly seed: number;
  readonly won: boolean;
  /** Fraction [0, 1] of campaign/waves cleared before failing (1.0 if won). */
  readonly progressRatio: number;
  readonly detail?: string;
}

export interface LazyStrategySummary {
  readonly strategyId: string;
  readonly runs: number;
  readonly wins: number;
  readonly winRate: number;
  readonly meanProgress: number;
  readonly exploited: boolean;
}

export interface LazyWinProbeOptions {
  readonly runs: readonly LazyStrategyRun[];
  /** Minimum distinct lazy/minimal-effort strategies required (default 3) to prevent single-strawman controls. */
  readonly minDistinctStrategies?: number;
  /** Max allowed win rate for any single lazy strategy before failing with LAZY_WIN_EXPLOIT (default 0.15). */
  readonly maxAllowedWinRate?: number;
  /** Max allowed mean progress ratio for any lazy strategy before warning (default 0.92). */
  readonly maxAllowedProgress?: number;
}

export interface LazyWinProbeReport {
  readonly laterRuns: readonly LazyStrategyRun[];
  readonly status: ExperienceGateStatus;
  readonly findings: readonly ExperienceFinding[];
  readonly strategyCount: number;
  readonly exploitingStrategies: readonly string[];
  readonly worstLazyWinRate: number;
  readonly worstLazyProgress: number;
  readonly summaries: readonly LazyStrategySummary[];
}
