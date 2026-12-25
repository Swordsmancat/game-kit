/**
 * Pure translation layer mapping a PersonaProfile into executable rule-layer constraints
 * (`HumanizedPolicyOptions`, `OperationMargin` pointer physics, and `RedTeamLookahead` budgets).
 * ZERO DOM / ZERO Node I/O.
 */
import type { HumanizedPolicyOptions } from '../balance/humanizedPolicy';
import { getPersonaProfile } from './catalog';
import type { PersonaId, PersonaProfile } from './types';

export interface PersonaPointerSpec {
  readonly maxSpeedPerSecond: number;
  readonly aimErrorRadius: number;
}

export interface PersonaRedTeamBudget {
  readonly depth: 1 | 2;
  readonly maxBranchSamples: number;
  readonly rolloutSteps: number;
  readonly maxEvalsPerDecision: number;
}

export interface PersonaExecutionSpec {
  readonly personaId: PersonaId;
  readonly stepMs: number;
  readonly humanizedTiming: Pick<
    HumanizedPolicyOptions<unknown, unknown>,
    'id' | 'delaySteps' | 'mistakeRate' | 'minActionIntervalSteps' | 'softmaxTemperature' | 'evalNoiseStdDev'
  >;
  readonly pointer: PersonaPointerSpec;
  readonly redTeamBudget: PersonaRedTeamBudget | null;
  readonly blindToHiddenInfo: boolean;
  readonly readingBudgetChars: number;
  readonly patienceSecondsBeforeFirstPayoff: number;
  readonly playstyleFlags: readonly string[];
}

function resolvePersona(personaOrId: PersonaProfile | PersonaId): PersonaProfile {
  return typeof personaOrId === 'string' ? getPersonaProfile(personaOrId) : personaOrId;
}

function assertPositiveStepMs(stepMs: number): void {
  if (!Number.isFinite(stepMs) || stepMs <= 0) {
    throw new RangeError(`Expected positive finite stepMs, received ${String(stepMs)}`);
  }
}

/**
 * Converts a persona's human timing & decision noise profile into deterministic
 * `createHumanizedPolicy` options for a given simulation step duration (`stepMs`).
 */
export function mapPersonaToHumanizedOptions<TState, TAction>(
  personaOrId: PersonaProfile | PersonaId,
  options: { readonly stepMs: number; readonly idPrefix?: string },
): Pick<
  HumanizedPolicyOptions<TState, TAction>,
  'id' | 'delaySteps' | 'mistakeRate' | 'minActionIntervalSteps' | 'softmaxTemperature' | 'evalNoiseStdDev'
> {
  assertPositiveStepMs(options.stepMs);
  const persona = resolvePersona(personaOrId);
  const { behavior } = persona;
  const delaySteps = Math.max(0, Math.round(behavior.reactionDelayMs / options.stepMs));
  const minActionIntervalSteps = Math.max(1, Math.round(behavior.minActionIntervalMs / options.stepMs));
  const id = options.idPrefix ? `${options.idPrefix}:${persona.id}` : `persona:${persona.id}`;

  return {
    id,
    delaySteps,
    mistakeRate: behavior.mistakeRate,
    minActionIntervalSteps,
    softmaxTemperature: behavior.softmaxTemperature,
    evalNoiseStdDev: behavior.evalNoiseStdDev,
  };
}

/**
 * Converts a persona's motor profile into `runOperationMargin` pointer constraints.
 */
export function mapPersonaToPointerConstraints(
  personaOrId: PersonaProfile | PersonaId,
): PersonaPointerSpec {
  const persona = resolvePersona(personaOrId);
  return {
    maxSpeedPerSecond: persona.behavior.maxPointerSpeedPxPerSec,
    aimErrorRadius: persona.behavior.aimErrorRadiusPx,
  };
}

/**
 * Converts a persona's lookahead depth into a bounded `createLookaheadRedTeamPolicy` budget.
 * Returns null for purely reactive / non-lookahead personas (`lookaheadDepth === 0`).
 */
export function mapPersonaToRedTeamBudget(
  personaOrId: PersonaProfile | PersonaId,
): PersonaRedTeamBudget | null {
  const persona = resolvePersona(personaOrId);
  const depth = persona.behavior.lookaheadDepth;
  if (depth === 0) return null;
  if (depth === 1) {
    return {
      depth: 1,
      maxBranchSamples: 6,
      rolloutSteps: 1,
      maxEvalsPerDecision: 24,
    };
  }
  return {
    depth: 2,
    maxBranchSamples: 8,
    rolloutSteps: 2,
    maxEvalsPerDecision: 48,
  };
}

/**
 * Produces the complete unified execution contract for a persona, usable by both
 * headless `sim-tools` policies and live browser playtest drivers.
 */
export function mapPersonaToExecutionSpec(
  personaOrId: PersonaProfile | PersonaId,
  options: { readonly stepMs: number; readonly idPrefix?: string },
): PersonaExecutionSpec {
  assertPositiveStepMs(options.stepMs);
  const persona = resolvePersona(personaOrId);
  return {
    personaId: persona.id,
    stepMs: options.stepMs,
    humanizedTiming: mapPersonaToHumanizedOptions(persona, options),
    pointer: mapPersonaToPointerConstraints(persona),
    redTeamBudget: mapPersonaToRedTeamBudget(persona),
    blindToHiddenInfo: persona.behavior.blindToHiddenInfo,
    readingBudgetChars: persona.behavior.readingBudgetChars,
    patienceSecondsBeforeFirstPayoff: persona.behavior.patienceSecondsBeforeFirstPayoff,
    playstyleFlags: persona.behavior.playstyleFlags,
  };
}
