/**
 * Pure isolated session manager for Game Debug API:
 * - Independent memory storage, tuning session, snapshots, and event/log history per session
 * - Concurrency safety via `expectedRevision` (`STALE_REVISION`)
 * - Idempotent write retries via `(session, requestId)` deduplication (`REQUEST_CONFLICT` on mismatch)
 * - Snapshot save/load/fork & strict version-matched replay
 * ZERO DOM / ZERO Node I/O.
 */
import { createMemoryStorage, type HostStorageBridge } from '@game-kit/core';
import {
  createTuningSession,
  type ParameterBoundary,
  type ParameterValue,
  type TuningSession,
} from '@game-kit/plugin-tuning/pure';
import {
  replayRepro,
  type ReproCheckpoint,
  type ReproRecord,
  type ReproStep,
} from '@game-kit/sim-tools';
import { executeValidatedPlan, validateExecutionPlan } from './planExecutor';
import {
  CONSOLE_PROTOCOL_VERSION,
  type ConsoleError,
  type ConsoleMode,
  type ConsoleResponse,
  type ExecutionPlan,
  type GameAdapter,
  type OriginTag,
} from './protocol';
import { computeStateDiff, selectFields, type StateDiffResult } from './query';

export interface SessionSnapshotRecord<TState = unknown> {
  readonly id: string;
  readonly sessionId: string;
  readonly revision: number;
  readonly actionIndex: number;
  readonly origin: OriginTag;
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly configHash: string;
  readonly tuningOverrides: Readonly<Record<string, ParameterValue>>;
  readonly state: TState;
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

interface ManagedSession<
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
  initialState: TState;
  state: TState;
  previousState: TState;
  readonly events: TEvent[];
  readonly logs: SessionLogEntry[];
  readonly steps: ReproStep<TAction>[];
  readonly checkpoints: ReproCheckpoint<TCheckpoint>[];
  readonly snapshots: Map<string, SessionSnapshotRecord<TState>>;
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
  readonly requestId?: string;
}

