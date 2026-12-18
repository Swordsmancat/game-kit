/**
 * Pure, zero-DOM unified reproduction record and headless replay verifier.
 * Shared across turn-based 2D, realtime 2D, and 3D exploration slices so any failure
 * can be replayed deterministically and located to the first state divergence.
 */

export interface ReproCheckpoint<TCheckpoint = unknown> {
  readonly stepIndex: number;
  readonly value: TCheckpoint;
}

export interface ReproStep<TInput, TExternal = unknown> {
  readonly input: TInput;
  /** Declared external outcomes (e.g. physics raycast/platform result) injected deterministically on replay. */
  readonly external?: TExternal;
  /** Effective parameter overrides active for this step when mid-run tuning changed. */
  readonly tuningOverrides?: Readonly<Record<string, unknown>>;
}

export interface ReproRecord<TState, TInput, TCheckpoint = unknown, TExternal = unknown> {
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly sceneId: string;
  readonly seed: number;
  readonly initialState: TState;
  readonly steps: readonly ReproStep<TInput, TExternal>[];
  readonly checkpoints: readonly ReproCheckpoint<TCheckpoint>[];
  readonly configHash?: string;
  readonly initialOverrides?: Readonly<Record<string, unknown>>;
  /** Parameter changes after the last recorded input and queued for a later boundary. */
  readonly finalOverrides?: Readonly<Record<string, unknown>>;
  readonly pendingOverrides?: Readonly<Record<string, unknown>>;
  readonly origin?: string;
}

export interface ReproDivergence<TCheckpoint = unknown> {
  readonly stepIndex: number;
  readonly expected: TCheckpoint;
  readonly actual: TCheckpoint;
}

export interface ReproReplayResult<TState, TCheckpoint = unknown> {
  readonly ok: boolean;
  readonly finalState: TState;
  readonly executedSteps: number;
  readonly firstDivergence: ReproDivergence<TCheckpoint> | null;
}

export type ReproReducer<TState, TInput, TExternal = unknown> = (
  state: TState,
  input: TInput,
  external: TExternal | undefined,
  stepIndex: number,
) => TState;

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const recA = a as Record<string, unknown>;
    const recB = b as Record<string, unknown>;
    const keysA = Object.keys(recA);
    const keysB = Object.keys(recB);
    if (keysA.length !== keysB.length) return false;
    for (const k of keysA) {
      if (!Object.prototype.hasOwnProperty.call(recB, k)) return false;
      if (!deepEqual(recA[k], recB[k])) return false;
    }
    return true;
  }
  return false;
}

/**
 * Replays a `ReproRecord` headlessly and checks every recorded checkpoint.
 * Stops at the first diverging checkpoint so callers immediately see the exact step and diff.
 */
export function replayRepro<TState, TInput, TCheckpoint = TState, TExternal = unknown>(
  record: ReproRecord<TState, TInput, TCheckpoint, TExternal>,
  reducer: ReproReducer<TState, TInput, TExternal>,
  extractCheckpoint: (state: TState) => TCheckpoint,
): ReproReplayResult<TState, TCheckpoint> {
  const checkpointByStep = new Map<number, TCheckpoint>();
  for (const cp of record.checkpoints) {
    checkpointByStep.set(cp.stepIndex, cp.value);
  }

  let state = record.initialState;
  if (checkpointByStep.has(0)) {
    const expected = checkpointByStep.get(0)!;
    const actual = extractCheckpoint(state);
    if (!deepEqual(expected, actual)) {
      return {
        ok: false,
        finalState: state,
        executedSteps: 0,
        firstDivergence: { stepIndex: 0, expected, actual },
      };
    }
  }

  for (let i = 0; i < record.steps.length; i += 1) {
    const step = record.steps[i]!;
    const stepNumber = i + 1;
    state = reducer(state, step.input, step.external, stepNumber);
    if (checkpointByStep.has(stepNumber)) {
      const expected = checkpointByStep.get(stepNumber)!;
      const actual = extractCheckpoint(state);
      if (!deepEqual(expected, actual)) {
        return {
          ok: false,
          finalState: state,
          executedSteps: stepNumber,
          firstDivergence: { stepIndex: stepNumber, expected, actual },
        };
      }
    }
  }

  return {
    ok: true,
    finalState: state,
    executedSteps: record.steps.length,
    firstDivergence: null,
  };
}

/** Serializes a repro record to compact JSON for bug reports, CI artifacts, or workbench URLs. */
export function serializeRepro<TState, TInput, TCheckpoint, TExternal>(
  record: ReproRecord<TState, TInput, TCheckpoint, TExternal>,
): string {
  return JSON.stringify(record);
}

/** Parses and validates the structural envelope of a serialized repro record. */
export function parseRepro<TState, TInput, TCheckpoint = unknown, TExternal = unknown>(
  raw: string,
): ReproRecord<TState, TInput, TCheckpoint, TExternal> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    const rec = parsed as Record<string, unknown>;
    if (
      typeof rec.gameVersion !== 'string' ||
      typeof rec.contentVersion !== 'string' ||
      typeof rec.sceneId !== 'string' ||
      typeof rec.seed !== 'number' ||
      !('initialState' in rec) ||
      !Array.isArray(rec.steps) ||
      !Array.isArray(rec.checkpoints)
    ) {
      return null;
    }
    return parsed as ReproRecord<TState, TInput, TCheckpoint, TExternal>;
  } catch {
    return null;
  }
}
