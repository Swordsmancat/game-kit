/**
 * Pure pre-execution plan validator.
 * Validates protocolVersion, scenario, overrides, action schemas, assertion paths, and inline tuning
 * before any session state is mutated.
 * ZERO DOM / ZERO Node I/O.
 */
import { validateParameterOverrides, type ParameterValue } from '@game-kit/plugin-tuning/pure';
import {
  CONSOLE_PROTOCOL_VERSION,
  type ConsoleError,
  type ExecutionPlan,
  type GameAdapter,
  type PlanStep,
} from './protocol';
import { parsePathSegments, VALID_ASSERTION_OPS } from './query';

export interface PlanValidationResult {
  readonly ok: boolean;
  readonly error?: ConsoleError;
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
  pendingParams?: Readonly<Record<string, ParameterValue>>,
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

  if (rec.seed !== undefined && (!Number.isSafeInteger(rec.seed) || rec.seed < 0 || rec.seed > 0xffffffff)) {
    return { ok: false, error: { code: 'INVALID_PLAN', message: 'Plan.seed must be an unsigned 32-bit integer' } };
  }
  if (rec.timeoutMs !== undefined && (!Number.isFinite(rec.timeoutMs) || rec.timeoutMs <= 0)) {
    return { ok: false, error: { code: 'INVALID_PLAN', message: 'Plan.timeoutMs must be positive' } };
  }
  let simulatedParams: Readonly<Record<string, ParameterValue>> = pendingParams && Object.keys(pendingParams).length
    ? { ...currentParams, ...pendingParams } : currentParams;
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
    if (keys.length !== 1 || Object.keys(step).length !== 1) {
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
      if (assertion.op !== 'exists' && !('value' in assertion)) {
        return { ok: false, error: { code: 'INVALID_PLAN', planStep, message: 'Assertion requires a value' } };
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
