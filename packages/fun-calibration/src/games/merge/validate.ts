/**
 * Merge state invariants: shape, ranges, jar capacity, and "no unresolved fusion left".
 * ZERO DOM / ZERO Node I/O.
 */
import { CALIBRATION_VARIANTS, type CalibrationVariant } from '../../variants';
import { COLUMNS, DROP_TIERS, MAX_TIER, VARIANT_RULES } from './content';
import type { MergeState } from './types';

function isInt(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/** Returns a description of the first broken invariant, or null when the state is sound. */
export function findMergeIssue(state: unknown): string | null {
  if (typeof state !== 'object' || state === null) return 'state is not an object';
  const s = state as Partial<MergeState>;
  if (!(CALIBRATION_VARIANTS as readonly unknown[]).includes(s.variant)) return 'unknown variant';
  const rules = VARIANT_RULES[s.variant as CalibrationVariant];
  if (!isInt(s.seed, -0x8000_0000, 0xffff_ffff)) return 'seed is not a 32-bit integer';
  if (!isInt(s.rngState, 0, 0xffff_ffff)) return 'rngState is not a uint32';
  if (!isInt(s.dropsUsed, 0, rules.dropBudget)) return 'dropsUsed out of range';
  if (!isInt(s.score, 0, Number.MAX_SAFE_INTEGER)) return 'score is not a non-negative integer';
  if (!isInt(s.current, 1, DROP_TIERS) || !isInt(s.next, 1, DROP_TIERS)) return 'hand piece out of range';
  if (!isInt(s.maxTier, 0, MAX_TIER)) return 'maxTier out of range';
  if (!isInt(s.totalMerges, 0, Number.MAX_SAFE_INTEGER) || !isInt(s.maxChain, 0, s.totalMerges)) {
    return 'merge counters out of range';
  }
  if (s.phase === 'play') {
    if (s.endReason !== null) return 'running state has an end reason';
    if (s.dropsUsed >= rules.dropBudget) return 'running state exhausted its drop budget';
  } else if (s.phase === 'won' || s.phase === 'lost') {
    if (s.endReason === null || s.endReason === undefined) return 'finished state lacks an end reason';
  } else {
    return 'unknown phase';
  }

  const jar = s.jar;
  if (!Array.isArray(jar) || jar.length !== COLUMNS) return 'jar column count mismatch';
  const capacity = s.phase === 'play' ? rules.rows : rules.rows + 1;
  for (let c = 0; c < COLUMNS; c++) {
    const col: unknown = jar[c];
    if (!Array.isArray(col)) return `column ${c} is not an array`;
    if (col.length > capacity) return `column ${c} exceeds the jar`;
    if (rules.flat && col.length > 0) return 'flat jar holds fruit';
    for (let i = 0; i < col.length; i++) {
      const t: unknown = col[i];
      if (!isInt(t, 1, MAX_TIER)) return `cell (${c},${i}) tier out of range`;
      if (t > s.maxTier) return `cell (${c},${i}) exceeds maxTier`;
      if (t < MAX_TIER && (col[i + 1] === t || jar[c + 1]?.[i] === t)) return `unresolved fusion at (${c},${i})`;
    }
  }
  return null;
}

export function validateMergeState(state: unknown): MergeState | null {
  return findMergeIssue(state) === null ? (state as MergeState) : null;
}
