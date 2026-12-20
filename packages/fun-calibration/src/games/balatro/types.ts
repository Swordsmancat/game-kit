/**
 * Mini-Balatro calibration game: state, action and event shapes.
 * ZERO DOM / ZERO Node I/O.
 */
import type { CalibrationVariant } from '../../variants';

/** Card id 0..31: suit = id >> 3, rank = (id & 7) + 2 (ranks 2..9). */
export type CardId = number;

export const HAND_TYPES = [
  'high-card',
  'pair',
  'two-pair',
  'three-kind',
  'straight',
  'flush',
  'full-house',
  'four-kind',
  'straight-flush',
] as const;
export type HandType = (typeof HAND_TYPES)[number];

export const DISCARD_PLANS = ['chase-flush', 'chase-straight', 'chase-kind'] as const;
export type DiscardPlan = (typeof DISCARD_PLANS)[number];

export const JOKER_IDS = [
  'joker',
  'greedy',
  'lusty',
  'jolly',
  'zany',
  'crazy',
  'droll',
  'sly',
  'banner',
  'half',
  'even-steven',
  'runner',
  'green',
  'golden',
  'duo',
  'tribe',
  'order',
  'stencil',
  'cavendish',
] as const;
export type JokerId = (typeof JOKER_IDS)[number];

export interface JokerSlot {
  readonly id: JokerId;
  /** Scaling jokers keep their accumulated bonus here; 0 for the rest. */
  readonly counter: number;
}

export type BalatroPhase = 'blind' | 'shop' | 'won' | 'lost';

export interface PlayRecord {
  readonly handType: HandType;
  readonly chips: number;
  readonly mult: number;
  /** Points added to the blind, after any luck roll. */
  readonly gained: number;
  /** A conditional, scaling or multiplicative joker effect fired. */
  readonly synergy: boolean;
}

export interface BalatroState {
  readonly variant: CalibrationVariant;
  readonly seed: number;
  /** Number of RNG draws consumed; each draw uses `new Rng(mixSeed(seed, rngCounter))`. */
  readonly rngCounter: number;
  readonly phase: BalatroPhase;
  /** 0-based blind index across the run (ante = floor(blindIndex / 3)). */
  readonly blindIndex: number;
  readonly target: number;
  /** Suit (0..3) whose cards do not score this blind; -1 when none (only boss blinds debuff). */
  readonly debuffedSuit: number;
  readonly roundScore: number;
  readonly handsLeft: number;
  readonly discardsLeft: number;
  readonly hand: readonly CardId[];
  readonly drawPile: readonly CardId[];
  readonly money: number;
  readonly jokers: readonly JokerSlot[];
  readonly shop: readonly JokerId[];
  readonly rerollCost: number;
  readonly blindsCleared: number;
  readonly totalChips: number;
  readonly handsPlayed: number;
  readonly lastPlay: PlayRecord | null;
  /** Points scored by the latest action (0 for non-play actions). */
  readonly lastGain: number;
  /** The latest draw or shop offer gave nothing useful. */
  readonly lastDrought: boolean;
}

export type BalatroAction =
  | { readonly kind: 'play'; readonly decision: HandType; readonly cards: readonly CardId[] }
  | { readonly kind: 'discard'; readonly decision: DiscardPlan; readonly cards: readonly CardId[] }
  | { readonly kind: 'buy'; readonly itemId: JokerId }
  | { readonly kind: 'reroll' }
  | { readonly kind: 'leave' };

export type BalatroEvent =
  | { readonly type: 'played'; readonly handType: HandType; readonly chips: number; readonly mult: number; readonly gained: number }
  | { readonly type: 'discarded'; readonly count: number }
  | { readonly type: 'blind-cleared'; readonly blindIndex: number; readonly payout: number }
  | { readonly type: 'bought'; readonly jokerId: JokerId; readonly price: number }
  | { readonly type: 'rerolled'; readonly cost: number }
  | { readonly type: 'blind-started'; readonly blindIndex: number; readonly target: number; readonly debuffedSuit: number }
  | { readonly type: 'run-won' }
  | { readonly type: 'run-lost'; readonly blindIndex: number };
