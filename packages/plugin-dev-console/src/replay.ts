/**
 * Tuning-aware ReproRecord builder and strict replay engine.
 * Preserves initialOverrides and per-step tuningOverrides so mid-run parameter changes
 * replay with exact determinism.
 */
import { createTuningSession, type ParameterValue } from '@game-kit/plugin-tuning/pure';
import { replayRepro, type ReproRecord } from '@game-kit/sim-tools';
import type { ConsoleMode, ConsoleResponse, GameAdapter } from './protocol';
import type { ManagedSession } from './sessionTypes';
import { errorResponse, makeResponse } from './writeGuards';

export function buildSessionReproRecord(s: ManagedSession): ReproRecord<unknown, unknown, unknown> {
  return {
    gameVersion: s.adapter.gameVersion,
    contentVersion: s.adapter.contentVersion,
    sceneId: s.scenarioId,
    seed: s.seed,
    origin: s.origin,
    configHash: s.tuning.snapshot().hash,
    initialOverrides: { ...s.initialOverrides },
    initialState: s.initialState,
    steps: [...s.steps],
    checkpoints: [...s.checkpoints],
  };
}

export function replayGameRecord(options: {
  readonly adapter: GameAdapter;
  readonly record: ReproRecord<unknown, { readonly kind: string }, unknown>;
  readonly mode?: ConsoleMode;
  readonly allowVersionMismatch?: boolean;
  readonly overrides?: Readonly<Record<string, ParameterValue>>;
  readonly requestId: string;
}): ConsoleResponse<unknown> {
  const { adapter, record, requestId } = options;
  const requestedMode: ConsoleMode = options.mode ?? 'replay';
  if (!adapter.modes.includes(requestedMode)) {
    return errorResponse(requestId, {
      code: 'UNSUPPORTED_CAPABILITY',
      message: `Game "${adapter.id}" does not support replay mode "${requestedMode}"`,
    });
  }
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

  const baseOverrides: Record<string, ParameterValue> = {
    ...((record.initialOverrides ?? {}) as Record<string, ParameterValue>),
    ...(options.overrides ?? {}),
  };
  let tuning;
  try {
    tuning = createTuningSession(adapter.parameters, baseOverrides);
  } catch (err) {
    return errorResponse(requestId, {
      code: 'PARAMETER_VALIDATION_FAILED',
      message: err instanceof Error ? err.message : String(err),
    });
  }

  const replay = replayRepro(
    record,
    (st, action, _ext, stepNumber) => {
      const step = record.steps[stepNumber - 1];
      if (step?.tuningOverrides) {
        tuning.reset(undefined, { boundary: 'reload' });
        const stepOverrides = step.tuningOverrides as Record<string, ParameterValue>;
        if (Object.keys(stepOverrides).length > 0) {
          tuning.set(stepOverrides, { boundary: 'reload' });
        }
      }
      return adapter.applyAction(st, action, tuning.getValues()).state;
    },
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
      mode: requestedMode,
      verifiedCheckpoints: hasCheckpoints,
      note: hasCheckpoints ? undefined : 'Executed without checkpoints; consistency cannot be declared.',
    },
  });
}
