/**
 * Merge bots. The heuristic sees what a player sees (jar, piece in hand, previewed next piece,
 * jar height, target) and simulates the deterministic placement rules two drops deep; it never
 * reads the variant or the RNG. ZERO DOM / ZERO Node I/O.
 */
import type { PolicyDefinition } from '@game-kit/plugin-dev-console/pure';
import { createHumanizedPolicy } from '@game-kit/sim-tools';
import { placePiece } from './board';
import { COLUMNS } from './content';
import { listDropActions, rulesOf } from './rules';
import type { Jar, MergeAction, MergeState, Placement } from './types';

const WIN_VALUE = 10_000;
const LOSS_VALUE = -10_000;

/** Static jar shape value: low, smooth, big-under-small, neighbouring tiers adjacent. */
export function jarShapeValue(jar: Jar, rows: number): number {
  let value = 0;
  let maxHeight = 0;
  for (let c = 0; c < jar.length; c++) {
    const col = jar[c]!;
    maxHeight = Math.max(maxHeight, col.length);
    value -= 0.8 * col.length;
    const right = jar[c + 1];
    if (right) value -= 0.4 * Math.abs(col.length - right.length);
    let largestAbove = 0;
    for (let i = col.length - 1; i >= 0; i--) {
      const t = col[i]!;
      if (largestAbove > t) value -= 0.5 * (largestAbove - t);
      largestAbove = Math.max(largestAbove, t);
    }
    for (let i = 0; i < col.length; i++) {
      const t = col[i]!;
      value += 0.15 * t * t;
      const above = col[i + 1];
      if (above !== undefined) {
        if (above > t) value -= 1.2 * (above - t);
        else if (above === t - 1) value += 0.6;
      }
      const side = right?.[i];
      if (side !== undefined && Math.abs(side - t) === 1) value += 0.4;
    }
  }
  const slack = rows - maxHeight;
  if (slack < 3) value -= 6 * (3 - slack) * (3 - slack);
  return value;
}

function placementValue(placed: Placement, won: boolean, rows: number): number {
  if (won) return WIN_VALUE + placed.points;
  if (placed.overflow) return LOSS_VALUE;
  return placed.points + jarShapeValue(placed.jar, rows);
}

/** Two-ply value of dropping the piece in hand into `column`, then the previewed piece optimally. */
export function evaluateDrop(state: MergeState, column: number): number {
  const rules = rulesOf(state);
  const winsAt = (placed: Placement, score: number): boolean =>
    rules.flat ? score >= rules.flatTargetScore : placed.topCreated >= rules.targetTier;
  const first = placePiece(state.jar, state.current, column, rules);
  const firstScore = state.score + first.points;
  if (winsAt(first, firstScore)) return WIN_VALUE + first.points;
  if (first.overflow) return LOSS_VALUE;
  if (state.dropsUsed + 1 >= rules.dropBudget) return placementValue(first, false, rules.rows);
  let best = -Infinity;
  for (let c = 0; c < COLUMNS; c++) {
    const second = placePiece(first.jar, state.next, c, rules);
    best = Math.max(best, placementValue(second, winsAt(second, firstScore + second.points), rules.rows));
  }
  return first.points + 0.9 * best;
}

export function scoreDrops(state: MergeState): { action: MergeAction; score: number }[] {
  return listDropActions(state).map((action) => ({ action, score: evaluateDrop(state, action.decision) }));
}

export const heuristicPolicy: PolicyDefinition<MergeState, MergeAction> = {
  id: 'heuristic-bot',
  description: 'Two-ply greedy over hand + preview: merge points, jar height, big-under-small ladders.',
  decideAction(state) {
    let best: MergeAction | null = null;
    let bestScore = -Infinity;
    for (const { action, score } of scoreDrops(state)) {
      if (score > bestScore) {
        bestScore = score;
        best = action;
      }
    }
    return best;
  },
};

export function createMergePolicies(): PolicyDefinition<MergeState, MergeAction>[] {
  return [
    {
      id: 'naive-bot',
      description: 'Never evaluates: always drops into the first column.',
      decideAction: (state) => listDropActions(state)[0] ?? null,
    },
    {
      id: 'random-bot',
      description: 'Uniform random drop column.',
      decideAction: (state, _step, rng) => {
        const legal = listDropActions(state);
        return legal.length > 0 ? rng.pick(legal) : null;
      },
    },
    {
      ...createHumanizedPolicy(heuristicPolicy, {
        id: 'softmax-human',
        scoreActions: scoreDrops,
        softmaxTemperature: 2.5,
        evalNoiseStdDev: 1.5,
      }),
      description: 'Noisy human-like player: Softmax over the heuristic two-ply drop values.',
    },
    heuristicPolicy,
  ];
}
