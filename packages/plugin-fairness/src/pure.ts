/**
 * Pure perceived-fairness & bad-luck protection math primitives (ZERO DOM / ZERO Node I/O).
 * All state is immutable and JSON-serializable for deterministic replay & save/load.
 * Never belongs in `@game-kit/core`; strictly opt-in via `@game-kit/plugin-fairness`.
 */
import type { Rng } from '@game-kit/core';

export interface FairnessOptions {
  readonly enabled?: boolean;
}

export interface BagState<T> {
  readonly pool: readonly T[];
  readonly remaining: readonly T[];
}

export function createBagState<T>(pool: readonly T[]): BagState<T> {
  if (pool.length === 0) throw new RangeError('Bag pool must be non-empty');
  return { pool: [...pool], remaining: [...pool] };
}

/**
 * Draws one item without replacement until the bag empties, then deterministically refills.
 * Prevents frustrating droughts or streaks in shop rolls, card draws, or event decks.
 */
export function drawFromBag<T>(
  state: BagState<T>,
  rng: Rng,
): { readonly item: T; readonly next: BagState<T> } {
  const source = state.remaining.length > 0 ? state.remaining : state.pool;
  if (source.length === 0) throw new RangeError('Cannot draw from empty bag');
  const idx = rng.int(source.length);
  const item = source[idx]!;
  const nextRemaining = [...source.slice(0, idx), ...source.slice(idx + 1)];
  return {
    item,
    next: {
      pool: state.pool,
      remaining: nextRemaining.length > 0 ? nextRemaining : [...state.pool],
    },
  };
}

const prdCache = new Map<number, number>();

function prdExpectedProbability(c: number): number {
  let failProd = 1;
  let expectedAttempts = 0;
  const maxN = Math.ceil(1 / c);
  for (let n = 1; n <= maxN; n += 1) {
    const p = Math.min(1, n * c);
    const pHitAtN = failProd * p;
    expectedAttempts += n * pHitAtN;
    failProd *= 1 - p;
    if (failProd <= 1e-12) break;
  }
  return expectedAttempts > 0 ? 1 / expectedAttempts : 1;
}

/** Solves Dota-style PRD constant `C` so long-run trigger rate matches `nominalChance`. */
export function computePrdConstant(nominalChance: number): number {
  if (nominalChance <= 0) return 0;
  if (nominalChance >= 1) return 1;
  const key = Math.round(nominalChance * 10000);
  const cached = prdCache.get(key);
  if (cached !== undefined) return cached;

  let lo = 0;
  let hi = nominalChance;
  for (let i = 0; i < 36; i += 1) {
    const mid = (lo + hi) * 0.5;
    if (prdExpectedProbability(mid) < nominalChance) lo = mid;
    else hi = mid;
  }
  const c = (lo + hi) * 0.5;
  prdCache.set(key, c);
  return c;
}

export interface PrdState {
  readonly misses: number;
}

/** Pseudo-Random Distribution roll: smooths crit/proc droughts while preserving nominal EV. */
export function rollPrd(
  state: PrdState,
  nominalChance: number,
  rng: Rng,
): { readonly hit: boolean; readonly effectiveChance: number; readonly next: PrdState } {
  const p = Math.max(0, Math.min(1, nominalChance));
  if (p <= 0) return { hit: false, effectiveChance: 0, next: { misses: state.misses + 1 } };
  if (p >= 1) return { hit: true, effectiveChance: 1, next: { misses: 0 } };
  const c = computePrdConstant(p);
  const effectiveChance = Math.min(1, c * (state.misses + 1));
  const roll = rng.nextU32() / 0x1_0000_0000;
  const hit = roll < effectiveChance;
  return {
    hit,
    effectiveChance,
    next: { misses: hit ? 0 : state.misses + 1 },
  };
}

export interface PityState {
  readonly streak: number;
}

/**
 * Soft-pity + hard-pity counter: holds `baseChance` until `softStart` consecutive misses,
 * then ramps linearly to guaranteed hit (`1.0`) at `hardCap`.
 */
export function rollWithPity(
  state: PityState,
  baseChance: number,
  softStart: number,
  hardCap: number,
  rng: Rng,
): { readonly hit: boolean; readonly effectiveChance: number; readonly next: PityState } {
  const base = Math.max(0, Math.min(1, baseChance));
  const cap = Math.max(1, Math.floor(hardCap));
  const soft = Math.max(0, Math.min(cap - 1, Math.floor(softStart)));
  const attempt = state.streak + 1;

  let effectiveChance = base;
  if (attempt >= cap) {
    effectiveChance = 1;
  } else if (attempt > soft) {
    const progress = (attempt - soft) / Math.max(1, cap - soft);
    effectiveChance = base + (1 - base) * progress;
  }

  const roll = rng.nextU32() / 0x1_0000_0000;
  const hit = effectiveChance >= 1 || roll < effectiveChance;
  return {
    hit,
    effectiveChance,
    next: { streak: hit ? 0 : state.streak + 1 },
  };
}

/**
 * Last-Stand Grace (dramatic 1-HP survival): if a single hit would reduce HP from above
 * `minTriggerRatio * maxHp` down to <= 0 while grace is available, clamps HP to 1 and consumes grace.
 */
export function applyLastStandGrace(
  currentHp: number,
  maxHp: number,
  incomingDamage: number,
  graceAvailable: boolean,
  minTriggerRatio = 0.2,
): { readonly nextHp: number; readonly graceConsumed: boolean; readonly triggered: boolean } {
  const dmg = Math.max(0, incomingDamage);
  const rawNext = currentHp - dmg;
  if (
    graceAvailable &&
    maxHp > 0 &&
    currentHp >= maxHp * minTriggerRatio &&
    currentHp > 1 &&
    rawNext <= 0
  ) {
    return { nextHp: 1, graceConsumed: true, triggered: true };
  }
  return {
    nextHp: Math.max(0, rawNext),
    graceConsumed: false,
    triggered: false,
  };
}