export interface SessionManager {
  registerAdapter<TState, TAction extends { readonly kind: string }, TEvent, TCheckpoint>(
    adapter: GameAdapter<TState, TAction, TEvent, TCheckpoint>,
  ): void;
  listAdapters(): readonly GameAdapter[];
  getAdapter(gameId: string): GameAdapter | null;
  startSession(options: StartSessionOptions): ConsoleResponse<SessionSummary>;
  listSessions(): ConsoleResponse<readonly SessionSummary[]>;
  resetSession(options: {
    readonly session: string;
    readonly scenario?: string;
    readonly seed?: number;
    readonly expectedRevision?: number;
    readonly requestId?: string;
  }): ConsoleResponse<SessionSummary>;
  stopSession(sessionId: string, requestId?: string): ConsoleResponse<{ readonly stopped: boolean }>;
  setPaused(sessionId: string, paused: boolean, requestId?: string): ConsoleResponse<SessionSummary>;
  executeInSession(options: ExecuteSessionOptions): ConsoleResponse<{
    readonly summary: Readonly<Record<string, unknown>>;
    readonly actionsExecuted: number;
    readonly planStepsCompleted: number;
    readonly diff: StateDiffResult;
    readonly repro: ReproRecord<unknown, unknown, unknown>;
  }>;
  queryState(options: {
    readonly session: string;
    readonly fields?: readonly string[];
    readonly full?: boolean;
    readonly requestId?: string;
  }): ConsoleResponse<unknown>;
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
  recordRepro(sessionId: string, requestId?: string): ConsoleResponse<ReproRecord<unknown, unknown, unknown>>;
  replayRecord(options: {
    readonly game: string;
    readonly record: ReproRecord<unknown, { readonly kind: string }, unknown>;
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

function makeResponse<TData>(partial: Omit<ConsoleResponse<TData>, 'protocolVersion'>): ConsoleResponse<TData> {
  return {
    protocolVersion: CONSOLE_PROTOCOL_VERSION,
    ...partial,
  };
}

function errorResponse(requestId: string, error: ConsoleError, session?: string, revision?: number): ConsoleResponse<never> {
  return makeResponse({
    requestId,
    ok: false,
    session,
    revision,
    error,
  });
}

export function createSessionManager(): SessionManager {
  const adapters = new Map<string, GameAdapter>();
  const sessions = new Map<string, ManagedSession>();
  let seq = 0;

  const nextRequestId = (explicit?: string): string => explicit ?? `req-${++seq}`;

  const summarize = (s: ManagedSession): SessionSummary => ({
    session: s.id,
    game: s.adapter.id,
    scenario: s.scenarioId,
    mode: s.mode,
    origin: s.origin,
    seed: s.seed,
    revision: s.revision,
    actionIndex: s.actionIndex,
    paused: s.paused,
    gameVersion: s.adapter.gameVersion,
    contentVersion: s.adapter.contentVersion,
    configHash: s.tuning.snapshot().hash,
    snapshots: Array.from(s.snapshots.keys()),
  });

  const checkWriteGuards = (
    s: ManagedSession,
    requestId: string,
    fingerprint: string,
    expectedRevision?: number,
  ): ConsoleResponse | null => {
    const cached = s.requestCache.get(requestId);
    if (cached) {
      if (cached.fingerprint === fingerprint) return cached.response;
      return errorResponse(
        requestId,
        {
          code: 'REQUEST_CONFLICT',
          message: `requestId "${requestId}" already used on session "${s.id}" with different payload`,
        },
        s.id,
        s.revision,
      );
    }
    if (expectedRevision !== undefined && expectedRevision !== s.revision) {
      return errorResponse(
        requestId,
        {
          code: 'STALE_REVISION',
          message: `Expected revision ${expectedRevision}, but session "${s.id}" is at revision ${s.revision}`,
          expected: expectedRevision,
          actual: s.revision,
        },
        s.id,
        s.revision,
      );
    }
    return null;
  };

  const cacheWrite = (s: ManagedSession, requestId: string, fingerprint: string, response: ConsoleResponse): void => {
    s.requestCache.set(requestId, { fingerprint, response });
  };

  return {
    registerAdapter(adapter) {
      adapters.set(adapter.id, adapter as unknown as GameAdapter);
    },
    listAdapters() {
      return Array.from(adapters.values());
    },
    getAdapter(gameId) {
      return adapters.get(gameId) ?? null;
    },
    startSession(options) {
      const requestId = nextRequestId(options.requestId);
      const adapter = adapters.get(options.game);
      if (!adapter) {
        return errorResponse(requestId, { code: 'GAME_NOT_FOUND', message: `Unknown game "${options.game}"` });
      }
      const mode: ConsoleMode = options.mode ?? 'headless';
      if (!adapter.modes.includes(mode)) {
        return errorResponse(requestId, {
          code: 'UNSUPPORTED_CAPABILITY',
          message: `Game "${adapter.id}" does not support mode "${mode}"`,
        });
      }
      const scenarioId = options.scenario ?? adapter.defaultScenario;
      const scenario = adapter.scenarios.find((sc) => sc.id === scenarioId);
      if (!scenario) {
        return errorResponse(requestId, {
          code: 'SCENARIO_NOT_FOUND',
          message: `Unknown scenario "${scenarioId}" for game "${adapter.id}"`,
        });
      }
      let tuning: TuningSession;
      try {
        tuning = createTuningSession(adapter.parameters, options.overrides);
      } catch (err) {
        return errorResponse(requestId, {
          code: 'PARAMETER_VALIDATION_FAILED',
          message: err instanceof Error ? err.message : String(err),
        });
      }

      const sessionId = options.session ?? `${adapter.id}-${++seq}`;
      const seed = options.seed ?? scenario.defaultSeed;
      const storage = createMemoryStorage();
      const initialState = scenario.createInitialState(seed, tuning.getValues(), storage);
      const managed: ManagedSession = {
        id: sessionId,
        adapter,
        mode,
        scenarioId: scenario.id,
        origin: scenario.origin,
        seed,
        revision: 0,
        actionIndex: 0,
        paused: false,
        storage,
        tuning,
        initialState,
        state: initialState,
        previousState: initialState,
        events: [],
        logs: [{ index: 0, level: 'info', message: `Session started (${scenario.id}, seed=${seed})` }],
        steps: [],
        checkpoints: [{ stepIndex: 0, value: adapter.extractCheckpoint(initialState) }],
        snapshots: new Map(),
        requestCache: new Map(),
      };
      sessions.set(sessionId, managed);
      return makeResponse({
        requestId,
        ok: true,
        session: sessionId,
        revision: managed.revision,
        data: summarize(managed),
      });
    },
    listSessions() {
      const requestId = nextRequestId();
      return makeResponse({
        requestId,
        ok: true,
        data: Array.from(sessions.values()).map(summarize),
      });
    },
    resetSession(options) {
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(options.session);
      if (!s) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      }
      const fp = JSON.stringify({ op: 'reset', scenario: options.scenario, seed: options.seed });
      const guard = checkWriteGuards(s, requestId, fp, options.expectedRevision);
      if (guard) return guard as ConsoleResponse<SessionSummary>;

      const scenarioId = options.scenario ?? s.scenarioId;
      const scenario = s.adapter.scenarios.find((sc) => sc.id === scenarioId);
      if (!scenario) {
        return errorResponse(requestId, {
          code: 'SCENARIO_NOT_FOUND',
          message: `Unknown scenario "${scenarioId}"`,
        }, s.id, s.revision);
      }
      s.tuning.advanceBoundary('nextRun');
      s.scenarioId = scenario.id;
      s.origin = scenario.origin;
      s.seed = options.seed ?? s.seed;
      s.storage = createMemoryStorage();
      s.initialState = scenario.createInitialState(s.seed, s.tuning.getValues(), s.storage);
      s.previousState = s.state;
      s.state = s.initialState;
      s.actionIndex = 0;
      s.revision += 1;
      s.events.length = 0;
      s.steps.length = 0;
      s.checkpoints.length = 0;
      s.checkpoints.push({ stepIndex: 0, value: s.adapter.extractCheckpoint(s.initialState) });
      s.logs.push({ index: s.logs.length, level: 'info', message: `Session reset (${s.scenarioId}, seed=${s.seed})` });

      const res = makeResponse({
        requestId,
        ok: true,
        session: s.id,
        revision: s.revision,
        data: summarize(s),
      });
      cacheWrite(s, requestId, fp, res);
      return res;
    },
    stopSession(sessionId, explicitReqId) {
      const requestId = nextRequestId(explicitReqId);
      const existed = sessions.delete(sessionId);
      if (!existed) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${sessionId}"` });
      }
      return makeResponse({ requestId, ok: true, session: sessionId, data: { stopped: true } });
    },
    setPaused(sessionId, paused, explicitReqId) {
      const requestId = nextRequestId(explicitReqId);
      const s = sessions.get(sessionId);
      if (!s) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${sessionId}"` });
      }
      s.paused = paused;
      s.logs.push({ index: s.logs.length, level: 'info', message: paused ? 'Paused' : 'Resumed' });
      return makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: summarize(s) });
    },
    executeInSession(options) {
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(options.session);
      if (!s) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      }
      const fp = JSON.stringify({ op: 'execute', plan: options.plan });
      const guard = checkWriteGuards(s, requestId, fp, options.expectedRevision);
      if (guard) return guard as ConsoleResponse<never>;

      const valid = validateExecutionPlan(s.adapter, options.plan, s.tuning.getValues());
      if (!valid.ok) {
        const errRes = errorResponse(requestId, valid.error!, s.id, s.revision);
        cacheWrite(s, requestId, fp, errRes);
        return errRes;
      }

      // If plan specifies overrides, apply them before starting scenario/steps
      if (options.plan.overrides) {
        s.tuning.set(options.plan.overrides, { boundary: 'nextRun' });
      }
      // If plan specifies scenario or seed, reset session cleanly to that starting point
      if (options.plan.scenario !== undefined || options.plan.seed !== undefined) {
        const targetScenarioId = options.plan.scenario ?? s.scenarioId;
        const scenario = s.adapter.scenarios.find((sc) => sc.id === targetScenarioId)!;
        s.scenarioId = scenario.id;
        s.origin = scenario.origin;
        s.seed = options.plan.seed ?? scenario.defaultSeed;
        s.storage = createMemoryStorage();
        s.initialState = scenario.createInitialState(s.seed, s.tuning.getValues(), s.storage);
        s.state = s.initialState;
        s.actionIndex = 0;
        s.events.length = 0;
        s.steps.length = 0;
        s.checkpoints.length = 0;
        s.checkpoints.push({ stepIndex: 0, value: s.adapter.extractCheckpoint(s.initialState) });
      }

      const beforeState = s.state;
      const execRes = executeValidatedPlan({
        adapter: s.adapter,
        initialState: s.state,
        seed: s.seed,
        sceneId: s.scenarioId,
        tuning: s.tuning,
        plan: options.plan as ExecutionPlan<{ readonly kind: string }>,
        onSnapshot: (name, snapState, localActionIdx) => {
          s.snapshots.set(name, {
            id: name,
            sessionId: s.id,
            revision: s.revision + localActionIdx,
            actionIndex: s.actionIndex + localActionIdx,
            origin: s.origin,
            gameVersion: s.adapter.gameVersion,
            contentVersion: s.adapter.contentVersion,
            configHash: s.tuning.snapshot().hash,
            tuningOverrides: s.tuning.snapshot().activeOverrides,
            state: snapState,
          });
        },
      });

      s.previousState = beforeState;
      s.state = execRes.state;
      s.events.push(...execRes.events);
      const baseActionIndex = s.actionIndex;
      s.actionIndex += execRes.actionsExecuted;
      s.revision += execRes.actionsExecuted;
      for (const st of execRes.repro.steps) s.steps.push(st);
      for (const cp of execRes.repro.checkpoints) {
        if (cp.stepIndex > 0) {
          s.checkpoints.push({ stepIndex: baseActionIndex + cp.stepIndex, value: cp.value });
        }
      }

      const fullRepro: ReproRecord<unknown, unknown, unknown> = {
        gameVersion: s.adapter.gameVersion,
        contentVersion: s.adapter.contentVersion,
        sceneId: s.scenarioId,
        seed: s.seed,
        initialState: s.initialState,
        steps: [...s.steps],
        checkpoints: [...s.checkpoints],
      };

      if (!execRes.ok) {
        const errRes = makeResponse<never>({
          requestId,
          ok: false,
          session: s.id,
          revision: s.revision,
          error: execRes.error,
          data: { repro: fullRepro } as unknown as never,
        });
        cacheWrite(s, requestId, fp, errRes);
        return errRes;
      }

      const okRes = makeResponse({
        requestId,
        ok: true,
        session: s.id,
        revision: s.revision,
        data: {
          summary: s.adapter.summarizeState(s.state),
          actionsExecuted: execRes.actionsExecuted,
          planStepsCompleted: execRes.planStepsCompleted,
          diff: computeStateDiff(beforeState, s.state),
          repro: fullRepro,
        },
      });
      cacheWrite(s, requestId, fp, okRes);
      return okRes;
    },
    queryState(options) {
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(options.session);
      if (!s) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      }
      let data: unknown;
      if (options.fields && options.fields.length > 0) {
        data = selectFields(s.state, options.fields);
      } else if (options.full) {
        data = s.state;
      } else {
        data = s.adapter.summarizeState(s.state);
      }
      return makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data });
    },
    queryDiff(options) {
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(options.session);
      if (!s) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      }
      let baseline = s.previousState;
      if (options.fromSnapshot) {
        const snap = s.snapshots.get(options.fromSnapshot);
        if (!snap) {
          return errorResponse(requestId, {
            code: 'SNAPSHOT_NOT_FOUND',
            message: `Snapshot "${options.fromSnapshot}" not found`,
          }, s.id, s.revision);
        }
        baseline = snap.state;
      }
      const diff = computeStateDiff(baseline, s.state);
      return makeResponse({
        requestId,
        ok: true,
        session: s.id,
        revision: s.revision,
        data: diff,
        truncated: diff.truncated,
      });
    },
    queryEvents(options) {
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(options.session);
      if (!s) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      }
      const cursor = Math.max(0, options.cursor ?? 0);
      const limit = Math.max(1, options.limit ?? 50);
      const slice = s.events.slice(cursor, cursor + limit);
      const nextCursor = cursor + slice.length < s.events.length ? cursor + slice.length : null;
      return makeResponse({
        requestId,
        ok: true,
        session: s.id,
        revision: s.revision,
        data: slice,
        truncated: nextCursor !== null,
        nextCursor,
      });
    },
    queryLogs(options) {
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(options.session);
      if (!s) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      }
      const cursor = Math.max(0, options.cursor ?? 0);
      const limit = Math.max(1, options.limit ?? 50);
      const slice = s.logs.slice(cursor, cursor + limit);
      const nextCursor = cursor + slice.length < s.logs.length ? cursor + slice.length : null;
      return makeResponse({
        requestId,
        ok: true,
        session: s.id,
        revision: s.revision,
        data: slice,
        truncated: nextCursor !== null,
        nextCursor,
      });
    },
    saveSnapshot(options) {
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(options.session);
      if (!s) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      }
      const record: SessionSnapshotRecord = {
        id: options.name,
        sessionId: s.id,
        revision: s.revision,
        actionIndex: s.actionIndex,
        origin: s.origin,
        gameVersion: s.adapter.gameVersion,
        contentVersion: s.adapter.contentVersion,
        configHash: s.tuning.snapshot().hash,
        tuningOverrides: s.tuning.snapshot().activeOverrides,
        state: s.state,
      };
      s.snapshots.set(options.name, record);
      return makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: record });
    },
    loadSnapshot(options) {
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(options.session);
      if (!s) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      }
      const fp = JSON.stringify({ op: 'loadSnapshot', name: options.name });
      const guard = checkWriteGuards(s, requestId, fp, options.expectedRevision);
      if (guard) return guard as ConsoleResponse<SessionSummary>;

      const snap = s.snapshots.get(options.name);
      if (!snap) {
        return errorResponse(requestId, {
          code: 'SNAPSHOT_NOT_FOUND',
          message: `Snapshot "${options.name}" not found`,
        }, s.id, s.revision);
      }
      if (snap.gameVersion !== s.adapter.gameVersion || snap.contentVersion !== s.adapter.contentVersion) {
        return errorResponse(requestId, {
          code: 'VERSION_MISMATCH',
          message: `Snapshot version (${snap.gameVersion}/${snap.contentVersion}) does not match adapter (${s.adapter.gameVersion}/${s.adapter.contentVersion})`,
        }, s.id, s.revision);
      }
      s.previousState = s.state;
      s.state = snap.state;
      s.actionIndex = snap.actionIndex;
      s.revision += 1;
      s.tuning = createTuningSession(s.adapter.parameters, snap.tuningOverrides);
      const res = makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: summarize(s) });
      cacheWrite(s, requestId, fp, res);
      return res;
    },
    forkSnapshot(options) {
      const requestId = nextRequestId(options.requestId);
      const src = sessions.get(options.session);
      if (!src) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      }
      const snap = src.snapshots.get(options.name);
      if (!snap) {
        return errorResponse(requestId, {
          code: 'SNAPSHOT_NOT_FOUND',
          message: `Snapshot "${options.name}" not found`,
        }, src.id, src.revision);
      }
      const newId = options.newSession ?? `${src.id}-fork-${++seq}`;
      const cloned: ManagedSession = {
        id: newId,
        adapter: src.adapter,
        mode: src.mode,
        scenarioId: src.scenarioId,
        origin: snap.origin,
        seed: src.seed,
        revision: 0,
        actionIndex: snap.actionIndex,
        paused: false,
        storage: createMemoryStorage(),
        tuning: createTuningSession(src.adapter.parameters, snap.tuningOverrides),
        initialState: snap.state,
        state: snap.state,
        previousState: snap.state,
        events: [],
        logs: [{ index: 0, level: 'info', message: `Forked from ${src.id}@${snap.id}` }],
        steps: [],
        checkpoints: [{ stepIndex: 0, value: src.adapter.extractCheckpoint(snap.state) }],
        snapshots: new Map([[snap.id, snap]]),
        requestCache: new Map(),
      };
      sessions.set(newId, cloned);
      return makeResponse({ requestId, ok: true, session: newId, revision: 0, data: summarize(cloned) });
    },
    tune(options) {
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(options.session);
      if (!s) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      }
      if (options.op === 'list') {
        return makeResponse({
          requestId,
          ok: true,
          session: s.id,
          revision: s.revision,
          data: s.tuning.list({ group: options.group, tag: options.tag }),
        });
      }
      if (options.op === 'describe') {
        const def = options.id ? s.tuning.describe(options.id) : null;
        if (!def) {
          return errorResponse(requestId, {
            code: 'PARAMETER_VALIDATION_FAILED',
            message: `Unknown parameter "${String(options.id)}"`,
          }, s.id, s.revision);
        }
        return makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: def });
      }
      if (options.op === 'diff') {
        return makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: s.tuning.diff() });
      }
      if (options.op === 'export') {
        return makeResponse({
          requestId,
          ok: true,
          session: s.id,
          revision: s.revision,
          data: s.tuning.exportPatch({ game: s.adapter.id, gameVersion: s.adapter.gameVersion, contentVersion: s.adapter.contentVersion }),
        });
      }
      const fp = JSON.stringify({ op: `tune:${options.op}`, overrides: options.overrides, ids: options.ids, boundary: options.boundary });
      const guard = checkWriteGuards(s, requestId, fp, options.expectedRevision);
      if (guard) return guard;

      const result =
        options.op === 'set'
          ? s.tuning.set(options.overrides ?? {}, { boundary: options.boundary ?? 'immediate' })
          : s.tuning.reset(options.ids, { boundary: options.boundary ?? 'reload' });
      if (!result.ok) {
        const errRes = errorResponse(
          requestId,
          {
            code: 'PARAMETER_VALIDATION_FAILED',
            message: result.issues.map((i) => i.message).join('; '),
            details: result.issues,
          },
          s.id,
          s.revision,
        );
        cacheWrite(s, requestId, fp, errRes);
        return errRes;
      }
      s.revision += 1;
      const okRes = makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: result });
      cacheWrite(s, requestId, fp, okRes);
      return okRes;
    },
    recordRepro(sessionId, explicitReqId) {
      const requestId = nextRequestId(explicitReqId);
      const s = sessions.get(sessionId);
      if (!s) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${sessionId}"` });
      }
      const record: ReproRecord<unknown, unknown, unknown> = {
        gameVersion: s.adapter.gameVersion,
        contentVersion: s.adapter.contentVersion,
        sceneId: s.scenarioId,
        seed: s.seed,
        initialState: s.initialState,
        steps: [...s.steps],
        checkpoints: [...s.checkpoints],
      };
      return makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: record });
    },
    replayRecord(options) {
      const requestId = nextRequestId(options.requestId);
      const adapter = adapters.get(options.game);
      if (!adapter) {
        return errorResponse(requestId, { code: 'GAME_NOT_FOUND', message: `Unknown game "${options.game}"` });
      }
      const { record } = options;
      if (
        !options.allowVersionMismatch &&
        (record.gameVersion !== adapter.gameVersion || record.contentVersion !== adapter.contentVersion)
      ) {
        return errorResponse(requestId, {
          code: 'VERSION_MISMATCH',
          message: `Repro version (${record.gameVersion}/${record.contentVersion}) does not match adapter (${adapter.gameVersion}/${adapter.contentVersion})`,
          expected: { gameVersion: adapter.gameVersion, contentVersion: adapter.contentVersion },
          actual: { gameVersion: record.gameVersion, contentVersion: record.contentVersion },
        });
      }
      for (const cp of record.checkpoints) {
        if (cp.stepIndex < 0 || cp.stepIndex > record.steps.length) {
          return errorResponse(requestId, {
            code: 'INVALID_PLAN',
            message: `Out-of-range checkpoint stepIndex ${cp.stepIndex} (steps=${record.steps.length})`,
          });
        }
      }

      const tuning = createTuningSession(adapter.parameters, options.overrides);
      const params = tuning.getValues();
      const replay = replayRepro(
        record,
        (st, action) => adapter.applyAction(st, action, params).state,
        (st) => adapter.extractCheckpoint(st),
      );
      const hasCheckpoints = record.checkpoints.length > 0;
      return makeResponse({
        requestId,
        ok: replay.ok,
        error: replay.ok
          ? undefined
          : {
              code: 'ASSERTION_FAILED',
              actionIndex: replay.firstDivergence?.stepIndex,
              expected: replay.firstDivergence?.expected,
              actual: replay.firstDivergence?.actual,
              message: `Replay diverged at step ${replay.firstDivergence?.stepIndex}`,
            },
        data: {
          ...replay,
          verifiedCheckpoints: hasCheckpoints,
          note: hasCheckpoints ? undefined : 'Executed without checkpoints; consistency cannot be declared.',
        },
      });
    },
    runDiagnostics(options) {
      const requestId = nextRequestId(options.requestId);
      const adapter = adapters.get(options.game);
      if (!adapter) {
        return errorResponse(requestId, { code: 'GAME_NOT_FOUND', message: `Unknown game "${options.game}"` });
      }
      const s = options.session ? sessions.get(options.session) : null;
      const tuning = s ? s.tuning : createTuningSession(adapter.parameters);
      const scenario = adapter.scenarios.find((sc) => sc.id === adapter.defaultScenario) ?? adapter.scenarios[0];
      const state = s
        ? s.state
        : scenario
          ? scenario.createInitialState(scenario.defaultSeed, tuning.getValues(), createMemoryStorage())
          : null;

      const results = [];
      if (options.kind === 'validate' && adapter.validateContent) {
        results.push(adapter.validateContent());
      }
      if (adapter.diagnostics && state !== null) {
        for (const diag of adapter.diagnostics) {
          results.push(diag.run(state, tuning.getValues()));
        }
      }
      const passed = results.filter((r) => r.status === 'pass');
      const failed = results.filter((r) => r.status === 'fail');
      const uncovered = results.filter((r) => r.status === 'uncovered');
      return makeResponse({
        requestId,
        ok: failed.length === 0,
        session: s?.id,
        revision: s?.revision,
        error:
          failed.length > 0
            ? {
                code: 'VALIDATION_FAILED',
                message: `${failed.length} diagnostic check(s) failed`,
                details: failed,
              }
            : undefined,
        data: { passed, failed, uncovered },
      });
    },
  };
}
