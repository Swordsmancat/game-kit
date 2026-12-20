import { advance, HEIGHT, legal, MARKS, ORDER, outcome, type Action, type State } from '../core/kiln';

export function litMarks(s: State) {
  return s.stacks.reduce((sum, stack) => sum + stack.lit, 0);
}

/** Optimistic lower bound if each stack could choose its fire and cooling independently. */
export function minimumSteps(s: State) {
  const cycle = MARKS + 1;
  for (let t = 0; t <= HEIGHT * cycle; t++) {
    let count = s.delivered;
    for (const stack of s.stacks) count += Math.min(stack.pieces.length, Math.floor((stack.lit + t) / cycle));
    if (count >= ORDER) return t;
  }
  return Infinity;
}

// Compare routes to the next opening only. A five-fire horizon covers even three
// identical last marks after two different two-mark prefixes (文文 and 武武).
export function heuristic(start: State): Action | null {
  let best: Action | null = null;
  let bestValue = -Infinity;
  function plan(s: State, first?: Action) {
    for (const action of legal(s)) {
      if (s.steps - start.steps === 5 && action.decision !== '开风门') continue;
      const next = advance(s, action);
      const move = first ?? action;
      const steps = next.steps - start.steps;
      const result = outcome(next);
      if (action.decision !== '开风门' && result === 'firing') {
        plan(next, move);
        continue;
      }
      // A delivery is worth about three steps. Keep partial heat, pay for
      // breakage, and avoid any route already too late even in independent kilns.
      let value = 3 * next.lastBatch + litMarks(next) / 2 - steps - (next.cracked - start.cracked);
      if (result === 'fulfilled') value = 100 - steps;
      else if (minimumSteps(next) > next.stepLimit - next.steps) value -= 100;
      else if (!next.lastBatch) value -= 10;
      if (value > bestValue) {
        bestValue = value;
        best = move;
      }
    }
  }
  plan(start);
  return best;
}
