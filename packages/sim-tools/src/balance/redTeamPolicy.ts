/**
 * Pure deterministic bounded-budget lookahead Red-Team Policy (ZERO DOM / ZERO Node I/O).
 * Automatically explores legal action sequences via 1-to-2-ply beam search + optional rollout
 * to uncover degenerate exploits, runaway loops, or overpowered build combinations that
 * hand-authored heuristic bots never try.
 */
import type { Rng } from '@game-kit/core';
import type { BalancePolicy } from './types';

export interface RedTeamLookaheadOptions<TState, TAction> {
  readonly id?: string;
  readonly listLegalActions: (state: TState, stepIndex: number) => readonly TAction[];
  readonly applyAction: (state: TState, action: TAction) => TState;
  /** Higher = better for the red-team exploiter (e.g., score, remaining HP + gold, or win bonus). */
  readonly evaluateState: (state: TState, stepIndex: number) => number;
  readonly isTerminal?: (state: TState) => boolean;
  /** Search ply depth (1 or 2, default 2). */
  readonly depth?: 1 | 2;
  /** Maximum legal actions sampled per node (default 8). */
  readonly maxBranchSamples?: number;
  /** Optional random rollout steps after lookahead depth (default 0). */
  readonly rolloutSteps?: number;
  /** Hard cap on `applyAction` evaluations per decision for fast batch sims (default 48). */
  readonly maxEvalsPerDecision?: number;
}

function sampleBranches<TAction>(
  actions: readonly TAction[],
  limit: number,
  rng: Rng,
): readonly TAction[] {
  if (actions.length <= limit) return actions;
  const copy = [...actions];
  const out: TAction[] = [];
  for (let i = 0; i < limit; i += 1) {
    const pickIdx = i + rng.int(copy.length - i);
    const tmp = copy[i]!;
    copy[i] = copy[pickIdx]!;
    copy[pickIdx] = tmp;
    out.push(copy[i]!);
  }
  return out;
}

export function createLookaheadRedTeamPolicy<TState, TAction>(
  options: RedTeamLookaheadOptions<TState, TAction>,
): BalancePolicy<TState, TAction> {
  const depth = options.depth ?? 2;
  const maxBranch = Math.max(1, Math.floor(options.maxBranchSamples ?? 8));
  const rolloutSteps = Math.max(0, Math.floor(options.rolloutSteps ?? 0));
  const maxEvals = Math.max(2, Math.floor(options.maxEvalsPerDecision ?? 48));

  return {
    id: options.id ?? 'red-team-lookahead',
    decideAction(state, stepIndex, rng) {
      if (options.isTerminal?.(state)) return null;
      const legal = options.listLegalActions(state, stepIndex);
      if (legal.length === 0) return null;
      if (legal.length === 1) return legal[0]!;

      let evals = 0;
      const rollout = (startState: TState, startStep: number): number => {
        let cur = startState;
        let step = startStep;
        for (let r = 0; r < rolloutSteps; r += 1) {
          if (evals >= maxEvals || options.isTerminal?.(cur)) break;
          const nextLegal = options.listLegalActions(cur, step);
          if (nextLegal.length === 0) break;
          cur = options.applyAction(cur, rng.pick(nextLegal));
          evals += 1;
          step += 1;
        }
        return options.evaluateState(cur, step);
      };

      const rootBranches = sampleBranches(legal, maxBranch, rng);
      let bestAction: TAction = rootBranches[0]!;
      let bestScore = -Infinity;

      for (const firstAction of rootBranches) {
        if (evals >= maxEvals) break;
        const afterFirst = options.applyAction(state, firstAction);
        evals += 1;

        let branchScore: number;
        if (depth <= 1 || options.isTerminal?.(afterFirst) || evals >= maxEvals) {
          branchScore = rollout(afterFirst, stepIndex + 1);
        } else {
          const secondLegal = options.listLegalActions(afterFirst, stepIndex + 1);
          if (secondLegal.length === 0) {
            branchScore = options.evaluateState(afterFirst, stepIndex + 1);
          } else {
            const subBudget = Math.max(1, Math.min(maxBranch, Math.floor((maxEvals - evals) / Math.max(1, rootBranches.length))));
            const secondBranches = sampleBranches(secondLegal, Math.max(2, subBudget), rng);
            let bestSecond = -Infinity;
            for (const secondAction of secondBranches) {
              if (evals >= maxEvals) break;
              const afterSecond = options.applyAction(afterFirst, secondAction);
              evals += 1;
              const sc = rollout(afterSecond, stepIndex + 2);
              if (sc > bestSecond) bestSecond = sc;
            }
            branchScore = Number.isFinite(bestSecond) ? bestSecond : options.evaluateState(afterFirst, stepIndex + 1);
          }
        }

        if (branchScore > bestScore) {
          bestScore = branchScore;
          bestAction = firstAction;
        }
      }

      return bestAction;
    },
  };
}
