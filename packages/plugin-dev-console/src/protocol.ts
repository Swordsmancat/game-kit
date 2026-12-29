/**
 * Pure protocol definitions, error/exit code mappings, and GameAdapter contract
 * shared by CLI, MCP, and human dev console surfaces.
 * ZERO DOM / ZERO Node I/O.
 */
import type { HostStorageBridge, Rng } from '@game-kit/core';
import type { ProjectContent, SelectorLanguage, SelectorView, SemanticBinding } from '@game-kit/plugin-selector/pure';
import type { ParameterBoundary, ParameterSchema, ParameterValue } from '@game-kit/plugin-tuning/pure';
import type {
  BuildDivergenceOptions,
  ClimaxBurstOptions,
  EconomyMovement,
  EconomyObservation,
  EconomyTensionOptions,
  FeedbackPacingOptions,
  MechanicBypassOptions,
  PlayableGoal,
  ProgressionCurveOptions,
  SignatureMomentsOptions,
} from '@game-kit/sim-tools';

export const CONSOLE_PROTOCOL_VERSION = 1 as const;

export type ConsoleMode = 'headless' | 'replay' | 'visual' | 'full';
export type OriginTag = 'gameplay' | 'synthetic' | 'replay';

/** A level starts from its scenario. Without an intermediate goal, it uses the scenario's terminal win. */
export interface PlayableLevel<TState = unknown> extends PlayableGoal<TState> {
  readonly scenario: string;
  readonly description: string;
  /** `gameplay` marks a normal entry. `synthetic` marks a constructed/demo entry. */
  readonly origin: Extract<OriginTag, 'gameplay' | 'synthetic'>;
}

export type ConsoleErrorCode =
  | 'ASSERTION_FAILED'
  | 'VALIDATION_FAILED'
  | 'INVALID_PLAN'
  | 'INVALID_ACTION'
  | 'INVALID_PATH'
  | 'UNSUPPORTED_CAPABILITY'
  | 'STALE_REVISION'
  | 'REQUEST_CONFLICT'
  | 'VERSION_MISMATCH'
  | 'PARAMETER_VALIDATION_FAILED'
  | 'GAME_NOT_FOUND'
  | 'SCENARIO_NOT_FOUND'
  | 'SESSION_NOT_FOUND'
  | 'SNAPSHOT_NOT_FOUND'
  | 'STEP_LIMIT_EXCEEDED'
  | 'TIME_LIMIT_EXCEEDED'
  | 'CANCELLED'
  | 'INTERNAL_ERROR';

export interface ConsoleError {
  readonly code: ConsoleErrorCode;
  readonly message: string;
  readonly planStep?: number;
  readonly actionIndex?: number;
  readonly path?: string;
  readonly expected?: unknown;
  readonly actual?: unknown;
  readonly details?: unknown;
}

export interface ConsoleResponse<TData = unknown> {
  readonly protocolVersion: typeof CONSOLE_PROTOCOL_VERSION;
  readonly requestId: string;
  readonly ok: boolean;
  readonly session?: string;
  readonly revision?: number;
  readonly data?: TData;
  readonly error?: ConsoleError;
  readonly artifacts?: Readonly<Record<string, string>>;
  readonly truncated?: boolean;
  readonly nextCursor?: string | number | null;
}

/**
 * Standard CLI exit code contract:
 * - 0: success
 * - 1: game assertion or validation check failed
 * - 2: bad arguments, unsupported capability, version/revision/parameter mismatch
 * - 3: runtime error, timeout, or cancellation
 */
export function exitCodeForResponse(response: ConsoleResponse): 0 | 1 | 2 | 3 {
  if (response.ok) return 0;
  const code = response.error?.code;
  if (code === 'ASSERTION_FAILED' || code === 'VALIDATION_FAILED') return 1;
  if (
    code === 'STEP_LIMIT_EXCEEDED' ||
    code === 'TIME_LIMIT_EXCEEDED' ||
    code === 'CANCELLED' ||
    code === 'INTERNAL_ERROR'
  ) {
    return 3;
  }
  return 2;
}

export type AssertionOp = 'equals' | 'notEquals' | 'contains' | 'gte' | 'lte' | 'gt' | 'lt' | 'exists';

export interface PlanAssertion {
  readonly path: string;
  readonly op: AssertionOp;
  readonly value?: unknown;
}

export type PlanStep<TAction = Record<string, unknown>> =
  | { readonly action: TAction }
  | { readonly snapshot: string }
  | { readonly assert: PlanAssertion }
  | { readonly tune: Readonly<Record<string, ParameterValue>> };

