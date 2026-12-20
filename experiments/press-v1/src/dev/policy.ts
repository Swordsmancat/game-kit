import { glyphs, isWin, progress, sides, type Action, type Glyph, type State } from '../core/model';
import { advance, legal } from '../core/rules';

// At equal net progress, prefer words already lined up at the heads, then reusable words further down.
function prospects(state: State): number {
  let ready = 0;
  let reusable = 0;
  for (const side of sides) {
    const { remaining, red } = state.columns[side];
    if (!remaining) continue;
    const word = state.rack[remaining[0] as Glyph];
    if (!red && remaining.startsWith(word)) ready += word.length - 1;
    for (const root of glyphs) {
      const piece = state.rack[root];
      if (piece.length > 1 && remaining.includes(piece)) reusable++;
    }
  }
  return ready / 8 + reusable / 32;
}

function value(state: State, depth: number): number {
  if (isWin(state)) return progress(state) + state.beatsLeft;
  if (!state.beatsLeft) return progress(state);
  if (!depth) return progress(state) + prospects(state);
  let best = -Infinity;
  for (const move of legal(state)) best = Math.max(best, value(advance(state, move), depth - 1));
  return best;
}

export function heuristic(state: State): Action | null {
  let chosen: Action | null = null;
  let best = -Infinity;
  // Compare three beats so a weld, a change of head and the new double can all take effect.
  for (const move of legal(state)) {
    const next = advance(state, move);
    const rank = value(next, 2) + progress(next) / 128;
    if (rank > best) {
      chosen = move;
      best = rank;
    }
  }
  return chosen;
}
