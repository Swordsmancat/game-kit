import { replayRepro, type ReproRecord, type ReproReplayResult } from './repro';

export interface PlayableGoal<TState> {
  readonly id: string;
  /** A game-defined settlement, e.g. the transition from one wave to the next. */
  readonly isCleared?: (previous: TState, current: TState) => boolean;
}

export interface PlayableRules<TState, TInput, TParams, TCheckpoint> {
  readonly goals: readonly PlayableGoal<TState>[];
  readonly initialState: () => TState;
  readonly equal: (a: unknown, b: unknown) => boolean;
  readonly defaults: TParams;
  readonly paramsAt: (step: number) => TParams;
  readonly isLegal?: (state: TState, action: TInput, params: TParams) => boolean;
  readonly isRestart?: (action: TInput) => boolean;
  readonly isSynthetic?: (action: TInput) => boolean;
  readonly apply: (state: TState, action: TInput, params: TParams) => TState;
  readonly checkpoint: (state: TState) => TCheckpoint;
  readonly isTerminal?: (state: TState) => boolean;
  readonly isWin?: (state: TState) => boolean;
}

export interface PlayableEvidence {
  readonly synthetic: boolean;
  readonly defaultRules: boolean;
  readonly terminal: boolean | null;
  readonly win: boolean | null;
  readonly finalCheckpoint: boolean;
  readonly goals: readonly {
    readonly id: string;
    readonly stepIndex: number | null;
    readonly checkpointed: boolean;
    readonly missing: string | null;
  }[];
}

/** A rejected transition or exception has a position even if no checkpoint was recorded there. */
export class PlayableRouteError extends Error {
  readonly code: 'INVALID_PLAN' | 'INVALID_ACTION' | 'INTERNAL_ERROR';
  readonly stepIndex: number;

  constructor(code: PlayableRouteError['code'], stepIndex: number, message: string) {
    super(message);
    this.code = code;
    this.stepIndex = stepIndex;
  }
}

/** Run the prevalidated tape once, including any retries, without injecting states at stage boundaries. */
export function replayPlayable<TState, TInput, TParams, TCheckpoint>(
  record: ReproRecord<TState, TInput, TCheckpoint>,
  rules: PlayableRules<TState, TInput, TParams, TCheckpoint>,
): ReproReplayResult<TState, TCheckpoint> & { readonly playable?: PlayableEvidence } {
  let index = 0;
  try {
    const start = rules.initialState();
    if (!rules.equal(record.initialState, start)) {
      throw new PlayableRouteError('INVALID_PLAN', 0, 'Initial state differs from the declared scenario at this seed with default rules');
    }
    let defaultRules = rules.equal(rules.paramsAt(0), rules.defaults);
    let synthetic = record.origin === 'synthetic';
    const cleared = new Map<string, number>();
    const replay = replayRepro(record, (state, action, _external, step) => {
      index = step;
      const params = rules.paramsAt(step);
      defaultRules &&= rules.equal(params, rules.defaults);
      const restart = rules.isRestart?.(action) === true;
      if ((!restart && rules.isTerminal?.(state)) || (rules.isLegal && !rules.isLegal(state, action, params))) {
        throw new PlayableRouteError('INVALID_ACTION', step, `Illegal action at step ${step}`);
      }
      synthetic ||= rules.isSynthetic?.(action) === true;
      const next = rules.apply(state, action, params);
      if (restart) {
        if (!rules.equal(next, start)) {
          throw new PlayableRouteError('INVALID_ACTION', step, 'Restart did not restore the declared start and seed');
        }
        cleared.clear();
      } else {
        for (const goal of rules.goals) {
          if (goal.isCleared?.(state, next)) cleared.set(goal.id, step);
        }
      }
      return next;
    }, rules.checkpoint);
    if (!replay.ok) return replay;

    const terminal = rules.isTerminal?.(replay.finalState) ?? null;
    const win = rules.isWin?.(replay.finalState) ?? null;
    const checkpoints = new Set<number>();
    for (const cp of record.checkpoints) checkpoints.add(cp.stepIndex);
    const finalCheckpoint = checkpoints.has(index);
    const missing = !index ? 'No route inputs' : !rules.isLegal ? 'No legal input check'
      : !finalCheckpoint ? 'Missing final checkpoint' : terminal === null ? 'No terminal predicate'
      : win === null ? 'No win predicate' : !terminal ? 'Route has not reached a terminal state'
      : !win ? 'Route ended without a win' : null;
    const goals = rules.goals.map(goal => {
      const stepIndex = goal.isCleared ? cleared.get(goal.id) ?? null : index;
      const checkpointed = stepIndex !== null && checkpoints.has(stepIndex);
      return { id: goal.id, stepIndex, checkpointed, missing: missing ?? (stepIndex === null
        ? 'Level goal was not reached on the final attempt' : !checkpointed ? 'Missing level checkpoint' : null) };
    });
    return { ...replay, playable: { synthetic, defaultRules, terminal, win, finalCheckpoint, goals } };
  } catch (error) {
    if (error instanceof PlayableRouteError) throw error;
    throw new PlayableRouteError('INTERNAL_ERROR', index, error instanceof Error ? error.message : String(error));
  }
}
