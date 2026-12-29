/**
 * Pure session types shared across sessionManager, snapshot, replay, and writeGuards.
 * ZERO DOM / ZERO Node I/O.
 */
import type { HostStorageBridge } from '@game-kit/core';
import type { ParameterBoundary, ParameterValue, TuningSession } from '@game-kit/plugin-tuning/pure';
import type { ReproCheckpoint, ReproRecord, ReproStep } from '@game-kit/sim-tools';
import type {
  AvailableActionsReport,
  ConsoleMode,
  ConsoleResponse,
  ExecutionPlan,
  GameAdapter,
  OriginTag,
} from './protocol';
import type { StateDiffResult } from './query';
import type { SessionSemantics } from './semantic';

export interface SessionSnapshotRecord<
  TState = unknown,
  TAction extends { readonly kind: string } = { readonly kind: string },
  TEvent = unknown,
  TCheckpoint = unknown,
> {
  readonly id: string;
  readonly sessionId: string;
  readonly scenarioId: string;
  readonly seed: number;
  readonly revision: number;
  readonly actionIndex: number;
  readonly origin: OriginTag;
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly configHash: string;
  readonly recordedHash: string;
  readonly initialOverrides: Readonly<Record<string, ParameterValue>>;
  readonly tuningOverrides: Readonly<Record<string, ParameterValue>>;
  readonly pendingOverrides: Readonly<Record<string, ParameterValue>>;
  readonly initialState: TState;
  readonly state: TState;
  readonly steps: readonly ReproStep<TAction>[];
  readonly checkpoints: readonly ReproCheckpoint<TCheckpoint>[];
  readonly events: readonly TEvent[];
}

export interface SessionLogEntry {
  readonly index: number;
  readonly level: 'info' | 'warn' | 'error';
  readonly message: string;
}

export interface SessionSummary {
  readonly session: string;
  readonly game: string;
  readonly scenario: string;
  readonly mode: ConsoleMode;
  readonly origin: OriginTag;
  readonly seed: number;
  readonly revision: number;
  readonly actionIndex: number;
  readonly paused: boolean;
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly configHash: string;
  readonly snapshots: readonly string[];
}

export interface ManagedSession<
  TState = unknown,
  TAction extends { readonly kind: string } = { readonly kind: string },
  TEvent = unknown,
  TCheckpoint = unknown,
> {
  readonly id: string;
  readonly adapter: GameAdapter<TState, TAction, TEvent, TCheckpoint>;
  readonly mode: ConsoleMode;
  scenarioId: string;
  origin: OriginTag;
  seed: number;
  revision: number;
  actionIndex: number;
  paused: boolean;
  storage: HostStorageBridge;
  tuning: TuningSession;
  recordedHash: string;
  initialOverrides: Readonly<Record<string, ParameterValue>>;
  initialState: TState;
  state: TState;
  previousState: TState;
  readonly events: TEvent[];
  readonly logs: SessionLogEntry[];
  readonly steps: ReproStep<TAction>[];
  readonly checkpoints: ReproCheckpoint<TCheckpoint>[];
  readonly snapshots: Map<string, SessionSnapshotRecord<TState, TAction, TEvent, TCheckpoint>>;
  readonly requestCache: Map<string, { readonly fingerprint: string; readonly response: ConsoleResponse }>;
}

export interface StartSessionOptions {
  readonly game: string;
  readonly session?: string;
  readonly scenario?: string;
  readonly seed?: number;
  readonly mode?: ConsoleMode;
  readonly overrides?: Readonly<Record<string, ParameterValue>>;
  readonly requestId?: string;
}

export interface ExecuteSessionOptions {
  readonly session: string;
  readonly plan: ExecutionPlan<Record<string, unknown>>;
  readonly expectedRevision?: number;
  readonly includeRepro?: boolean;
  readonly requestId?: string;
}

