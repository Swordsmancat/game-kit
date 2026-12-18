import { Rng } from '@game-kit/core';
import type { BalanceParamValue, BalancePolicy, EpisodeOptions, RunOutcome } from './types';

const EMPTY_OVERRIDES = Object.freeze({});

export interface EpisodeResult<TState, TAction> {
  readonly outcome: RunOutcome;
  readonly state: TState;
  readonly stepsExecuted: number;
  readonly history: readonly TState[];
  readonly inputs: readonly TAction[];
  readonly anomaly: string | null;
}

/** Check every state, including the initial state and the last allowed transition. */
export function runEpisode<TState, TAction>(
  options: EpisodeOptions<TState, TAction>,
  policy: BalancePolicy<TState, TAction>,
  seed: number,
  overrides: Readonly<Record<string, BalanceParamValue>> = options.baseOverrides ?? EMPTY_OVERRIDES,
): EpisodeResult<TState, TAction> {
  let state = options.createInitialState(seed, overrides);
  const rng = new Rng(seed ^ 0x9e3779b9);
  const history: TState[] = [state];
  const inputs: TAction[] = [];
  let outcome: RunOutcome;
  let anomaly: string | null;
  while (true) {
    const step = inputs.length;
    anomaly = options.detectAnomaly?.(state, step) ?? null;
    if (anomaly !== null) {
      outcome = 'invalid';
      break;
    }
    if (options.isTerminal?.(state)) {
      outcome = 'completed';
      break;
    }
    if (step >= options.maxStepsPerRun) {
      outcome = 'timed_out';
      break;
    }
    const action = policy.decideAction(state, step, rng);
    if (action === null) {
      outcome = options.isTerminal ? 'early_stopped' : 'completed';
      break;
    }
    inputs.push(action);
    state = options.applyAction(state, action, overrides);
    history.push(state);
  }
  return { outcome, state, stepsExecuted: inputs.length, history, inputs, anomaly };
}
