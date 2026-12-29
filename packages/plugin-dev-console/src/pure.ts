export {
  CONSOLE_PROTOCOL_VERSION,
  exitCodeForResponse,
  type ActionPreview,
  type ActionPreviewDelta,
  type ActionSpec,
  type AssertionOp,
  type AvailableActionEntry,
  type AvailableActionsReport,
  type BlockedActionEntry,
  type CommandDescriptor,
  type ConsoleError,
  type ConsoleErrorCode,
  type ConsoleMode,
  type ConsoleResponse,
  type DiagnosticCheckResult,
  type DiagnosticDefinition,
  type ExecutionPlan,
  type ExperienceProbeBundle,
  type GameAdapter,
  type MetricDefinition,
  type OriginTag,
  type PacingSample,
  type PlanAssertion,
  type PlanStep,
  type PlayableLevel,
  type PolicyDefinition,
  type ScenarioDefinition,
} from './protocol';

export type { ProjectContent, ContentDocument, ContentIssue, ContentTable } from '@game-kit/plugin-selector/pure';
export { replayGameRecord, type ReplayGameData } from './replay';
export type { SemanticPreview, SemanticPreviewData, SemanticStepPreview, SessionSemantics } from './semantic';

export {
  VALID_ASSERTION_OPS,
  computeStateDiff,
  deepEqual,
  evaluateAssertion,
  getByPath,
  parsePathSegments,
  selectFields,
  type StateDiffEntry,
  type StateDiffResult,
} from './query';

export {
  executeValidatedPlan,
  validateExecutionPlan,
  type ExecutePlanRuntimeOptions,
  type PlanExecutionResult,
  type PlanValidationResult,
} from './planExecutor';

export {
  createSessionManager,
  type ExecuteSessionOptions,
  type SessionLogEntry,
  type SessionManager,
  type SessionSnapshotRecord,
  type SessionSummary,
  type StartSessionOptions,
} from './sessionManager';

export {
  AUDIT_GATES,
  AUDIT_ADVISORIES,
  type AuditGoal,
  type AuditProfile,
} from './commandSchema';

export {
  BUILTIN_COMMANDS,
  VISUAL_COMMANDS,
  validateCommandRequest,
  combineCommandSchemas,
  commandsForModes,
  type CommandDefinition,
  inspectGameAdapter,
  type InspectGameData,
} from './registry';
