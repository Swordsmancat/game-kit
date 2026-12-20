/**
 * Mini-Balatro scoring: chips x mult with jokers applied left to right, plus the variant rule
 * changes (`dominant` royal pair, `flat` additive points). The `luck` roll lives in the rules.
 * ZERO DOM / ZERO Node I/O.
 */
import type { CalibrationVariant } from '../../variants';
import { FLAT_POINTS_PER_JOKER_DOLLAR, FLAT_POINTS_PER_RANK, HAND_BASE, JOKERS, JOKER_SLOTS, cardRank, cardSuit } from './content';
import { candidatePlays, classifyHand, handFlags, scoringCards } from './hands';
import { HAND_TYPES, type CardId, type HandType, type JokerSlot } from './types';

export interface ScoringContext {
  readonly variant: CalibrationVariant;
  readonly jokers: readonly JokerSlot[];
  readonly discardsLeft: number;
  readonly debuffedSuit: number;
  /** The full hand the play comes from (the `dominant` pair reads it). */
  readonly hand: readonly CardId[];
}

export interface ScoredPlay {
  readonly cards: readonly CardId[];
  readonly handType: HandType;
  readonly chips: number;
  readonly mult: number;
  readonly score: number;
  readonly synergy: boolean;
}

function scoreStandard(ctx: ScoringContext, cards: readonly CardId[], handType: HandType): ScoredPlay {
  const flags = handFlags(handType);
  const scoring = scoringCards(cards, handType).filter((card) => cardSuit(card) !== ctx.debuffedSuit);
  let chips = HAND_BASE[handType].chips;
  for (const card of scoring) chips += cardRank(card);
  let mult = HAND_BASE[handType].mult;
  let synergy = false;
  const emptySlots = JOKER_SLOTS - ctx.jokers.length;
  for (const slot of ctx.jokers) {
    const def = JOKERS[slot.id];
    const counter = def.onPlay ? def.onPlay(slot.counter, flags) : slot.counter;
    const effect = def.effect({
      ...flags,
      scoring,
      playedCount: cards.length,
      discardsLeft: ctx.discardsLeft,
      emptySlots,
      counter,
    });
    if (!effect) continue;
    chips += effect.chips;
    mult = (mult + effect.addMult) * effect.xMult;
    if (def.interacts) synergy = true;
  }
  return { cards, handType, chips, mult, score: Math.floor(chips * mult), synergy };
}

function scoreFlat(ctx: ScoringContext, cards: readonly CardId[], handType: HandType): ScoredPlay {
  let points = 0;
  for (const card of cards) if (cardSuit(card) !== ctx.debuffedSuit) points += cardRank(card) * FLAT_POINTS_PER_RANK;
  for (const slot of ctx.jokers) {
    const def = JOKERS[slot.id];
    if (def.payout === undefined) points += def.price * FLAT_POINTS_PER_JOKER_DOLLAR;
  }
  return { cards, handType, chips: points, mult: 1, score: points, synergy: false };
}

/** Best standard-rule score per hand type among the hand's candidate plays. */
function bestPerType(ctx: ScoringContext, score: typeof scoreStandard): Map<HandType, ScoredPlay> {
  const best = new Map<HandType, ScoredPlay>();
  for (const cards of candidatePlays(ctx.hand)) {
    const handType = classifyHand(cards);
    const scored = score(ctx, cards, handType);
    const current = best.get(handType);
    if (!current || scored.score > current.score) best.set(handType, scored);
  }
  return best;
}

/** `dominant`: a pair is the royal hand and scores double the best standard play the whole hand could make. */
function royalPair(ctx: ScoringContext, play: ScoredPlay): ScoredPlay {
  let top = play.score;
  for (const other of bestPerType(ctx, scoreStandard).values()) top = Math.max(top, other.score);
  return { ...play, score: top * 2, synergy: true };
}

export function scorePlay(ctx: ScoringContext, cards: readonly CardId[]): ScoredPlay {
  const handType = classifyHand(cards);
  if (ctx.variant === 'flat') return scoreFlat(ctx, cards, handType);
  const play = scoreStandard(ctx, cards, handType);
  return ctx.variant === 'dominant' && handType === 'pair' ? royalPair(ctx, play) : play;
}

/** The best play of each hand type the hand can form, in hand-type order. */
export function rankPlays(ctx: ScoringContext): ScoredPlay[] {
  const best = bestPerType(ctx, ctx.variant === 'flat' ? scoreFlat : scoreStandard);
  const pair = best.get('pair');
  if (ctx.variant === 'dominant' && pair) {
    let top = 0;
    for (const play of best.values()) top = Math.max(top, play.score);
    best.set('pair', { ...pair, score: top * 2, synergy: true });
  }
  return [...best.values()].sort((a, b) => HAND_TYPES.indexOf(a.handType) - HAND_TYPES.indexOf(b.handType));
}

export function bestPlayScore(ctx: ScoringContext): number {
  let top = 0;
  for (const play of rankPlays(ctx)) top = Math.max(top, play.score);
  return top;
}
