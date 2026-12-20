/** Deterministic search over plausible hidden states. All decisions concern the current observation. */
import { mixSeed, Rng } from '@game-kit/core';
import type { BalancePolicy } from './types';

export type ResampleHidden<TState> = (state: TState, seed: number) => TState;

export function blindToHidden<TState, TAction>(
  policy: BalancePolicy<TState, TAction>,
  resampleHidden: ResampleHidden<TState>,
): BalancePolicy<TState, TAction> {
  return {
    id: policy.id,
    decideAction: (state, step, rng) => policy.decideAction(resampleHidden(state, rng.nextU32()), step, rng),
  };
}

export interface RolloutSearchOptions<TState, TAction> {
  readonly id?: string;
  readonly listActions: (state: TState) => readonly TAction[];
  readonly applyAction: (state: TState, action: TAction) => TState;
  readonly isTerminal: (state: TState) => boolean;
  readonly resampleHidden: ResampleHidden<TState>;
  readonly basePolicy: BalancePolicy<TState, TAction>;
  /** Terminal utility, higher is better. */
  readonly evaluate: (state: TState) => number;
  readonly stepLimit: number;
  readonly samples?: number;
  readonly maxActions?: number;
  /** Counts every simulated transition, including the first move of each branch. */
  readonly maxRolloutStepsPerRun?: number;
}

/** Compare the same possible futures for each move. A noisy tie preserves the baseline move. */
export function createRolloutSearchPolicy<TState, TAction>(
  options: RolloutSearchOptions<TState, TAction>,
): BalancePolicy<TState, TAction> {
  const { applyAction, isTerminal, basePolicy, resampleHidden, stepLimit } = options;
  const samples = Math.max(1, Math.floor(options.samples ?? 4));
  const maxActions = Math.max(1, Math.floor(options.maxActions ?? 6));
  const minBetter = Math.ceil(samples / 2);
  const budget = options.maxRolloutStepsPerRun ?? Infinity;
  // runEpisode creates a fresh RNG per run. No budget is shared between seeds or candidates.
  const remaining = new WeakMap<Rng, number>();

  return {
    id: options.id ?? 'rollout-search',
    decideAction(state, step, rng) {
      const view = resampleHidden(state, rng.nextU32());
      if (isTerminal(view)) return null;
      const base = basePolicy.decideAction(view, step, rng);
      let left = remaining.get(rng) ?? budget;
      if (!left && base !== null) return base;
      const legal = options.listActions(view);
      if (!legal.length) return null;
      // Continuous controls can have a legal baseline input outside the enumerated samples.
      const first = base ?? legal[0]!;
      if (!left || maxActions === 1) return first;
      const key = JSON.stringify(first);
      const alternatives = legal.filter((a) => JSON.stringify(a) !== key);
      if (!alternatives.length) return first;
      const count = Math.min(maxActions - 1, alternatives.length);
      for (let i = 0; i < count && count < alternatives.length; i++) {
        const j = i + rng.int(alternatives.length - i);
        [alternatives[i], alternatives[j]] = [alternatives[j]!, alternatives[i]!];
      }
      const worlds = Array.from({ length: samples }, () => ({
        state: resampleHidden(state, rng.nextU32()), seed: rng.nextU32(),
      }));
      function play(action: TAction, i: number): number | null {
        const world = worlds[i]!;
        const stream = new Rng(world.seed);
        let current = world.state;
        for (let at = step; at < stepLimit && left > 0; at++) {
          if (at > step) {
            const next = basePolicy.decideAction(resampleHidden(current, mixSeed(world.seed, at)), at, stream);
            if (next === null) return null;
            action = next;
          }
          current = applyAction(current, action);
          left--;
          if (isTerminal(current)) return options.evaluate(current);
        }
        // An unfinished branch supplies no evidence for a change of action.
        return null;
      }

      let best: TAction = first;
      const baseline = worlds.map((_, i) => play(first, i));
      if (baseline.every((value) => value !== null)) {
        let bestSum = baseline.reduce((a, b) => a + b, 0);
        for (let j = 0; j < count && left > 0; j++) {
          const action = alternatives[j]!;
          let better = 0;
          let sum = 0;
          for (let i = 0; i < samples; i++) {
            const score = play(action, i);
            if (score === null || score < baseline[i]!) break;
            if (score > baseline[i]!) better++;
            sum += score;
            if (better + samples - i - 1 < minBetter) break;
            if (i === samples - 1 && sum > bestSum) {
              best = action;
              bestSum = sum;
            }
          }
        }
      }
      remaining.set(rng, left);
      return best;
    },
  };
}
