/**
 * Pure isolated session manager orchestrating Game Debug API sessions.
 * Delegates validation, snapshot lifecycle, replay, and bounded write guards to focused modules.
 * ZERO DOM / ZERO Node I/O.
 */
import { createMemoryStorage } from '@game-kit/core';
import { describeSemanticActions } from '@game-kit/plugin-selector/generate';
import { createSessionSemantics } from './semantic';
import { createTuningSession, type TuningSession } from '@game-kit/plugin-tuning/pure';
import { executeValidatedPlan, validateExecutionPlan } from './planExecutor';
import type { ConsoleMode, ConsoleResponse, ExecutionPlan, GameAdapter } from './protocol';
import { computeStateDiff, parsePathSegments, selectFields } from './query';
import { buildSessionReproRecord, replayGameRecord, restoreSessionRecord } from './replay';
import type {
  ManagedSession,
  SessionManager,
  SessionSnapshotRecord,
  SessionSummary,
} from './sessionTypes';
import { applyLoadedSnapshot, createForkedSession, createSnapshotRecord } from './snapshot';
import { cacheWrite, checkWriteGuards, errorResponse, makeResponse } from './writeGuards';

export type {
  ExecuteSessionOptions,
  SessionLogEntry,
  SessionManager,
  SessionSnapshotRecord,
  SessionSummary,
  StartSessionOptions,
} from './sessionTypes';

function summarize(s: ManagedSession): SessionSummary {
  return {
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
  };
}

