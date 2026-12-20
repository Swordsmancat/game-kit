/**
 * Spire calibration mini: seeded randomness carried as a number in state, shuffling and drawing.
 * ZERO DOM / ZERO Node I/O.
 */
import { Rng } from '@game-kit/core';
import { MAX_HAND } from './content';
import type { CardId, PlayerCombat } from './types';

/** Runs `fn` on an Rng seeded from `rngState`; returns its result and the next rng state. */
export function withRng<T>(rngState: number, fn: (rng: Rng) => T): [T, number] {
  const rng = new Rng(rngState);
  const result = fn(rng);
  return [result, rng.nextU32()];
}

export function shuffle(cards: readonly CardId[], rng: Rng): CardId[] {
  const out = cards.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = rng.int(i + 1);
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

/** Draws up to `count` cards, reshuffling the discard pile into the draw pile when it runs out. */
export function drawCards(combat: PlayerCombat, count: number, rng: Rng): PlayerCombat {
  let draw = combat.draw;
  let discard = combat.discard;
  const hand = combat.hand.slice();
  for (let n = 0; n < count && hand.length < MAX_HAND; n += 1) {
    if (draw.length === 0) {
      if (discard.length === 0) break;
      draw = shuffle(discard, rng);
      discard = [];
    }
    hand.push(draw[0]!);
    draw = draw.slice(1);
  }
  return { ...combat, draw, discard, hand };
}

export function removeFirst(cards: readonly CardId[], id: CardId): CardId[] {
  const index = cards.indexOf(id);
  return index < 0 ? cards.slice() : [...cards.slice(0, index), ...cards.slice(index + 1)];
}
