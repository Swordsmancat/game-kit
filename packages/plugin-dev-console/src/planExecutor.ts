/**
 * Pure restricted plan validator and executor.
 * Pre-validates the entire plan before executing any step; stops on first failed assertion
 * and emits a deterministic ReproRecord for headless or visual replay.
 * ZERO DOM / ZERO Node I/O.
 */
import { validateParameterOverrides, type ParameterValue, type TuningSession } from '@game-kit/plugin-tuning/pure';
import type { ReproCheckpoint, ReproRecord, ReproStep } from '@game-kit/sim-tools';
import {
  CONSOLE_PROTOCOL_VERSION,
  type ConsoleError,
  type ExecutionPlan,
  type GameAdapter,
  type PlanStep,
} from './protocol';
import { evaluateAssertion, parsePathSegments, VALID_ASSERTION_OPS } from './query';

export interface PlanValidationResult {
  readonly ok: boolean;
  readonly error?: ConsoleError;
}

export interface PlanExecutionResult<TState, TAction, TEvent, TCheckpoint> {
  readonly ok: boolean;
  readonly state: TState;
  readonly events: readonly TEvent[];
  readonly actionsExecuted: number;
  readonly planStepsCompleted: number;
  readonly snapshots: Readonly<Record<string, TState>>;
  readonly error?: ConsoleError;
  readonly repro: ReproRecord<TState, TAction, TCheckpoint>;
}

/** Validates the entire ExecutionPlan before mutating any session state. */
export function validateExecutionPlan<
  TState,
  TAction extends { readonly kind: string },
  TEvent,
  TCheckpoint,