export function createSessionManager(): SessionManager {
  const adapters = new Map<string, GameAdapter>();
  const sessions = new Map<string, ManagedSession>();
  let seq = 0;

  const nextRequestId = (explicit?: string): string => explicit ?? `req-${++seq}`;

  const manager: SessionManager = {
    ...createSessionSemantics(sessions, nextRequestId, options => manager.executeInSession(options)),
    registerAdapter(adapter) {
      const bindings = describeSemanticActions(adapter.actions, adapter.selectors);
      if (bindings.some(action => action.semantic?.target) && (!adapter.selectors || !adapter.selectorView)) {
        throw new Error(`Game "${adapter.id}" requires selectors and selectorView for targeted actions`);
      }
      if (bindings.length && new Set(adapter.actions.map(a => a.kind)).size !== adapter.actions.length) {
        throw new Error(`Game "${adapter.id}" requires unique action kinds for semantic actions`);
      }
      if (bindings.length && !adapter.isLegalAction && !adapter.listAvailableActions && !adapter.previewAction) {
        throw new Error(`Game "${adapter.id}" requires a legality check for semantic actions`);
      }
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
      const existing = sessions.get(sessionId);
      const fingerprint = JSON.stringify({ op: 'start', game: adapter.id, scenario: scenarioId, seed: options.seed, mode, overrides: options.overrides });
      if (existing) {
        const cached = checkWriteGuards(existing, requestId, fingerprint);
        if (cached) return cached as ConsoleResponse<SessionSummary>;
        return errorResponse(requestId, { code: 'REQUEST_CONFLICT', message: `Session "${sessionId}" already exists` }, sessionId, existing.revision);
      }
      const seed = options.seed ?? scenario.defaultSeed;
      const storage = createMemoryStorage();
      const snap = tuning.snapshot();
      const initialState = scenario.createInitialState(seed, snap.values, storage);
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
        recordedHash: snap.hash,
        initialOverrides: snap.activeOverrides,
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
      const response = makeResponse({ requestId, ok: true, session: sessionId, revision: 0, data: summarize(managed) });
      cacheWrite(managed, requestId, fingerprint, response);
      return response;
    },
    listSessions(explicitReqId) {
      const requestId = nextRequestId(explicitReqId);
      return makeResponse({ requestId, ok: true, data: Array.from(sessions.values()).map(summarize) });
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
        return errorResponse(requestId, { code: 'SCENARIO_NOT_FOUND', message: `Unknown scenario "${scenarioId}"` }, s.id, s.revision);
      }
      s.tuning.advanceBoundary('nextRun');
      const snap = s.tuning.snapshot();
      s.scenarioId = scenario.id;
      s.origin = scenario.origin;
      s.seed = options.seed ?? s.seed;
      s.storage = createMemoryStorage();
      s.recordedHash = snap.hash;
      s.initialOverrides = snap.activeOverrides;
      s.initialState = scenario.createInitialState(s.seed, snap.values, s.storage);
      s.previousState = s.state;
      s.state = s.initialState;
      s.actionIndex = 0;
      s.revision += 1;
      s.events.length = 0;
      s.steps.length = 0;
      s.checkpoints.length = 0;
      s.checkpoints.push({ stepIndex: 0, value: s.adapter.extractCheckpoint(s.initialState) });
      s.logs.push({ index: s.logs.length, level: 'info', message: `Session reset (${s.scenarioId}, seed=${s.seed})` });

      const res = makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: summarize(s) });
      cacheWrite(s, requestId, fp, res);
      return res;
    },
    stopSession(sessionId, explicitReqId, expectedRevision) {
      const requestId = nextRequestId(explicitReqId);
      const s = sessions.get(sessionId);
      if (!s) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${sessionId}"` });
      }
      const fp = JSON.stringify({ op: 'stop', sessionId });
      const guard = checkWriteGuards(s, requestId, fp, expectedRevision);
      if (guard) return guard as ConsoleResponse<{ readonly stopped: boolean }>;
      sessions.delete(sessionId);
      return makeResponse({ requestId, ok: true, session: sessionId, revision: s.revision, data: { stopped: true } });
    },
    setPaused(sessionId, paused, explicitReqId, expectedRevision) {
      const requestId = nextRequestId(explicitReqId);
      const s = sessions.get(sessionId);
      if (!s) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${sessionId}"` });
      }
      const fp = paused ? 'pause' : 'resume';
      const guard = checkWriteGuards(s, requestId, fp, expectedRevision);
      if (guard) return guard as ConsoleResponse<SessionSummary>;
      if (s.paused !== paused) s.revision += 1;
      s.paused = paused;
      s.logs.push({ index: s.logs.length, level: 'info', message: paused ? 'Paused' : 'Resumed' });
      const res = makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: summarize(s) });
      cacheWrite(s, requestId, fp, res);
      return res;
    },
    restoreRecord(sessionId, record, explicitReqId, expectedRevision) {
      const requestId = nextRequestId(explicitReqId);
      const s = sessions.get(sessionId);
      if (!s) return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${sessionId}"` });
      const fp = JSON.stringify({ op: 'restore', record });
      const guard = checkWriteGuards(s, requestId, fp, expectedRevision);
      if (guard) return guard as ConsoleResponse<SessionSummary>;
      const error = restoreSessionRecord(s, record, requestId);
      if (error) return error;
      const res = makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: summarize(s) });
      cacheWrite(s, requestId, fp, res);
      return res;
    },
    executeInSession(options) {
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(options.session);
      if (!s) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      }
      const fp = JSON.stringify({ op: 'execute', plan: options.plan, includeRepro: Boolean(options.includeRepro) });
      const guard = checkWriteGuards(s, requestId, fp, options.expectedRevision);
      if (guard) return guard as ConsoleResponse<never>;

      const current = s.tuning.snapshot();
      const valid = validateExecutionPlan(s.adapter, options.plan, current.values, current.pendingOverrides);
      if (!valid.ok) {
        const errRes = errorResponse(requestId, valid.error!, s.id, s.revision);
        cacheWrite(s, requestId, fp, errRes);
        return errRes;
      }

      if (options.plan.overrides) {
        const change = s.tuning.set(options.plan.overrides);
        if (!change.ok) return errorResponse(requestId, {
          code: 'PARAMETER_VALIDATION_FAILED', message: change.issues.map((i) => i.message).join('; '), details: change.issues,
        }, s.id, s.revision);
        s.revision += 1;
      }
      if (options.plan.scenario !== undefined || options.plan.seed !== undefined) {
        s.tuning.advanceBoundary('nextRun');
        s.revision += 1;
        const targetScenarioId = options.plan.scenario ?? s.scenarioId;
        const scenario = s.adapter.scenarios.find((sc) => sc.id === targetScenarioId)!;
        const snap = s.tuning.snapshot();
        s.scenarioId = scenario.id;
        s.origin = scenario.origin;
        s.seed = options.plan.seed ?? scenario.defaultSeed;
        s.storage = createMemoryStorage();
        s.recordedHash = snap.hash;
        s.initialOverrides = snap.activeOverrides;
        s.initialState = scenario.createInitialState(s.seed, snap.values, s.storage);
        s.state = s.initialState;
        s.actionIndex = 0;
        s.events.length = 0;
        s.steps.length = 0;
        s.checkpoints.length = 0;
        s.checkpoints.push({ stepIndex: 0, value: s.adapter.extractCheckpoint(s.initialState) });
      }

      const beforeState = s.state;
      const baseActionIndex = s.actionIndex;
      const execRes = executeValidatedPlan({
        adapter: s.adapter,
        initialState: s.state,
        seed: s.seed,
        sceneId: s.scenarioId,
        tuning: s.tuning,
        recordedHash: s.recordedHash,
        origin: s.origin,
        plan: options.plan as ExecutionPlan<{ readonly kind: string }>,
        onSnapshot: (name, snapState, localActionIdx, stepsSoFar, checkpointsSoFar, eventsSoFar, recordedHash, origin, writes) => {
          const snapTuning = s.tuning.snapshot();
          const mergedCheckpoints = [
            ...s.checkpoints,
            ...checkpointsSoFar
              .filter((cp) => cp.stepIndex > 0)
              .map((cp) => ({ stepIndex: baseActionIndex + cp.stepIndex, value: cp.value })),
          ];
          const record: SessionSnapshotRecord = {
            id: name,
            sessionId: s.id,
            scenarioId: s.scenarioId,
            seed: s.seed,
            revision: s.revision + writes,
            actionIndex: baseActionIndex + localActionIdx,
            recordedHash,
            origin,
            gameVersion: s.adapter.gameVersion,
            contentVersion: s.adapter.contentVersion,
            configHash: snapTuning.hash,
            initialOverrides: { ...s.initialOverrides },
            tuningOverrides: { ...snapTuning.activeOverrides },
            pendingOverrides: { ...snapTuning.pendingOverrides },
            initialState: s.initialState,
            state: snapState,
            steps: [...s.steps, ...stepsSoFar],
            checkpoints: mergedCheckpoints,
            events: [...s.events, ...eventsSoFar],
          };
          s.snapshots.set(name, record);
        },
      });

      s.previousState = beforeState;
      s.state = execRes.state;
      s.events.push(...execRes.events);
      s.actionIndex += execRes.actionsExecuted;
      s.revision += execRes.writes;
      s.recordedHash = execRes.recordedHash;
      s.origin = execRes.origin;
      for (const st of execRes.steps) s.steps.push(st);
      for (const cp of execRes.checkpoints) {
        if (cp.stepIndex > 0) {
          s.checkpoints.push({ stepIndex: baseActionIndex + cp.stepIndex, value: cp.value });
        }
      }

      if (!execRes.ok) {
        const errRes = makeResponse<never>({
          requestId,
          ok: false,
          session: s.id,
          revision: s.revision,
          error: execRes.error,
          data: { repro: buildSessionReproRecord(s) } as unknown as never,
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
          ...(options.includeRepro ? { repro: buildSessionReproRecord(s) } : {}),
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
      const invalid = options.fields?.find(path => !parsePathSegments(path));
      if (invalid !== undefined) return errorResponse(requestId, {
        code: 'INVALID_PATH', message: `Invalid field path "${invalid}"`, path: invalid,
      }, s.id, s.revision);
      const data =
        options.fields && options.fields.length > 0
          ? selectFields(s.state, options.fields)
          : options.full
            ? s.state
            : s.adapter.summarizeState(s.state);
      return makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data });
    },
    queryActions(options) {
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(options.session);
      if (!s) {
        return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      }
      const report = s.adapter.listAvailableActions
        ? s.adapter.listAvailableActions(s.state, s.tuning.getValues())
        : {
            availableActions: s.adapter.actions.map((a) => ({ kind: a.kind, action: a.example, label: a.description })),
            blockedActions: [],
          };
      return makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: report });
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
          return errorResponse(requestId, { code: 'SNAPSHOT_NOT_FOUND', message: `Snapshot "${options.fromSnapshot}" not found` }, s.id, s.revision);
        }
        baseline = snap.state;
      }
      const diff = computeStateDiff(baseline, s.state);
      return makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: diff, truncated: diff.truncated });
    },
    queryEvents(options) {
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(options.session);
      if (!s) return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      const cursor = Math.max(0, options.cursor ?? 0);
      const limit = Math.max(1, options.limit ?? 50);
      const slice = s.events.slice(cursor, cursor + limit);
      const nextCursor = cursor + slice.length < s.events.length ? cursor + slice.length : null;
      return makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: slice, truncated: nextCursor !== null, nextCursor });
    },
    queryLogs(options) {
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(options.session);
      if (!s) return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      const cursor = Math.max(0, options.cursor ?? 0);
      const limit = Math.max(1, options.limit ?? 50);
      const slice = s.logs.slice(cursor, cursor + limit);
      const nextCursor = cursor + slice.length < s.logs.length ? cursor + slice.length : null;
      return makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: slice, truncated: nextCursor !== null, nextCursor });
    },
    saveSnapshot(options) {
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(options.session);
      if (!s) return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      const fp = JSON.stringify({ op: 'saveSnapshot', name: options.name });
      const guard = checkWriteGuards(s, requestId, fp, options.expectedRevision);
      if (guard) return guard as ConsoleResponse<SessionSnapshotRecord>;
      s.revision += 1;
      const record = createSnapshotRecord(s, options.name);
      s.snapshots.set(options.name, record);
      const res = makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: record });
      cacheWrite(s, requestId, fp, res);
      return res;
    },
    loadSnapshot(options) {
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(options.session);
      if (!s) return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      const fp = JSON.stringify({ op: 'loadSnapshot', name: options.name });
      const guard = checkWriteGuards(s, requestId, fp, options.expectedRevision);
      if (guard) return guard as ConsoleResponse<SessionSummary>;
      const snap = s.snapshots.get(options.name);
      if (!snap) {
        return errorResponse(requestId, { code: 'SNAPSHOT_NOT_FOUND', message: `Snapshot "${options.name}" not found` }, s.id, s.revision);
      }
      if (snap.gameVersion !== s.adapter.gameVersion || snap.contentVersion !== s.adapter.contentVersion) {
        return errorResponse(requestId, {
          code: 'VERSION_MISMATCH',
          message: `Snapshot version (${snap.gameVersion}/${snap.contentVersion}) does not match adapter (${s.adapter.gameVersion}/${s.adapter.contentVersion})`,
        }, s.id, s.revision);
      }
      applyLoadedSnapshot(s, snap);
      const res = makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: summarize(s) });
      cacheWrite(s, requestId, fp, res);
      return res;
    },
    forkSnapshot(options) {
      const requestId = nextRequestId(options.requestId);
      const src = sessions.get(options.session);
      if (!src) return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      const fp = JSON.stringify({ op: 'forkSnapshot', name: options.name, newSession: options.newSession });
      const guard = checkWriteGuards(src, requestId, fp, options.expectedRevision);
      if (guard) return guard as ConsoleResponse<SessionSummary>;
      const snap = src.snapshots.get(options.name);
      if (!snap) {
        return errorResponse(requestId, { code: 'SNAPSHOT_NOT_FOUND', message: `Snapshot "${options.name}" not found` }, src.id, src.revision);
      }
      const newId = options.newSession ?? `${src.id}-fork-${++seq}`;
      if (sessions.has(newId)) return errorResponse(requestId, {
        code: 'REQUEST_CONFLICT', message: `Session "${newId}" already exists`,
      }, src.id, src.revision);
      const cloned = createForkedSession(src, snap, newId);
      sessions.set(newId, cloned);
      const res = makeResponse({ requestId, ok: true, session: newId, revision: 0, data: summarize(cloned) });
      cacheWrite(src, requestId, fp, res);
      return res;
    },
    tune(options) {
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(options.session);
      if (!s) return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
      if (options.op === 'list') {
        return makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: s.tuning.list({ group: options.group, tag: options.tag }) });
      }
      if (options.op === 'describe') {
        const def = options.id ? s.tuning.describe(options.id) : null;
        if (!def) {
          return errorResponse(requestId, { code: 'PARAMETER_VALIDATION_FAILED', message: `Unknown parameter "${String(options.id)}"` }, s.id, s.revision);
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
      if (options.op !== 'set' && options.op !== 'reset') {
        return errorResponse(requestId, { code: 'INVALID_PLAN', message: 'Invalid tune operation' }, s.id, s.revision);
      }
      // Clients may request a boundary, but only the game can actually cross it.
      const ids = options.op === 'set' ? Object.keys(options.overrides ?? {}) : options.ids ?? [];
      if (options.boundary && options.boundary !== 'immediate' && ids.some(id => s.tuning.describe(id)?.boundary !== options.boundary)) {
        return errorResponse(requestId, { code: 'INVALID_PLAN', message: 'Parameter boundary does not match schema' }, s.id, s.revision);
      }
      const result = options.op === 'set'
        ? s.tuning.set(options.overrides ?? {})
        : s.tuning.reset(options.ids, { boundary: 'immediate' });
      if (!result.ok) {
        const errRes = errorResponse(
          requestId,
          { code: 'PARAMETER_VALIDATION_FAILED', message: result.issues.map((i) => i.message).join('; '), details: result.issues },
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
      if (!s) return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${sessionId}"` });
      return makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data: buildSessionReproRecord(s) });
    },
    replayRecord(options) {
      const requestId = nextRequestId(options.requestId);
      const adapter = adapters.get(options.game);
      if (!adapter) return errorResponse(requestId, { code: 'GAME_NOT_FOUND', message: `Unknown game "${options.game}"` });
      return replayGameRecord({
        adapter,
        record: options.record,
        mode: options.mode,
        allowVersionMismatch: options.allowVersionMismatch,
        overrides: options.overrides,
        requestId,
      });
    },
    runDiagnostics(options) {
      const requestId = nextRequestId(options.requestId);
      const adapter = adapters.get(options.game);
      if (!adapter) return errorResponse(requestId, { code: 'GAME_NOT_FOUND', message: `Unknown game "${options.game}"` });
      let s: ManagedSession | null = null;
      if (options.session !== undefined) {
        s = sessions.get(options.session) ?? null;
        if (!s) {
          return errorResponse(requestId, {
            code: 'SESSION_NOT_FOUND',
            message: `Unknown session "${options.session}"`,
          });
        }
        if (s.adapter.id !== adapter.id) {
          return errorResponse(requestId, {
            code: 'INVALID_PLAN',
            message: `Session "${options.session}" belongs to game "${s.adapter.id}", not "${adapter.id}"`,
          }, s.id, s.revision);
        }
      }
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
            ? { code: 'VALIDATION_FAILED', message: `${failed.length} diagnostic check(s) failed`, details: failed }
            : undefined,
        data: { passed, failed, uncovered },
      });
    },
  };
  return manager;
}
