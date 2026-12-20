import { createMemoryStorage, mixSeed } from '@game-kit/core';
import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { buildDefaultValues } from '@game-kit/plugin-tuning/pure';
import { actionChoiceKey, blindToHidden, runEpisode, type EpisodeOptions, type ExperimentSpec } from '@game-kit/sim-tools';

type Action = { readonly kind: string };
type Trial = Pick<ExperimentSpec, 'scenario' | 'base'> & { readonly seeds: readonly number[]; readonly maxStepsPerRun: number };

/** Advisory only. On winning runs, substitute one other legal input, then resume the same strategy.
 * Average alternatives within a choice, choices within a seed, then seeds. A wide board or long
 * winning path should not have more influence than a narrow board or short path. */
export function measureRecovery(adapter: GameAdapter, trial: Trial) {
  const scenario = adapter.scenarios.find(s => s.id === (trial.scenario ?? adapter.defaultScenario));
  const skilled = adapter.policies.find(p => p.id === 'heuristic');
  const { listAvailableActions, isTerminal, isWin, resampleHidden } = adapter;
  if (!scenario || !skilled || !listAvailableActions || !isTerminal || !isWin || !resampleHidden) {
    throw new Error(`Incomplete recovery inputs for ${adapter.id}`);
  }
  const params = { ...buildDefaultValues(adapter.parameters), ...(trial.base === 'default' ? {} : trial.base) };
  const policy = blindToHidden(skilled, resampleHidden);
  const streams = new Map(trial.seeds.map((seed, index) => [seed, mixSeed(0x504c4159, index)]));
  const options: EpisodeOptions<unknown, Action> = {
    createInitialState: seed => scenario.createInitialState(seed, params, createMemoryStorage()),
    applyAction: (state, action) => adapter.applyAction(state, action, params).state,
    isTerminal, detectAnomaly: adapter.detectAnomaly, maxStepsPerRun: trial.maxStepsPerRun,
    // Same independent player stream as audit. Re-evaluate even the substituted turn to keep RNG in sync.
    policySeed: seed => streams.get(seed)!,
  };
  let example: { seed: number; step: number; intended: Action; actions: readonly Action[]; checkpoint: unknown } | null = null;
  let wins = 0, evaluated = 0, decisions = 0, branches = 0, recovered = 0, immediateLosses = 0;
  let recovery = 0;
  for (const seed of trial.seeds) {
    const control = runEpisode(options, policy, seed);
    if (control.outcome !== 'completed') throw new Error(`Invalid control at seed ${seed}: ${control.outcome}`);
    if (!isWin(control.state)) continue;
    wins++;
    let count = 0, sum = 0;
    for (const [at, intended] of control.inputs.entries()) {
      const legal = listAvailableActions(control.history[at], params).availableActions;
      if (legal.length < 2) continue;
      let alternatives = 0, successes = 0;
      for (const { action } of legal) {
        if (actionChoiceKey(action) === actionChoiceKey(intended)) continue;
        const branch = runEpisode(options, {
          id: 'one-change',
          decideAction(state, step, rng) {
            const move = policy.decideAction(state, step, rng);
            return step === at ? action as Action : move;
          },
        }, seed);
        if (branch.outcome !== 'completed') throw new Error(`Invalid branch at seed ${seed}, step ${at + 1}: ${branch.outcome}`);
        alternatives++;
        if (isWin(branch.state)) successes++;
        else {
          if (branch.stepsExecuted === at + 1) immediateLosses++;
          example ??= { seed, step: at + 1, intended, actions: branch.inputs, checkpoint: adapter.extractCheckpoint(branch.state) };
        }
      }
      if (alternatives !== legal.length - 1) throw new Error(`Ambiguous choice at seed ${seed}, step ${at + 1}`);
      sum += successes / alternatives;
      count++;
      branches += alternatives;
      recovered += successes;
    }
    if (!count) continue;
    recovery += sum / count;
    decisions += count;
    evaluated++;
  }
  return { wins, evaluated, decisions, branches, recovered, immediateLosses,
    rate: evaluated ? recovery / evaluated : null, example };
}
