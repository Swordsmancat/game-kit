/**
 * Pure restricted plan executor.
 * Executes validated steps, tracks per-step tuning overrides for faithful replay,
 * stops on first failed assertion, and records checkpoints.
 * ZERO DOM / ZERO Node I/O.
 */
import type { TuningSession } from '@game-kit/plugin-tuning/pure';
import type { ReproCheckpoint, ReproRecord, ReproStep } from '@game-kit/sim-tools';
import type { ConsoleError, ExecutionPlan, GameAdapter } from './protocol';
import { evaluateAssertion } from './query';
export { validateExecutionPlan, type PlanValidationResult } from './planValidator';

export interface PlanExecutionResult<TState, TAction, TEvent, TCheckpoint> {
  readonly ok: boolean;
  readonly state: TState;
  readonly events: readonly TEvent[];
  readonly actionsExecuted: number;
  readonly planStepsCompleted: number;
  readonly snapshots: Readonly<Record<string, TState>>;
  readonly error?: ConsoleError;
  readonly steps: readonly ReproStep<TAction>[];
  readonly checkpoints: readonly ReproCheckpoint<TCheckpoint>[];
  readonly repro: ReproRecord<TState, TAction, TCheckpoint>;
}

export interface ExecutePlanRuntimeOptions<
  TState,
  TAction extends { readonly kind: string },
  TEvent,
  TCheckpoint,
> {
  readonly adapter: GameAdapter<TState, TAction, TEvent, TCheckpoint>;
  readonly initialState: TState;
  readonly seed: number;
  readonly sceneId: string;
  readonly tuning: TuningSession;
  readonly plan: ExecutionPlan<TAction>;
  readonly onSnapshot?: (
    name: string,
    state: TState,
    actionIndex: number,
    stepsSoFar: readonly ReproStep<TAction>[],
    checkpointsSoFar: readonly ReproCheckpoint<TCheckpoint>[],
    eventsSoFar: readonly TEvent[],
  ) => void;
  readonly signal?: { readonly aborted: boolean };
  readonly nowMs?: () => number;
}

export function executeValidatedPlan<
  TState,
  TAction extends { readonly kind: string },
  TEvent,
  TCheckpoint,
>(
  options: ExecutePlanRuntimeOptions<TState, TAction, TEvent, TCheckpoint>,
): PlanExecutionResult<TState, TAction, TEvent, TCheckpoint> {
  const { adapter, tuning, plan } = options;
  const maxSteps = plan.maxSteps ?? 1000;
  const timeoutMs = plan.timeoutMs ?? 15_000;
  const nowMs = options.nowMs ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const startMs = nowMs();

  let state = options.initialState;
  const events: TEvent[] = [];
  const snapshots: Record<string, TState> = {};
  const reproSteps: ReproStep<TAction>[] = [];
  const checkpoints: ReproCheckpoint<TCheckpoint>[] = [
    { stepIndex: 0, value: adapter.extractCheckpoint(state) },
  ];
  const startSnap = tuning.snapshot();
  let lastHash = startSnap.hash;

  let actionsExecuted = 0;
  let planStepsCompleted = 0;

  const buildRepro = (): ReproRecord<TState, TAction, TCheckpoint> => ({
    gameVersion: adapter.gameVersion,
    contentVersion: adapter.contentVersion,
    sceneId: options.sceneId,
    seed: options.seed,
    configHash: tuning.snapshot().hash,
    initialOverrides: { ...startSnap.activeOverrides },
    initialState: options.initialState,
    steps: reproSteps,
    checkpoints,
  });

  const fail = (error: ConsoleError): PlanExecutionResult<TState, TAction, TEvent, TCheckpoint> => ({
    ok: false,
    state,
    events,
    actionsExecuted,
    planStepsCompleted,
    snapshots,
    error,
    steps: reproSteps,
    checkpoints,
    repro: buildRepro(),
  });

  for (let i = 0; i < plan.steps.length; i += 1) {
    const planStep = i + 1;
    if (options.signal?.aborted) {
      return fail({ code: 'CANCELLED', planStep, actionIndex: actionsExecuted, message: 'Plan execution cancelled' });
    }
    if (nowMs() - startMs > timeoutMs) {
      return fail({
        code: 'TIME_LIMIT_EXCEEDED',
        planStep,
        actionIndex: actionsExecuted,
        message: `Plan execution exceeded timeout (${timeoutMs}ms)`,
      });
    }

    const step = plan.steps[i]!;
    if ('action' in step) {
      if (actionsExecuted >= maxSteps) {
        return fail({
          code: 'STEP_LIMIT_EXCEEDED',
          planStep,
          actionIndex: actionsExecuted,
          message: `Exceeded maxSteps (${maxSteps})`,
        });
      }
      tuning.advanceBoundary('nextAction');
      const currentSnap = tuning.snapshot();
      const tuningChanged = currentSnap.hash !== lastHash;
      lastHash = currentSnap.hash;
      const outcome = adapter.applyAction(state, step.action, currentSnap.values);
      state = outcome.state;
      events.push(...outcome.events);
      actionsExecuted += 1;
      reproSteps.push(
        tuningChanged
          ? { input: step.action, tuningOverrides: { ...currentSnap.activeOverrides } }
          : { input: step.action },
      );
      checkpoints.push({ stepIndex: actionsExecuted, value: adapter.extractCheckpoint(state) });
    } else if ('snapshot' in step) {
      snapshots[step.snapshot] = state;
      options.onSnapshot?.(step.snapshot, state, actionsExecuted, reproSteps, checkpoints, events);
    } else if ('tune' in step) {
      const res = tuning.set(step.tune, { boundary: 'immediate' });
      if (!res.ok) {
        return fail({
          code: 'PARAMETER_VALIDATION_FAILED',
          planStep,
          actionIndex: actionsExecuted,
          message: res.issues.map((iss) => iss.message).join('; '),
          details: res.issues,
        });
      }
    } else if ('assert' in step) {
      const evalRes = evaluateAssertion(state, step.assert);
      if (!evalRes.ok) {
        return fail({
          code: 'ASSERTION_FAILED',
          planStep,
          actionIndex: actionsExecuted,
          path: step.assert.path,
          expected: step.assert.value,
          actual: evalRes.actual,
          message: evalRes.message,
        });
      }
    }
    planStepsCompleted = planStep;
  }

  return {
    ok: true,
    state,
    events,
    actionsExecuted,
    planStepsCompleted,
    snapshots,
    steps: reproSteps,
    checkpoints,
    repro: buildRepro(),
  };
}
