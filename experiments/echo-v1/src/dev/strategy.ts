import { DEADLINE, distance, paths, type Cell, type State } from '../core/cave';
import { echo, legal, type Action } from '../core/rules';

// A miner on a marked cell still needs one step to clear it before it falls.
function windowFor(state: State, cell: Cell) {
  const steps = distance(cell);
  let due = DEADLINE;
  let spare = due - state.beat - steps;
  for (const fall of state.falls) {
    const index = paths[cell].indexOf(fall.cell);
    if (index < 0 || index > steps) continue;
    const margin = fall.at - state.beat - (steps - index + 1);
    if (margin < spare || (margin === spare && fall.at < due)) {
      spare = margin;
      due = fall.at;
    }
  }
  return { spare, due };
}

export function pressure(state: State): number {
  if (state.result !== 'playing') return state.result === 'rescued' ? 0 : 1;
  let margin = Infinity;
  for (const cell of state.miners) {
    if (cell !== 'exit') margin = Math.min(margin, windowFor(state, cell).spare);
  }
  return 1 / (1 + Math.max(0, margin));
}

export function heuristic(state: State): Action | null {
  const moves = legal(state);
  if (moves.length < 2) return moves[0] ?? null;
  const priority = state.miners.filter(cell => cell !== 'exit')
    .map(cell => ({ cell, ...windowFor(state, cell) }))
    .sort((a, b) => a.spare - b.spare || a.due - b.due || distance(b.cell) - distance(a.cell));

  // Compare who moves in urgency order. On an equal rescue, pre-align the
  // upper fork for the next deep miner before the lower fork is released.
  let best = -1;
  let choice: Action | null = null;
  for (const action of moves) {
    const { route, switches } = echo(state, action.decision);
    let advance = 0;
    let aligned = 0;
    for (const { cell } of priority) {
      advance = advance * 2 + Number(route.includes(cell));
      aligned = aligned * 2 + Number(cell.startsWith(switches.upper));
    }
    const value = advance * (1 << priority.length) + aligned;
    if (value > best) {
      best = value;
      choice = action;
    }
  }
  return choice;
}