export interface ExecutionPlan<TAction = Record<string, unknown>> {
  readonly protocolVersion?: number;
  readonly scenario?: string;
  readonly seed?: number;
  readonly maxSteps?: number;
  readonly timeoutMs?: number;
  readonly overrides?: Readonly<Record<string, ParameterValue>>;
  readonly steps: readonly PlanStep<TAction>[];
}

export interface ActionSpec {
  readonly kind: string;
  readonly semantic?: SemanticBinding;
  readonly description: string;
  readonly example: Readonly<Record<string, unknown>>;
  readonly validate?: (action: Readonly<Record<string, unknown>>) => string | null;
}

export interface ScenarioDefinition<TState = unknown> {
  readonly id: string;
  readonly description: string;
  readonly origin: OriginTag;
  readonly defaultSeed: number;
  readonly createInitialState: (
    seed: number,
    params: Readonly<Record<string, ParameterValue>>,
    storage: HostStorageBridge,
  ) => TState;
}

export interface PolicyDefinition<TState = unknown, TAction = unknown> {
  readonly id: string;
  readonly description: string;
  readonly decideAction: (state: TState, stepIndex: number, rng: Rng) => TAction | null;
}

export interface MetricDefinition<TState = unknown> {
  readonly id: string;
  readonly description: string;
  readonly unit?: string;
  readonly higherIsBetter?: boolean;
  readonly requireCompleted?: boolean;
  readonly extract: (finalState: TState, stepsExecuted: number, history: readonly TState[]) => number | null;
}

