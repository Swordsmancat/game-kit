import type { GameAdapter, PolicyDefinition, ScenarioDefinition } from '@game-kit/plugin-dev-console/pure';
import type { ParameterDefinition } from '@game-kit/plugin-tuning/pure';
import { createHumanizedPolicy } from '@game-kit/sim-tools';

type Choice = { readonly kind: string; readonly decision: string | number };

type Whitebox<S, A extends Choice, E, C> = Required<Pick<GameAdapter<S, A, E, C>,
  'id' | 'title' | 'actions' | 'applyAction' | 'summarizeState' | 'extractCheckpoint' |
  'isTerminal' | 'isWin' | 'resampleHidden' | 'detectAnomaly' | 'previewAction' |
  'extractPacing' | 'extractBuildTags' | 'classifyArchetype'>> & {
  readonly description: string;
  readonly createInitialState: ScenarioDefinition<S>['createInitialState'];
  readonly parameters: readonly ParameterDefinition[];
  readonly legal: (state: S) => readonly A[];
  readonly score: (state: S) => number;
  readonly heuristic: PolicyDefinition<S, A>['decideAction'];
  readonly strategy: string;
};

/** Use the same skill ladder across briefs and rounds. Only the intended strategy varies by game. */
export function defineWhitebox<S, A extends Choice, E, C>(spec: Whitebox<S, A, E, C>): GameAdapter<S, A, E, C> {
  const { description, createInitialState, parameters, legal, score, heuristic, strategy, ...hooks } = spec;
  const skilled: PolicyDefinition<S, A> = { id: 'heuristic', description: strategy, decideAction: heuristic };
  const version = '0.1.0';
  return {
    ...hooks,
    gameVersion: version, contentVersion: version,
    modes: ['headless', 'replay'],
    defaultScenario: 'standard',
    scenarios: [{ id: 'standard', origin: 'gameplay', defaultSeed: 1, description, createInitialState }],
    parameters: { version, parameters },
    actionBoundary: () => 'nextAction',
    policies: [
      {
        id: 'random', description: 'Uniform among legal moves',
        decideAction(state, _step, rng) {
          const moves = legal(state);
          return moves.length ? rng.pick(moves) : null;
        },
      },
      {
        ...createHumanizedPolicy(skilled, { id: 'humanized', mistakeRate: 0.25, listAlternatives: legal }),
        description: 'Follow the intended strategy, choosing a different legal move 25% of the time when possible',
      },
      skilled,
    ],
    metrics: [{ id: 'score', description: 'Progress towards the objective', higherIsBetter: true, extract: score }],
    listAvailableActions: (state) => ({
      availableActions: legal(state).map((action) => ({ kind: action.kind, action, label: String(action.decision) })),
      blockedActions: [],
    }),
  };
}

export function intParam(id: string, description: string, defaultValue: number, min: number, max: number): ParameterDefinition<number> {
  return {
    id, description, defaultValue, min, max, step: 1, type: 'int', group: 'balance',
    boundary: 'nextRun', defaultSource: 'whitebox balance skeleton',
  };
}
