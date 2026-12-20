/**
 * Spire calibration mini, `luck` variant: fate rolls keyed only by the run seed and the moment, so
 * the same seed rolls the same fate whatever the player chose.
 * ZERO DOM / ZERO Node I/O.
 */
import { mixSeed, Rng } from '@game-kit/core';

const FATE_SALT = 0x1acc;
const BLESSED_CHANCE = 50;

export function fate(seed: number, ...keys: number[]): Rng {
  return new Rng(mixSeed(seed, FATE_SALT, ...keys));
}

/** One coin per run: a blessed run meets feeble enemies, a cursed run overwhelming ones. */
export function isBlessedRun(seed: number): boolean {
  return fate(seed, 0xb1e5).chance(BLESSED_CHANCE);
}
