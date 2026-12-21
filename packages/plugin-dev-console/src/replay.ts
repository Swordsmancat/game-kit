import { createMemoryStorage } from '@game-kit/core';
import { buildDefaultValues, createTuningSession, type ParameterValue, type TuningSession } from '@game-kit/plugin-tuning/pure';
import {
  replayPlayable, replayRepro, type PlayableEvidence, type PlayableGoal, type ReproRecord, type ReproReplayResult,
} from '@game-kit/sim-tools';
import { deepEqual } from './query';
import { validateExecutionPlan } from './planValidator';
import type { ConsoleMode, ConsoleResponse, GameAdapter } from './protocol';
import type { ManagedSession } from './sessionTypes';
import { errorResponse, makeResponse } from './writeGuards';

type RecordData = ReproRecord<unknown, { readonly kind: string }, unknown>;
type Overrides = Readonly<Record<string, ParameterValue>>;

export function buildSessionReproRecord(s: ManagedSession): RecordData {
  const snap = s.tuning.snapshot();
  return {
    gameVersion: s.adapter.gameVersion,
    contentVersion: s.adapter.contentVersion,
    sceneId: s.scenarioId,
    seed: s.seed,
    origin: s.origin,
    configHash: snap.hash,
    initialOverrides: s.initialOverrides,
    ...(snap.hash === s.recordedHash ? {} : { finalOverrides: snap.activeOverrides }),
    ...(Object.keys(snap.pendingOverrides).length ? { pendingOverrides: snap.pendingOverrides } : {}),
    initialState: s.initialState,
    steps: [...s.steps],
    checkpoints: [...s.checkpoints],
  };
}

export interface ReplayGameData extends ReproReplayResult<unknown> {
  readonly mode: ConsoleMode;
  readonly configHash: string;
  readonly verifiedCheckpoints: boolean;
  readonly note?: string;
  readonly playable?: PlayableEvidence;
}

interface ReplayOptions {
  readonly adapter: GameAdapter;
  readonly record: RecordData;
  readonly mode?: ConsoleMode;
  readonly allowVersionMismatch?: boolean;
  readonly overrides?: Overrides;
  readonly playableGoals?: readonly PlayableGoal<unknown>[];
  readonly requestId: string;
}

