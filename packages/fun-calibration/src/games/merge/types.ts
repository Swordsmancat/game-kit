/**
 * Merge (合成大西瓜 mini) state, action and event types. States are immutable values.
 * ZERO DOM / ZERO Node I/O.
 */
import type { CalibrationVariant } from '../../variants';

/** Jar columns, bottom-up fruit tiers (1..11). */
export type Jar = readonly (readonly number[])[];

export type MergePhase = 'play' | 'won' | 'lost';
export type MergeEndReason = 'target' | 'overflow' | 'budget' | 'sky-melon' | 'quake';

export interface DropRecord {
  /** Column the player chose. */
  readonly chosen: number;
  /** Column the piece settled in after rolling. */
  readonly landed: number;
  readonly tier: number;
  readonly merges: number;
  /** Score gained by this drop, win bonus included. */
  readonly gain: number;
}

export interface MergeState {
  readonly variant: CalibrationVariant;
  readonly seed: number;
  readonly rngState: number;
  readonly jar: Jar;
  /** Piece in hand. */
  readonly current: number;
  /** Previewed next piece. */
  readonly next: number;
  readonly dropsUsed: number;
  readonly score: number;
  readonly phase: MergePhase;
  readonly endReason: MergeEndReason | null;
  /** Largest tier ever present in the jar (or juiced, in flat). */
  readonly maxTier: number;
  /** Bit (tier - 1) set when that tier was created by a merge (juiced, in flat). */
  readonly createdMask: number;
  readonly totalMerges: number;
  readonly maxChain: number;
  readonly last: DropRecord | null;
}

export interface MergeAction {
  readonly kind: 'drop';
  /** Column index 0..COLUMNS-1. */
  readonly decision: number;
}

export type MergeEvent =
  | { readonly type: 'drop'; readonly chosen: number; readonly landed: number; readonly tier: number }
  | { readonly type: 'merge'; readonly merges: number; readonly points: number; readonly topTier: number }
  | { readonly type: 'end'; readonly phase: 'won' | 'lost'; readonly reason: MergeEndReason }
  | { readonly type: 'ignored'; readonly reason: string };

/** Deterministic outcome of placing one piece, without any randomness. */
export interface Placement {
  readonly jar: Jar;
  readonly landed: number;
  readonly merges: number;
  readonly points: number;
  /** Highest tier created by a merge this placement (0 if none). */
  readonly topCreated: number;
  /** Bit mask of tiers created by merges this placement. */
  readonly createdMask: number;
  /** A column ended above the jar's red line. */
  readonly overflow: boolean;
}
