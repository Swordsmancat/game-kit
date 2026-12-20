/**
 * Mini-Balatro content: run constants, poker-hand base values, blind targets and the joker pool.
 * ZERO DOM / ZERO Node I/O.
 */
import type { CalibrationVariant } from '../../variants';
import type { CardId, HandType, JokerId } from './types';

export const HAND_SIZE = 8;
export const MAX_PLAY = 5;
export const HANDS_PER_BLIND = 4;
export const DISCARDS_PER_BLIND = 3;
export const JOKER_SLOTS = 5;
export const SHOP_SIZE = 3;
export const START_MONEY = 4;
export const BASE_REROLL_COST = 3;
export const ANTES = 3;
export const BLINDS_PER_ANTE = 3;
export const TOTAL_BLINDS = ANTES * BLINDS_PER_ANTE;
export const DECK_SIZE = 32;

/** Score target per ante for the small blind; big = 1.5x, boss = 2x (Balatro ratios). */
const ANTE_BASE = [300, 1200, 4500] as const;
const BLIND_FACTOR = [1, 1.5, 2] as const;
const BLIND_REWARD = [3, 4, 5] as const;
/** Challenge scale per variant: only trivial / hopeless move it. */
const VARIANT_TARGET_SCALE: Readonly<Record<CalibrationVariant, number>> = {
  original: 1,
  luck: 1,
  dominant: 1,
  trivial: 0.05,
  hopeless: 3,
  flat: 1,
};

export function blindTarget(variant: CalibrationVariant, blindIndex: number): number {
  const ante = Math.floor(blindIndex / BLINDS_PER_ANTE);
  const slot = blindIndex % BLINDS_PER_ANTE;
  const base = ANTE_BASE[ante] ?? ANTE_BASE[ANTE_BASE.length - 1]!;
  return Math.round(base * BLIND_FACTOR[slot]! * VARIANT_TARGET_SCALE[variant]);
}

export function blindReward(blindIndex: number): number {
  return BLIND_REWARD[blindIndex % BLINDS_PER_ANTE]!;
}

export function isBossBlind(blindIndex: number): boolean {
  return blindIndex % BLINDS_PER_ANTE === BLINDS_PER_ANTE - 1;
}

/** Interest: $1 per $5 held, capped at $5. */
export function interest(money: number): number {
  return Math.min(5, Math.floor(money / 5));
}

export const HAND_BASE: Readonly<Record<HandType, { readonly chips: number; readonly mult: number }>> = {
  'high-card': { chips: 5, mult: 1 },
  pair: { chips: 10, mult: 2 },
  'two-pair': { chips: 20, mult: 2 },
  'three-kind': { chips: 30, mult: 3 },
  straight: { chips: 30, mult: 4 },
  flush: { chips: 35, mult: 4 },
  'full-house': { chips: 40, mult: 4 },
  'four-kind': { chips: 60, mult: 7 },
  'straight-flush': { chips: 100, mult: 8 },
};

/**
 * `luck` variant: a play adds only LUCK_SKILL_SHARE of its real score, plus a roll of one of
 * LUCK_ROLL_SHARES (uniform) times the blind target, so the rolls decide whether a blind clears.
 */
export const LUCK_SKILL_SHARE = 0.02;
export const LUCK_ROLL_SHARES = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8] as const;

/**
 * `flat` variant: each played card adds rank x FLAT_POINTS_PER_RANK and each scoring joker adds
 * price x FLAT_POINTS_PER_JOKER_DOLLAR, with no hand-type base and no multiplication.
 */
export const FLAT_POINTS_PER_RANK = 10;
export const FLAT_POINTS_PER_JOKER_DOLLAR = 90;

export const cardSuit = (card: CardId): number => card >> 3;
/** A card's rank (2..9) is also the chips it adds when it scores. */
export const cardRank = (card: CardId): number => (card & 7) + 2;

/** What a joker sees when the played hand is scored. */
export interface JokerContext {
  readonly hasPair: boolean;
  readonly hasThree: boolean;
  readonly hasStraight: boolean;
  readonly hasFlush: boolean;
  /** Scoring cards that are not debuffed. */
  readonly scoring: readonly CardId[];
  readonly playedCount: number;
  readonly discardsLeft: number;
  readonly emptySlots: number;
  /** Scaling counter after this play's own increment. */
  readonly counter: number;
}

export interface JokerEffect {
  readonly chips: number;
  readonly addMult: number;
  readonly xMult: number;
}

export type JokerRarity = 'common' | 'uncommon' | 'rare';

export interface JokerDef {
  readonly id: JokerId;
  readonly price: number;
  readonly rarity: JokerRarity;
  /** True when its effect depends on hand type, cards, other slots or run history (an interaction). */
  readonly interacts: boolean;
  readonly effect: (ctx: JokerContext) => JokerEffect | null;
  /** Scaling: counter change when a hand is played (before scoring). */
  readonly onPlay?: (counter: number, ctx: Pick<JokerContext, 'hasStraight'>) => number;
  /** Scaling: counter change when cards are discarded. */
  readonly onDiscard?: (counter: number) => number;
  /** Economy: money paid out when a blind is cleared. */
  readonly payout?: number;
}

