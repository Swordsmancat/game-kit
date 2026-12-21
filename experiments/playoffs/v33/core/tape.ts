import { hz, idle, Pointer, type Input, type Round, type Rules } from './types';

// A change at t applies before step t + 1. Consecutive snow turns always record a direction.
export type Change = [number, number, number, number];
export type Tape = { seed: number; frames: number; changes: Change[] };
export const fresh = (seed: number): Tape => ({ seed, frames: 0, changes: [] });

export function record(tape: Tape, input: Input, turns: boolean) {
  const { mask } = input;
  const x = mask & Pointer ? input.x : 0, y = mask & Pointer ? input.y : 0;
  const last = tape.changes.at(-1);
  if (turns || mask !== (last?.[1] ?? 0) || (mask & Pointer && (x !== last?.[2] || y !== last?.[3]))) {
    tape.changes.push([tape.frames, mask, x, y]);
  }
  tape.frames++;
}

export function continues(before: Tape, after: Tape) {
  return before.seed === after.seed && before.frames <= after.frames && before.changes.every((c, i) =>
    c.every((v, j) => after.changes[i]?.[j] === v)) && (after.changes[before.changes.length]?.[0] ?? Infinity) >= before.frames;
}

export function replay(rules: Rules, tape: Tape, turns: boolean) {
  if (!tape || ![0, 1].includes(tape.seed) || !Number.isInteger(tape.frames) || tape.frames < 1 ||
      tape.frames > (turns ? 40 : hz * 60) || !Array.isArray(tape.changes) || tape.changes.length > tape.frames) return null;
  let state = rules.init(tape.seed), input = idle, at = 0, presses = 0;
  let first: number | null = null, firstSpecial: number | null = null, previous = 0, longest = 0;
  for (let frame = 0; frame < tape.frames; frame++) {
    if (state.end) return null;
    const change = tape.changes[at];
    if (change?.[0] === frame) {
      if (!Array.isArray(change) || change.length !== 4 || !change.every(Number.isInteger)) return null;
      const [, mask, x, y] = change;
      if (mask < 0 || mask > 63 || x < 0 || y < 0 || x > 800 || y > 450 ||
          (!(mask & Pointer) && (x || y)) || (turns && ![1, 2, 4, 8].includes(mask))) return null;
      if (turns || mask & ~input.mask) presses++;
      input = { mask, x, y };
      at++;
    } else if (turns) return null;
    const next: Round = rules.step(state, input);
    if (next.frame !== frame + 1) return null;
    if (next.hits > state.hits) {
      first ??= next.frame;
      longest = Math.max(longest, next.frame - previous);
      previous = next.frame;
    }
    if (next.special > state.special) firstSpecial ??= next.frame;
    state = next;
  }
  if (at !== tape.changes.length) return null;
  const unit = (value: number | null) => value === null || turns ? value : Math.round(value * 100 / hz) / 100;
  return { state, stats: { presses, duration: unit(tape.frames), unit: turns ? '步' : '秒', first: unit(first),
    longestGap: unit(Math.max(longest, tape.frames - previous)), firstSpecial: unit(firstSpecial), hits: state.hits,
    special: state.special, score: state.score, end: state.end, ...(state.upgrades && { upgrades: state.upgrades }) } };
}