/** Verify in isolation. Never modify the live session until all checks have succeeded. */
function verify(options: ReplayOptions, target?: ManagedSession): ConsoleResponse<ReplayGameData> {
  const { adapter, record, requestId } = options;
  const mode: ConsoleMode = options.mode ?? 'replay';
  const invalid = (message: string) => errorResponse(requestId, { code: 'INVALID_PLAN', message });
  if (options.playableGoals && (options.allowVersionMismatch || options.overrides)) {
    return invalid('Playable evidence requires strict replay with the recorded parameters');
  }
  if (mode !== 'replay' || !adapter.modes.includes(mode)) {
    return errorResponse(requestId, { code: 'UNSUPPORTED_CAPABILITY', message: `Unsupported replay mode "${mode}"` });
  }
  if (!record || !Array.isArray(record.steps) || !Array.isArray(record.checkpoints) ||
      typeof record.gameVersion !== 'string' || typeof record.contentVersion !== 'string' ||
      typeof record.sceneId !== 'string' || !Number.isSafeInteger(record.seed) || record.initialState == null ||
      (adapter.validateState && adapter.validateState(record.initialState) === null)) {
    return invalid('Invalid replay envelope or initial state');
  }
  if (!options.allowVersionMismatch && (record.gameVersion !== adapter.gameVersion || record.contentVersion !== adapter.contentVersion)) {
    return errorResponse(requestId, { code: 'VERSION_MISMATCH', message: 'Replay game or content version mismatch',
      expected: { gameVersion: adapter.gameVersion, contentVersion: adapter.contentVersion },
      actual: { gameVersion: record.gameVersion, contentVersion: record.contentVersion } });
  }
  const seen = new Set<number>();
  for (const cp of record.checkpoints) {
    if (!cp || !Number.isInteger(cp.stepIndex) || cp.stepIndex < 0 || cp.stepIndex > record.steps.length ||
        seen.has(cp.stepIndex) || !('value' in cp)) return invalid('Invalid or duplicate checkpoint');
    seen.add(cp.stepIndex);
  }
  const validation = validateExecutionPlan(adapter, {
    scenario: record.sceneId, seed: record.seed, steps: record.steps.map(step => ({ action: step?.input })),
  }, {});
  if (!validation.ok) return errorResponse(requestId, validation.error!);

  // The recorded overrides are complete replacements, including an empty object after reset.
  const changes = new Map<number, TuningSession>();
  let tuning: TuningSession;
  let finalTuning: TuningSession;
  let recordedHash: string;
  const load = (values: RecordData['initialOverrides'], pending?: RecordData['pendingOverrides']) => {
    for (const patch of [values, pending]) {
      if (patch !== undefined && (!patch || typeof patch !== 'object' || Array.isArray(patch))) {
        throw new Error('Invalid replay parameter object');
      }
    }
    return createTuningSession(adapter.parameters, values as Overrides, pending as Overrides);
  };
  try {
    const initial = load(record.initialOverrides);
    tuning = options.overrides ? load({ ...initial.getValues(), ...options.overrides }) : initial;
    let last = tuning;
    for (const [i, step] of record.steps.entries()) {
      if (step.tuningOverrides !== undefined) {
        last = load(step.tuningOverrides);
        changes.set(i + 1, last);
      }
    }
    recordedHash = last.snapshot().hash;
    finalTuning = load(record.finalOverrides === undefined ? last.snapshot().activeOverrides : record.finalOverrides, record.pendingOverrides);
  } catch (err) {
    return errorResponse(requestId, { code: 'PARAMETER_VALIDATION_FAILED', message: err instanceof Error ? err.message : String(err) });
  }
  const configHash = finalTuning.snapshot().hash;
  if (!options.allowVersionMismatch && record.configHash !== undefined && record.configHash !== configHash) {
    return errorResponse(requestId, { code: 'VERSION_MISMATCH', message: 'Replay configuration hash mismatch', expected: record.configHash, actual: configHash });
  }
  const events: unknown[] = [];
  let synthetic = record.origin === 'synthetic';
  const paramsAt = (step: number) => {
    tuning = changes.get(step) ?? tuning;
    return tuning.getValues();
  };
  const apply = (state: unknown, action: { readonly kind: string }, params: Overrides) => {
    const next = adapter.applyAction(state, action, params);
    if (target) events.push(...next.events);
    return next.state;
  };
  const checkpoint = (state: unknown) => adapter.extractCheckpoint(state);
  const run = () => {
    if (!options.playableGoals) {
      return replayRepro(record, (state, action, _external, step) => {
        synthetic ||= adapter.isSyntheticAction?.(action) === true;
        return apply(state, action, paramsAt(step));
      }, checkpoint);
    }
    const scenario = adapter.scenarios.find(candidate => candidate.id === record.sceneId)!;
    const defaults = buildDefaultValues(adapter.parameters);
    const list = adapter.listAvailableActions;
    return replayPlayable(record, {
      goals: options.playableGoals, equal: deepEqual, defaults, paramsAt, apply, checkpoint,
      initialState: () => scenario.createInitialState(record.seed, defaults, createMemoryStorage()),
      isLegal: adapter.isLegalAction ?? (list && ((state, action, params) =>
        list(state, params).availableActions.some(entry => deepEqual(entry.action, action)))),
      isRestart: action => adapter.actionBoundary?.(action) === 'nextRun',
      isSynthetic: adapter.isSyntheticAction, isTerminal: adapter.isTerminal, isWin: adapter.isWin,
    });
  };
  const replay = run();
  if (target && replay.ok) {
    target.previousState = target.state;
    target.state = replay.finalState;
    target.initialState = record.initialState;
    target.initialOverrides = (record.initialOverrides ?? {}) as Overrides;
    target.scenarioId = record.sceneId;
    target.origin = synthetic ? 'synthetic' : 'replay';
    target.seed = record.seed;
    target.storage = createMemoryStorage();
    target.recordedHash = recordedHash;
    target.tuning = finalTuning;
    target.actionIndex = record.steps.length;
    target.steps.length = target.checkpoints.length = target.events.length = 0;
    for (const step of record.steps) target.steps.push(step);
    for (const cp of record.checkpoints) target.checkpoints.push(cp);
    for (const event of events) target.events.push(event);
    target.revision += 1;
  }
  const diff = replay.firstDivergence;
  return makeResponse({ requestId, ok: replay.ok,
    error: diff ? { code: 'ASSERTION_FAILED', actionIndex: diff.stepIndex, expected: diff.expected, actual: diff.actual,
      message: `Replay diverged at step ${diff.stepIndex}` } : undefined,
    data: { ...replay, mode, configHash, verifiedCheckpoints: replay.ok && seen.size > 0,
      note: seen.size ? undefined : 'Executed without checkpoints. Consistency cannot be declared.' },
  });
}

export function replayGameRecord(options: ReplayOptions): ConsoleResponse<ReplayGameData> {
  return verify(options);
}

export function restoreSessionRecord(session: ManagedSession, record: RecordData, requestId: string): ConsoleResponse<never> | null {
  const result = verify({ adapter: session.adapter, record, requestId }, session);
  return result.ok ? null : errorResponse(requestId, result.error!, session.id, session.revision);
}