const chips = (amount: number): JokerEffect => ({ chips: amount, addMult: 0, xMult: 1 });
const mult = (amount: number): JokerEffect => ({ chips: 0, addMult: amount, xMult: 1 });
const times = (factor: number): JokerEffect => ({ chips: 0, addMult: 0, xMult: factor });
const countSuit = (cards: readonly CardId[], suit: number): number =>
  cards.reduce((n, c) => n + (cardSuit(c) === suit ? 1 : 0), 0);

const JOKER_LIST: readonly JokerDef[] = [
  { id: 'joker', price: 3, rarity: 'common', interacts: false, effect: () => mult(4) },
  { id: 'greedy', price: 4, rarity: 'common', interacts: true, effect: (c) => (countSuit(c.scoring, 0) > 0 ? mult(3 * countSuit(c.scoring, 0)) : null) },
  { id: 'lusty', price: 4, rarity: 'common', interacts: true, effect: (c) => (countSuit(c.scoring, 1) > 0 ? mult(3 * countSuit(c.scoring, 1)) : null) },
  { id: 'jolly', price: 4, rarity: 'common', interacts: true, effect: (c) => (c.hasPair ? mult(8) : null) },
  { id: 'zany', price: 4, rarity: 'common', interacts: true, effect: (c) => (c.hasThree ? mult(12) : null) },
  { id: 'crazy', price: 4, rarity: 'common', interacts: true, effect: (c) => (c.hasStraight ? mult(12) : null) },
  { id: 'droll', price: 4, rarity: 'common', interacts: true, effect: (c) => (c.hasFlush ? mult(10) : null) },
  { id: 'sly', price: 3, rarity: 'common', interacts: true, effect: (c) => (c.hasPair ? chips(50) : null) },
  { id: 'banner', price: 5, rarity: 'common', interacts: true, effect: (c) => (c.discardsLeft > 0 ? chips(30 * c.discardsLeft) : null) },
  { id: 'half', price: 5, rarity: 'common', interacts: true, effect: (c) => (c.playedCount <= 3 ? mult(20) : null) },
  {
    id: 'even-steven',
    price: 4,
    rarity: 'common',
    interacts: true,
    effect: (c) => {
      const evens = c.scoring.reduce((n, card) => n + (cardRank(card) % 2 === 0 ? 1 : 0), 0);
      return evens > 0 ? mult(4 * evens) : null;
    },
  },
  {
    id: 'runner',
    price: 5,
    rarity: 'uncommon',
    interacts: true,
    effect: (c) => (c.counter > 0 ? chips(c.counter) : null),
    onPlay: (counter, c) => counter + (c.hasStraight ? 15 : 0),
  },
  {
    id: 'green',
    price: 4,
    rarity: 'uncommon',
    interacts: true,
    effect: (c) => (c.counter > 0 ? mult(c.counter) : null),
    onPlay: (counter) => counter + 1,
    onDiscard: (counter) => Math.max(0, counter - 1),
  },
  { id: 'golden', price: 6, rarity: 'uncommon', interacts: false, effect: () => null, payout: 4 },
  { id: 'duo', price: 7, rarity: 'uncommon', interacts: true, effect: (c) => (c.hasPair ? times(2) : null) },
  { id: 'tribe', price: 7, rarity: 'uncommon', interacts: true, effect: (c) => (c.hasFlush ? times(2) : null) },
  { id: 'order', price: 8, rarity: 'rare', interacts: true, effect: (c) => (c.hasStraight ? times(3) : null) },
  { id: 'stencil', price: 8, rarity: 'rare', interacts: true, effect: (c) => times(1 + c.emptySlots) },
  { id: 'cavendish', price: 8, rarity: 'rare', interacts: false, effect: () => times(2) },
];

export const JOKERS: Readonly<Record<JokerId, JokerDef>> = Object.fromEntries(
  JOKER_LIST.map((def) => [def.id, def]),
) as Record<JokerId, JokerDef>;

export const JOKER_IDS_BY_RARITY: Readonly<Record<JokerRarity, readonly JokerId[]>> = {
  common: JOKER_LIST.filter((def) => def.rarity === 'common').map((def) => def.id),
  uncommon: JOKER_LIST.filter((def) => def.rarity === 'uncommon').map((def) => def.id),
  rare: JOKER_LIST.filter((def) => def.rarity === 'rare').map((def) => def.id),
};

/** Shop rarity roll out of 100 (Balatro 70/25/5). */
export const RARITY_ROLL: readonly { readonly rarity: JokerRarity; readonly upTo: number }[] = [
  { rarity: 'common', upTo: 70 },
  { rarity: 'uncommon', upTo: 95 },
  { rarity: 'rare', upTo: 100 },
];
