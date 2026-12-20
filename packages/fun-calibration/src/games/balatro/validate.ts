/**
 * Mini-Balatro structural state validation (adapter `validateState`). ZERO DOM / ZERO Node I/O.
 */
import { CALIBRATION_VARIANTS } from '../../variants';
import {
  DECK_SIZE,
  DISCARDS_PER_BLIND,
  HANDS_PER_BLIND,
  HAND_SIZE,
  JOKER_SLOTS,
  SHOP_SIZE,
  TOTAL_BLINDS,
} from './content';
import { JOKER_IDS, type BalatroState } from './types';

const isInt = (value: unknown, min: number, max: number): boolean =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

function validCards(hand: unknown, drawPile: unknown): boolean {
  if (!Array.isArray(hand) || !Array.isArray(drawPile) || hand.length > HAND_SIZE) return false;
  const all = [...hand, ...drawPile];
  return all.every((card) => isInt(card, 0, DECK_SIZE - 1)) && new Set(all).size === all.length;
}

/** Returns the state when every invariant holds, otherwise null. */
export function validateBalatroState(value: unknown): BalatroState | null {
  if (typeof value !== 'object' || value === null) return null;
  const s = value as BalatroState;
  if (!(CALIBRATION_VARIANTS as readonly unknown[]).includes(s.variant)) return null;
  if (!['blind', 'shop', 'won', 'lost'].includes(s.phase)) return null;
  if (!isInt(s.seed, 0, 0xffffffff) || !isInt(s.rngCounter, 0, Number.MAX_SAFE_INTEGER)) return null;
  if (!isInt(s.blindIndex, 0, TOTAL_BLINDS - 1) || !isInt(s.blindsCleared, 0, TOTAL_BLINDS)) return null;
  if (!isInt(s.target, 1, Number.MAX_SAFE_INTEGER) || !isInt(s.roundScore, 0, Number.MAX_SAFE_INTEGER)) return null;
  if (!isInt(s.debuffedSuit, -1, 3) || !isInt(s.money, 0, Number.MAX_SAFE_INTEGER)) return null;
  if (!isInt(s.handsLeft, 0, HANDS_PER_BLIND) || !isInt(s.discardsLeft, 0, DISCARDS_PER_BLIND)) return null;
  if (!isInt(s.totalChips, 0, Number.MAX_SAFE_INTEGER) || !isInt(s.handsPlayed, 0, Number.MAX_SAFE_INTEGER)) return null;
  if (!validCards(s.hand, s.drawPile)) return null;
  if (!Array.isArray(s.jokers) || s.jokers.length > JOKER_SLOTS) return null;
  const ownedIds = s.jokers.map((slot) => slot.id);
  if (!s.jokers.every((slot) => JOKER_IDS.includes(slot.id) && isInt(slot.counter, 0, Number.MAX_SAFE_INTEGER))) return null;
  if (new Set(ownedIds).size !== ownedIds.length) return null;
  if (!Array.isArray(s.shop) || s.shop.length > SHOP_SIZE) return null;
  if (!s.shop.every((id) => JOKER_IDS.includes(id) && !ownedIds.includes(id))) return null;
  if (s.phase === 'blind' && (s.roundScore >= s.target || s.handsLeft === 0 || s.hand.length === 0)) return null;
  if (s.phase === 'blind' && s.blindsCleared !== s.blindIndex) return null;
  if (s.phase === 'shop' && (s.hand.length > 0 || s.blindsCleared !== s.blindIndex + 1)) return null;
  if (s.phase === 'won' && s.blindsCleared !== TOTAL_BLINDS) return null;
  return s;
}