>(
  adapter: GameAdapter<TState, TAction, TEvent, TCheckpoint>,
  plan: unknown,
  currentParams: Readonly<Record<string, ParameterValue>>,
): PlanValidationResult {
  if (typeof plan !== 'object' || plan === null || Array.isArray(plan)) {
    return {
      ok: false,
      error: { code: 'INVALID_PLAN', message: 'Plan must be a JSON object' },
    };
  }
  const rec = plan as ExecutionPlan<Record<string, unknown>>;
  if (rec.protocolVersion !== undefined && rec.protocolVersion !== CONSOLE_PROTOCOL_VERSION) {
    return {
      ok: false,
      error: {
        code: 'VERSION_MISMATCH',
        message: `Unsupported protocolVersion ${String(rec.protocolVersion)}; expected ${CONSOLE_PROTOCOL_VERSION}`,
      },
    };
  }
  if (!Array.isArray(rec.steps)) {
    return {
      ok: false,
      error: { code: 'INVALID_PLAN', message: 'Plan.steps must be an array' },
    };
  }
  if (rec.maxSteps !== undefined && (!Number.isInteger(rec.maxSteps) || rec.maxSteps < 0)) {
    return {
      ok: false,
      error: { code: 'INVALID_PLAN', message: 'Plan.maxSteps must be a non-negative integer' },
    };
  }
  if (rec.scenario !== undefined && !adapter.scenarios.some((s) => s.id === rec.scenario)) {
    return {
      ok: false,
      error: { code: 'SCENARIO_NOT_FOUND', message: `Unknown scenario "${rec.scenario}"` },
    };
  }

  let simulatedParams: Record<string, ParameterValue> = { ...currentParams };
  if (rec.overrides !== undefined) {
    const check = validateParameterOverrides(adapter.parameters, simulatedParams, rec.overrides);
    if (!check.ok) {
      return {
        ok: false,
        error: {
          code: 'PARAMETER_VALIDATION_FAILED',
          message: check.issues.map((i) => i.message).join('; '),
          details: check.issues,
        },
      };
    }
    simulatedParams = { ...simulatedParams, ...rec.overrides };
  }

  const actionMap = new Map(adapter.actions.map((a) => [a.kind, a]));
  for (let i = 0; i < rec.steps.length; i += 1) {
    const step = rec.steps[i] as PlanStep<Record<string, unknown>> | null | undefined;
    const planStep = i + 1;
    if (typeof step !== 'object' || step === null || Array.isArray(step)) {
      return {
        ok: false,
        error: { code: 'INVALID_PLAN', planStep, message: `Plan step ${planStep} must be an object` },
      };
    }

    const keys = Object.keys(step).filter((k) => k === 'action' || k === 'snapshot' || k === 'assert' || k === 'tune');
    if (keys.length !== 1) {
      return {
        ok: false,
        error: {
          code: 'INVALID_PLAN',
          planStep,
          message: `Plan step ${planStep} must contain exactly one of action|snapshot|assert|tune`,
        },
      };
    }

    if ('action' in step) {
      const act = step.action;
      if (typeof act !== 'object' || act === null || typeof act.kind !== 'string') {
        return {
          ok: false,
          error: { code: 'INVALID_ACTION', planStep, message: `Plan step ${planStep} action must have a string kind` },
        };
      }
      const spec = actionMap.get(act.kind);
      if (!spec) {
        return {
          ok: false,
          error: {
            code: 'INVALID_ACTION',
            planStep,
            message: `Unregistered action kind "${act.kind}" for game "${adapter.id}"`,
          },
        };
      }
      const validationErr = spec.validate?.(act);
      if (validationErr) {
        return {
          ok: false,
          error: { code: 'INVALID_ACTION', planStep, message: validationErr },
        };
      }
    } else if ('snapshot' in step) {
      if (typeof step.snapshot !== 'string' || step.snapshot.trim().length === 0) {
        return {
          ok: false,
          error: { code: 'INVALID_PLAN', planStep, message: `Plan step ${planStep} snapshot name must be a non-empty string` },
        };
      }
    } else if ('assert' in step) {
      const assertion = step.assert;
      if (typeof assertion !== 'object' || assertion === null) {
        return {
          ok: false,
          error: { code: 'INVALID_PLAN', planStep, message: `Plan step ${planStep} assert must be an object` },
        };
      }
      if (!parsePathSegments(assertion.path)) {
        return {
          ok: false,
          error: {
            code: 'INVALID_PATH',
            planStep,
            path: String(assertion.path),
            message: `Invalid or forbidden assertion path "${String(assertion.path)}"`,
          },
        };
      }
      if (!VALID_ASSERTION_OPS.has(assertion.op)) {
        return {
          ok: false,
          error: {
            code: 'INVALID_PLAN',
            planStep,
            message: `Unsupported assertion op "${String(assertion.op)}"`,
          },
        };
      }
    } else if ('tune' in step) {
      const check = validateParameterOverrides(adapter.parameters, simulatedParams, step.tune);
      if (!check.ok) {
        return {
          ok: false,
          error: {
            code: 'PARAMETER_VALIDATION_FAILED',
            planStep,
            message: check.issues.map((iss) => iss.message).join('; '),
            details: check.issues,
          },
        };
      }
      simulatedParams = { ...simulatedParams, ...step.tune };
    }
  }

  return { ok: true };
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
  readonly onSnapshot?: (name: string, state: TState, actionIndex: number) => void;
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

  let actionsExecuted = 0;
  let planStepsCompleted = 0;

  const buildRepro = (): ReproRecord<TState, TAction, TCheckpoint> => ({
    gameVersion: adapter.gameVersion,
    contentVersion: adapter.contentVersion,
    sceneId: options.sceneId,
    seed: options.seed,
    initialState: options.initialState,
    steps: reproSteps,
    checkpoints,
  });

  for (let i = 0; i < plan.steps.length; i += 1) {
    const planStep = i + 1;
    if (options.signal?.aborted) {
      return {
        ok: false,
        state,
        events,
        actionsExecuted,
        planStepsCompleted,
        snapshots,
        error: { code: 'CANCELLED', planStep, actionIndex: actionsExecuted, message: 'Plan execution cancelled' },
        repro: buildRepro(),
      };
    }
    if (nowMs() - startMs > timeoutMs) {
      return {
        ok: false,
        state,
        events,
        actionsExecuted,
        planStepsCompleted,
        snapshots,
        error: {
          code: 'TIME_LIMIT_EXCEEDED',
          planStep,
          actionIndex: actionsExecuted,
          message: `Plan execution exceeded timeout (${timeoutMs}ms)`,
        },
        repro: buildRepro(),
      };
    }

    const step = plan.steps[i]!;
    if ('action' in step) {
      if (actionsExecuted >= maxSteps) {
        return {
          ok: false,
          state,
          events,
          actionsExecuted,
          planStepsCompleted,
          snapshots,
          error: {
            code: 'STEP_LIMIT_EXCEEDED',
            planStep,
            actionIndex: actionsExecuted,
            message: `Exceeded maxSteps (${maxSteps})`,
          },
          repro: buildRepro(),
        };
      }
      tuning.advanceBoundary('nextAction');
      const outcome = adapter.applyAction(state, step.action, tuning.getValues());
      state = outcome.state;
      events.push(...outcome.events);
      actionsExecuted += 1;
      reproSteps.push({ input: step.action });
      checkpoints.push({ stepIndex: actionsExecuted, value: adapter.extractCheckpoint(state) });
    } else if ('snapshot' in step) {
      snapshots[step.snapshot] = state;
      options.onSnapshot?.(step.snapshot, state, actionsExecuted);
    } else if ('tune' in step) {
      const res = tuning.set(step.tune, { boundary: 'immediate' });
      if (!res.ok) {
        return {
          ok: false,
          state,
          events,
          actionsExecuted,
          planStepsCompleted,
          snapshots,
          error: {
            code: 'PARAMETER_VALIDATION_FAILED',
            planStep,
            actionIndex: actionsExecuted,
            message: res.issues.map((iss) => iss.message).join('; '),
            details: res.issues,
          },
          repro: buildRepro(),
        };
      }
    } else if ('assert' in step) {
      const evalRes = evaluateAssertion(state, step.assert);
      if (!evalRes.ok) {
        return {
          ok: false,
          state,
          events,
          actionsExecuted,
          planStepsCompleted,
          snapshots,
          error: {
            code: 'ASSERTION_FAILED',
            planStep,
            actionIndex: actionsExecuted,
            path: step.assert.path,
            expected: step.assert.value,
            actual: evalRes.actual,
            message: evalRes.message,
          },
          repro: buildRepro(),
        };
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
    repro: buildRepro(),
  };
}