export interface AvailableActionEntry {
  readonly kind: string;
  readonly action: Readonly<Record<string, unknown>>;
  readonly label?: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

export interface BlockedActionEntry {
  readonly kind: string;
  readonly action: Readonly<Record<string, unknown>>;
  readonly reason: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

export interface AvailableActionsReport {
  readonly availableActions: readonly AvailableActionEntry[];
  readonly blockedActions: readonly BlockedActionEntry[];
}

export interface DiagnosticCheckResult {
  readonly id: string;
  readonly status: 'pass' | 'fail' | 'uncovered';
  readonly summary: string;
  readonly details?: unknown;
}

export interface DiagnosticDefinition<TState = unknown> {
  readonly id: string;
  readonly description: string;
  readonly run: (state: TState, params: Readonly<Record<string, ParameterValue>>) => DiagnosticCheckResult;
}

export interface CommandDescriptor {
  readonly id: string;
  readonly group: string;
  readonly description: string;
  readonly modes: readonly ConsoleMode[];
  readonly access: 'read' | 'write';
  readonly errorCodes: readonly ConsoleErrorCode[];
  readonly example: Readonly<Record<string, unknown>>;
}

export interface PacingSample {
  /** External crisis/survival pressure (higher = more urgent, e.g. 1 - hp/maxHp or enemy threat). */
  readonly pressure: number | null;
  /** Player output/clearing power/progress velocity at this step (higher = stronger). */
  readonly output: number | null;
  /** Optional: true when a cross-system synergy or combo transformation fired on this step. */
  readonly synergyTriggered?: boolean;
  /** Optional: burst output magnitude on this step (for burst-concentration diagnostics). */
  readonly burstValue?: number | null;
  /** Optional: true when a key draw/shop refresh missed (for P90/P95 bad-luck drought tail). */
  readonly droughtMiss?: boolean;
}

export interface ActionPreviewDelta {
  readonly targetId: string;
  readonly field: string;
  readonly before: number;
  readonly after: number;
  readonly lethal?: boolean;
  readonly tag?: 'positive' | 'negative' | 'risk' | 'synergy';
}

export interface ExperienceProbeBundle {
  /** Optional design targets to measure without treating their thresholds as project commitments. */
  readonly diagnosticOnly?: readonly ('progressionCurve' | 'buildDivergence' | 'economyTension')[];
  readonly mechanicBypass?: readonly MechanicBypassOptions[];
  readonly signatureMoments?: SignatureMomentsOptions;
  readonly feedbackPacing?: FeedbackPacingOptions;
  readonly progressionCurve?: ProgressionCurveOptions;
  readonly climaxBurst?: ClimaxBurstOptions;
  readonly buildDivergence?: BuildDivergenceOptions;
  readonly economyTension?: EconomyTensionOptions;
}

export interface ActionPreview {
  readonly legal: boolean;
  readonly reason?: string;
  readonly deltas: readonly ActionPreviewDelta[];
  readonly chainNodes?: readonly { readonly sourceId: string; readonly targetId: string; readonly label: string }[];
  readonly warnings?: readonly string[];
}

export interface GameAdapter<
  TState = unknown,
  TAction extends { readonly kind: string } = { readonly kind: string },
  TEvent = unknown,
  TCheckpoint = unknown,
> {
  readonly id: string;
  readonly title: string;
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly modes: readonly ConsoleMode[];
  readonly defaultScenario: string;
  /** Offline project authoring, never interpreted as a runtime state write. */
  readonly content?: ProjectContent;
  /** Public project vocabulary. Only a caller requesting a preview needs access to a view. */
  readonly selectors?: SelectorLanguage;
  readonly selectorView?: (state: TState, domain: string, revision: string) => SelectorView<unknown>;
  readonly scenarios: readonly ScenarioDefinition<TState>[];
  /** Omitted means unknown. An explicit empty list declares a game without win goals. */
  readonly playableLevels?: readonly PlayableLevel<TState>[];
  /** Use for continuous or parameterized inputs that cannot be enumerated by listAvailableActions. */
  readonly isLegalAction?: (state: TState, action: TAction, params: Readonly<Record<string, ParameterValue>>) => boolean;
  readonly actions: readonly ActionSpec[];
  readonly parameters: ParameterSchema;
  readonly policies: readonly PolicyDefinition<TState, TAction>[];
  readonly metrics: readonly MetricDefinition<TState>[];
  readonly diagnostics?: readonly DiagnosticDefinition<TState>[];
  /** Resource fields for which applyAction can report gross movements on demand. */
  readonly economyResources?: readonly string[];
  readonly applyAction: (
    state: TState,
    action: TAction,
    params: Readonly<Record<string, ParameterValue>>,
    economyResource?: string,
  ) => {
    readonly state: TState;
    readonly events: readonly TEvent[];
    /** Evidence from this transition only. [] certifies no movement; null or absent means unknown. */
    readonly movements?: readonly EconomyMovement[] | null;
  };
  readonly summarizeState: (state: TState) => Readonly<Record<string, unknown>>;
  readonly extractCheckpoint: (state: TState) => TCheckpoint;
  readonly isTerminal?: (state: TState) => boolean;
  /** The lifecycle boundary actually crossed by this action, before rule evaluation. */
  readonly actionBoundary?: (action: TAction) => ParameterBoundary;
  readonly isSyntheticAction?: (action: TAction) => boolean;
  readonly validateState?: (state: unknown) => TState | null;
  readonly listAvailableActions?: (
    state: TState,
    params: Readonly<Record<string, ParameterValue>>,
  ) => AvailableActionsReport;
  /** Resource-specific observations at a decision, before applying the chosen input. */
  readonly observeEconomy?: (resource: string, state: TState, action: TAction) => EconomyObservation | null;
  readonly detectAnomaly?: (state: TState, stepIndex: number) => string | null;
  readonly extractVisitedContent?: (state: TState) => readonly string[];
  readonly allContentIds?: readonly string[];
  readonly validateContent?: () => DiagnosticCheckResult;
  /** Optional V2 ceiling diagnostics hooks (replaces hardcoded field guesses in `audit`). */
  readonly extractPacing?: (state: TState, stepIndex: number, history: readonly TState[]) => PacingSample;
  readonly extractBuildTags?: (finalState: TState, history: readonly TState[]) => readonly string[];
  readonly classifyArchetype?: (finalState: TState, history: readonly TState[]) => string | null;
  readonly isWin?: (finalState: TState) => boolean;
  /**
   * Redraws everything the player cannot see from `seed` (draw-pile order, the RNG behind future
   * random events, unrevealed enemy plans) and keeps everything the player can see identical, so
   * the legal actions do not change. `audit` hands every simulated player a resampled copy, so no
   * policy, authored or search, can read hidden information. Pure and deterministic in
   * `(state, seed)`; a game with neither hidden state nor future randomness returns `state`.
   */
  readonly resampleHidden?: (state: TState, seed: number) => TState;
  /** Optional pure pre-action consequence preview for UI transparency and lookahead evaluation. */
  readonly previewAction?: (
    state: TState,
    action: TAction,
    params: Readonly<Record<string, ParameterValue>>,
  ) => ActionPreview | null;
  /** Optional experiential probe: mechanic bypass, signature realization, 5-tier feedback & ergonomics. */
  readonly runExperienceProbe?: (
    seeds: readonly number[],
    params: Readonly<Record<string, ParameterValue>>,
  ) => ExperienceProbeBundle;
}
