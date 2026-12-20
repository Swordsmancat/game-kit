/**
 * Into the Breach calibration mini: bots. The heuristic simulates each legal action with the pure
 * rules, then reads the telegraphed enemy phase (attacks + emergence) off the resulting board and
 * scores it with one evaluation. It never looks at the variant. ZERO DOM / ZERO Node I/O.
 */
import type { PolicyDefinition } from '@game-kit/plugin-dev-console/pure';
import { createWork, forecastEnemyPhase, type Work } from './combat';
import { VARIANT_RULES } from './content';
import { listActions, simulateAct } from './rules';
import type { BreachAction, BreachState } from './types';

const LOSS = -100_000;

/** Value of a board right before the enemy phase. Mutates `w` (scratch). */
export function evaluateBoard(w: Work, spawns: readonly number[]): number {
  const f = forecastEnemyPhase(w, spawns);
  if (f.gridAfter <= 0 || f.mechsAlive === 0) return LOSS + 100 * f.gridAfter + f.kills;
  return (
    120 * f.gridAfter +
    15 * f.mechHp +
    60 * f.mechsAlive +
    12 * f.kills -
    4 * f.enemyHp -
    12 * f.enemiesAlive -
    20 * f.openSpawns
  );
}

export function scoreAction(state: BreachState, action: BreachAction): number {
  const w =
    action.kind === 'end-turn'
      ? createWork(state, VARIANT_RULES[state.variant], null)
      : simulateAct(state, action, null);
  return evaluateBoard(w, state.spawns);
}

export function scoreActions(state: BreachState): { action: BreachAction; score: number }[] {
  return listActions(state).map((action) => ({ action, score: scoreAction(state, action) }));
}

export const heuristicPolicy: PolicyDefinition<BreachState, BreachAction> = {
  id: 'heuristic-bot',
  description: 'Greedy solver: simulates every move+weapon+aim, forecasts the telegraphed enemy phase, keeps the best board.',
  decideAction(state) {
    if (state.phase !== 'play') return null;
    let best: BreachAction | null = null;
    let bestScore = -Infinity;
    for (const { action, score } of scoreActions(state)) {
      if (score > bestScore) {
        best = action;
        bestScore = score;
      }
    }
    return best;
  },
};
