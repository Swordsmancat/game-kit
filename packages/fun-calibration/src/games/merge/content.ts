/**
 * Merge (合成大西瓜 mini) content: the fruit chain, the fixed opener, and the per-variant rule
 * constants. Every variant shares the same jar width and decision space (drop column).
 * ZERO DOM / ZERO Node I/O.
 */
import type { CalibrationVariant } from '../../variants';

/** Fruit chain, tier 1..11 (index = tier - 1). */
export const FRUITS = [
  'grape',
  'cherry',
  'orange',
  'lemon',
  'kiwi',
  'tomato',
  'peach',
  'pineapple',
  'coconut',
  'half-melon',
  'watermelon',
] as const;
export type FruitId = (typeof FRUITS)[number];

export const MAX_TIER = FRUITS.length;
/** Only the five smallest fruits are ever handed to the player. */
export const DROP_TIERS = 5;
/** Fixed opener so the first merge happens within seconds, then uniform random. */
export const OPENING: readonly number[] = [1, 1, 2, 3, 3, 4];
export const COLUMNS = 6;
/** Score bonus for creating the target fruit (the "西瓜 +100" moment). */
export const WIN_BONUS = 100;

export interface MergeRules {
  readonly rows: number;
  readonly dropBudget: number;
  /** Tier whose creation wins the run (tier variants). */
  readonly targetTier: number;
  /**
   * Per-mille chance, rolled after every drop and independent of it, that a melon falls from
   * the sky (instant win); the same chance again of a quake (instant loss).
   */
  readonly fatePerMille: number;
  /** Column whose top (or empty floor) swallows any dropped piece into max(top, piece) + 1. */
  readonly goldenColumn: number | null;
  /** Point multiplier applied to the golden-column merge. */
  readonly goldenPointMultiplier: number;
  /** Flat variant: pieces are juiced on landing for a fixed table value; no board, no merges. */
  readonly flat: boolean;
  /** Flat variant: juice score that wins the run. */
  readonly flatTargetScore: number;
}

const ORIGINAL: MergeRules = {
  rows: 6,
  dropBudget: 200,
  targetTier: 10,
  fatePerMille: 0,
  goldenColumn: null,
  goldenPointMultiplier: 1,
  flat: false,
  flatTargetScore: 0,
};

export const VARIANT_RULES: Readonly<Record<CalibrationVariant, MergeRules>> = {
  original: ORIGINAL,
  luck: { ...ORIGINAL, fatePerMille: 20 },
  dominant: { ...ORIGINAL, goldenColumn: 2, goldenPointMultiplier: 25 },
  trivial: { ...ORIGINAL, rows: 8, targetTier: 6 },
  hopeless: { ...ORIGINAL, targetTier: 11 },
  flat: { ...ORIGINAL, flat: true, flatTargetScore: 1180 },
};

/**
 * Flat juice table `[column][tier - 1]`: each column pays double for one favoured tier
 * (column c favours tier c % 5 + 1), otherwise base value. Fixed, so a drop's value never
 * depends on the board or on any other drop.
 */
export const FLAT_BASE_POINTS = 1;
export function flatJuicePoints(column: number, tier: number): number {
  const favoured = (column % DROP_TIERS) + 1 === tier;
  return FLAT_BASE_POINTS * tier * (favoured ? 2 : 1);
}