export interface SessionManager extends SessionSemantics {
  registerAdapter<TState, TAction extends { readonly kind: string }, TEvent, TCheckpoint>(
    adapter: GameAdapter<TState, TAction, TEvent, TCheckpoint>,
  ): void;
  listAdapters(): readonly GameAdapter[];
  getAdapter(gameId: string): GameAdapter | null;
  startSession(options: StartSessionOptions): ConsoleResponse<SessionSummary>;
  listSessions(requestId?: string): ConsoleResponse<readonly SessionSummary[]>;
  restoreRecord(session: string, record: ReproRecord<unknown, { readonly kind: string }, unknown>, requestId?: string, expectedRevision?: number): ConsoleResponse<SessionSummary>;
  resetSession(options: {
    readonly session: string;
    readonly scenario?: string;
    readonly seed?: number;
    readonly expectedRevision?: number;
    readonly requestId?: string;
  }): ConsoleResponse<SessionSummary>;
  stopSession(
    sessionId: string,
    requestId?: string,
    expectedRevision?: number,
  ): ConsoleResponse<{ readonly stopped: boolean }>;
  setPaused(sessionId: string, paused: boolean, requestId?: string, expectedRevision?: number): ConsoleResponse<SessionSummary>;
  executeInSession(options: ExecuteSessionOptions): ConsoleResponse<{
    readonly summary: Readonly<Record<string, unknown>>;
    readonly actionsExecuted: number;
    readonly planStepsCompleted: number;
    readonly diff: StateDiffResult;
    readonly repro?: ReproRecord<unknown, unknown, unknown>;
  }>;
  queryState(options: {
    readonly session: string;
    readonly fields?: readonly string[];
    readonly full?: boolean;
    readonly requestId?: string;
  }): ConsoleResponse<unknown>;
  queryActions(options: {
    readonly session: string;
    readonly requestId?: string;
  }): ConsoleResponse<AvailableActionsReport>;
  queryDiff(options: {
    readonly session: string;
    readonly fromSnapshot?: string;
    readonly requestId?: string;
  }): ConsoleResponse<StateDiffResult>;
  queryEvents(options: {
    readonly session: string;
    readonly cursor?: number;
    readonly limit?: number;
    readonly requestId?: string;
  }): ConsoleResponse<readonly unknown[]>;
  queryLogs(options: {
    readonly session: string;
    readonly cursor?: number;
    readonly limit?: number;
    readonly requestId?: string;
  }): ConsoleResponse<readonly SessionLogEntry[]>;
  saveSnapshot(options: {
    readonly expectedRevision?: number;
    readonly session: string;
    readonly name: string;
    readonly requestId?: string;
  }): ConsoleResponse<SessionSnapshotRecord>;
  loadSnapshot(options: {
    readonly session: string;
    readonly name: string;
    readonly expectedRevision?: number;
    readonly requestId?: string;
  }): ConsoleResponse<SessionSummary>;
  forkSnapshot(options: {
    readonly expectedRevision?: number;
    readonly session: string;
    readonly name: string;
    readonly newSession?: string;
    readonly requestId?: string;
  }): ConsoleResponse<SessionSummary>;
  tune(options: {
    readonly session: string;
    readonly op: 'list' | 'describe' | 'set' | 'reset' | 'diff' | 'export';
    readonly id?: string;
    readonly group?: string;
    readonly tag?: string;
    readonly overrides?: Readonly<Record<string, unknown>>;
    readonly ids?: readonly string[];
    readonly boundary?: ParameterBoundary;
    readonly expectedRevision?: number;
    readonly requestId?: string;
  }): ConsoleResponse<unknown>;
  recordRepro(sessionId: string, requestId?: string): ConsoleResponse<ReproRecord<unknown, { readonly kind: string }, unknown>>;
  replayRecord(options: {
    readonly game: string;
    readonly record: ReproRecord<unknown, { readonly kind: string }, unknown>;
    readonly mode?: ConsoleMode;
    readonly allowVersionMismatch?: boolean;
    readonly overrides?: Readonly<Record<string, ParameterValue>>;
    readonly requestId?: string;
  }): ConsoleResponse<unknown>;
  runDiagnostics(options: {
    readonly game: string;
    readonly session?: string;
    readonly kind: 'analyze' | 'validate';
    readonly requestId?: string;
  }): ConsoleResponse<unknown>;
}
