/**
 * Pure humanized policy wrapper (ZERO DOM, ZERO Node I/O).
 * Wraps any BalancePolicy with deterministic reaction delay, decision noise,
 * action-rate throttling, and optional continuous perturbation to measure
 * human-fairness / execution-tolerance gaps without heavy RL/MCTS training.
 */
import type { Rng } from '@game-kit/core';
import type { BalancePolicy } from './types';

/** Deterministic Box-Muller Gaussian sample using integer mulberry32 draws. */
export function sampleGaussian(rng: Rng, mean = 0, stdDev = 1): number {
  if (stdDev <= 0) return mean;
  const u1 = Math.max(1e-12, (rng.nextU32() + 1) / 0x1_0000_0001);
  const u2 = rng.nextU32() / 0x1_0000_0000;
  const z0 = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z0 * stdDev;
}

export interface HumanizedPolicyOptions<TState, TAction> {
  readonly id?: string;
  /** Number of steps to delay intended actions via a FIFO input buffer (default 0). */
  readonly delaySteps?: number;
  /** Probability in [0, 1] of picking a random alternative action instead of intended (default 0). */
  readonly mistakeRate?: number;
  /** Minimum step interval between non-idle actions to cap effective APM (default 1). */
  readonly minActionIntervalSteps?: number;
  /** Optional idle/wait action emitted during delay warmup or APM throttle windows. */
  readonly idleAction?: (state: TState, stepIndex: number, rng: Rng) => TAction | null;
  /** Optional list of legal alternative actions used when a mistake triggers. */
  readonly listAlternatives?: (state: TState, rng: Rng) => readonly TAction[];
  /** Optional action key extractor so mistakes avoid re-picking the exact intended action. */
  readonly actionKey?: (action: TAction) => string;
  /** Optional validity check for buffered delayed actions; falls back to intended if stale. */
  readonly isActionValid?: (state: TState, action: TAction) => boolean;
  /** Optional continuous perturbation hook (e.g. aim/movement jitter). */
  readonly perturbAction?: (action: TAction, state: TState, rng: Rng) => TAction;
  /** Turn-based/strategy mode: scores candidate actions for noisy Softmax sampling. */
  readonly scoreActions?: (
    state: TState,
    stepIndex: number,
    rng: Rng,
  ) => readonly { readonly action: TAction; readonly score: number }[];
  /** Softmax temperature (> 0) for `scoreActions` sampling; higher values flatten preferences. */
  readonly softmaxTemperature?: number;
  /** Optional Gaussian evaluation noise stdDev added to each candidate score before selection. */
  readonly evalNoiseStdDev?: number;
}

function sampleScoredAction<TAction>(
  scored: readonly { readonly action: TAction; readonly score: number }[],
  temperature: number,
  evalNoiseStdDev: number,
  rng: Rng,
): TAction {
  const perturbed = scored.map((entry) => ({
    action: entry.action,
    score: evalNoiseStdDev > 0 ? entry.score + sampleGaussian(rng, 0, evalNoiseStdDev) : entry.score,
  }));
  if (temperature <= 0) {
    let best = perturbed[0]!;
    for (let i = 1; i < perturbed.length; i += 1) {
      if (perturbed[i]!.score > best.score) best = perturbed[i]!;
    }
    return best.action;
  }
  let maxScore = -Infinity;
  for (const entry of perturbed) {
    if (entry.score > maxScore) maxScore = entry.score;
  }
  const weights: number[] = [];
  let total = 0;
  for (const entry of perturbed) {
    const w = Math.exp((entry.score - maxScore) / temperature);
    weights.push(w);
    total += w;
  }
  if (!(total > 0) || !Number.isFinite(total)) {
    return rng.pick(perturbed).action;
  }
  let cursor = (rng.nextU32() / 0x1_0000_0000) * total;
  for (let i = 0; i < perturbed.length; i += 1) {
    cursor -= weights[i]!;
    if (cursor <= 0) return perturbed[i]!.action;
  }
  return perturbed[perturbed.length - 1]!.action;
}

function defaultActionKey<TAction>(action: TAction): string {
  if (typeof action === 'object' && action !== null) {
    return JSON.stringify(action);
  }
  return String(action);
}

export function createHumanizedPolicy<TState, TAction>(
  base: BalancePolicy<TState, TAction>,
  options: HumanizedPolicyOptions<TState, TAction> = {},
): BalancePolicy<TState, TAction> {
  const delaySteps = Math.max(0, Math.floor(options.delaySteps ?? 0));
  const mistakeRate = Math.min(1, Math.max(0, options.mistakeRate ?? 0));
  const minInterval = Math.max(1, Math.floor(options.minActionIntervalSteps ?? 1));
  const softmaxTemp = Math.max(0, options.softmaxTemperature ?? 0);
  const evalNoiseStdDev = Math.max(0, options.evalNoiseStdDev ?? 0);
  const keyOf = options.actionKey ?? defaultActionKey;

  let queue: TAction[] = [];
  let lastActedStep = -minInterval;
  let lastSeenStep = -1;

  return {
    id: options.id ?? `${base.id}-humanized`,
    decideAction(state, stepIndex, rng) {
      // Reset per-episode buffer whenever a new episode starts.
      if (stepIndex === 0 || stepIndex <= lastSeenStep) {
        queue = [];
        lastActedStep = -minInterval;
      }
      lastSeenStep = stepIndex;

      const intended = base.decideAction(state, stepIndex, rng);
      if (intended === null) return null;

      let chosen: TAction = intended;
      if (options.scoreActions && (softmaxTemp > 0 || evalNoiseStdDev > 0)) {
        const scored = options.scoreActions(state, stepIndex, rng);
        if (scored.length > 0) {
          chosen = sampleScoredAction(scored, softmaxTemp, evalNoiseStdDev, rng);
        }
      }
      if (mistakeRate > 0 && options.listAlternatives) {
        const roll = rng.nextU32() / 0x1_0000_0000;
        if (roll < mistakeRate) {
          const alts = options.listAlternatives(state, rng);
          if (alts.length > 0) {
            const intendedKey = keyOf(intended);
            const different = alts.filter((a) => keyOf(a) !== intendedKey);
            const pool = different.length > 0 ? different : alts;
            chosen = rng.pick(pool);
          }
        }
      }

      if (options.perturbAction) {
        chosen = options.perturbAction(chosen, state, rng);
      }

      // APM throttling: emit idleAction if within cooldown window.
      if (minInterval > 1 && stepIndex - lastActedStep < minInterval) {
        if (options.idleAction) {
          const idle = options.idleAction(state, stepIndex, rng);
          if (idle !== null) return idle;
        }
      }

      if (delaySteps > 0) {
        queue.push(chosen);
        if (queue.length <= delaySteps) {
          if (options.idleAction) {
            const idle = options.idleAction(state, stepIndex, rng);
            if (idle !== null) return idle;
          }
          lastActedStep = stepIndex;
          return chosen;
        }
        const delayed = queue.shift()!;
        if (options.isActionValid && !options.isActionValid(state, delayed)) {
          lastActedStep = stepIndex;
          return chosen;
        }
        lastActedStep = stepIndex;
        return delayed;
      }

      lastActedStep = stepIndex;
      return chosen;
    },
  };
}
