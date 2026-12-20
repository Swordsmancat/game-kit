import type { Rng } from '@game-kit/core';
import { MOVES, canMove, count, cross, occupied, shift, type Action } from '../core/formation';
import { REQUIRED, isTerminal, isWin, type State } from '../core/rules';

// Prefer paths preserving the most birds across three visible walls. When tied,
// keep more choices for the next crossing, then keep more birds on this one.
export function heuristic(state: State, _step: number, rng: Rng): Action | null {
  if (isTerminal(state)) return null;
  const mask = occupied(state.flock);
  const wall = state.walls[state.passed]!;
  const next = state.walls[state.passed + 1];
  const third = state.walls[state.passed + 2];
  let best = -1;
  let ties = 0;
  let choice: Action | null = null;
  for (const move of MOVES) {
    if (!canMove(mask, move)) continue;
    const after = cross(shift(mask, move), wall);
    const kept = count(after);
    // Among unavoidable losses prefer the route that keeps flying longer.
    let reachable = kept >= REQUIRED ? kept : 0;
    let options = 0;
    if (next && kept >= REQUIRED) {
      reachable = 0;
      for (const second of MOVES) {
        if (!canMove(after, second)) continue;
        const middle = cross(shift(after, second), next);
        const alive = count(middle);
        let finish = alive >= REQUIRED ? alive : 1;
        if (third && alive >= REQUIRED) {
          finish = 2;
          for (const last of MOVES) {
            if (!canMove(middle, last)) continue;
            const finalCount = count(cross(shift(middle, last), third));
            if (finalCount >= REQUIRED) finish = Math.max(finish, finalCount);
            if (finish === alive) break;
          }
        }
        if (finish > reachable) {
          reachable = finish;
          options = 0;
        }
        if (finish === reachable) options++;
      }
    }
    const value = (reachable * (MOVES.length + 1) + options) * 10 + kept;
    if (value < best) continue;
    if (value > best) ties = 0;
    if (++ties === 1 || rng.int(ties) === 0) choice = move.action;
    best = value;
  }
  return choice;
}

// Fraction of the remaining loss allowance consumed by an uninformed legal move.
export function pressure(state: State): number {
  if (isTerminal(state)) return isWin(state) ? 0 : 1;
  const mask = occupied(state.flock);
  const allowance = state.flock.length - REQUIRED + 1;
  let risk = 0;
  let choices = 0;
  for (const move of MOVES) {
    if (!canMove(mask, move)) continue;
    const kept = count(cross(shift(mask, move), state.walls[state.passed]!));
    risk += Math.min(1, (state.flock.length - kept) / allowance);
    choices++;
  }
  return risk / choices;
}
