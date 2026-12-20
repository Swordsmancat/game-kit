/**
 * Mini-Balatro poker-hand analysis: classify a played set, find its scoring cards, enumerate the
 * candidate plays and discard plans of an 8-card hand. ZERO DOM / ZERO Node I/O.
 */
import { MAX_PLAY, cardRank, cardSuit } from './content';
import type { CardId, DiscardPlan, HandType } from './types';

export interface HandFlags {
  readonly hasPair: boolean;
  readonly hasThree: boolean;
  readonly hasStraight: boolean;
  readonly hasFlush: boolean;
}

export function handFlags(type: HandType): HandFlags {
  return {
    hasPair: type === 'pair' || type === 'two-pair' || type === 'three-kind' || type === 'full-house' || type === 'four-kind',
    hasThree: type === 'three-kind' || type === 'full-house' || type === 'four-kind',
    hasStraight: type === 'straight' || type === 'straight-flush',
    hasFlush: type === 'flush' || type === 'straight-flush',
  };
}

function rankCounts(cards: readonly CardId[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const card of cards) counts.set(cardRank(card), (counts.get(cardRank(card)) ?? 0) + 1);
  return counts;
}

export function classifyHand(cards: readonly CardId[]): HandType {
  const counts = [...rankCounts(cards).values()].sort((a, b) => b - a);
  const five = cards.length === 5;
  const flush = five && cards.every((card) => cardSuit(card) === cardSuit(cards[0]!));
  const ranks = cards.map(cardRank);
  const straight = five && counts.length === 5 && Math.max(...ranks) - Math.min(...ranks) === 4;
  if (straight && flush) return 'straight-flush';
  if (counts[0] === 4) return 'four-kind';
  if (counts[0] === 3 && counts[1] === 2) return 'full-house';
  if (flush) return 'flush';
  if (straight) return 'straight';
  if (counts[0] === 3) return 'three-kind';
  if (counts[0] === 2 && counts[1] === 2) return 'two-pair';
  if (counts[0] === 2) return 'pair';
  return 'high-card';
}

/** Cards of a played set that add chips (Balatro: kickers outside the hand do not score). */
export function scoringCards(cards: readonly CardId[], type: HandType): readonly CardId[] {
  switch (type) {
    case 'straight':
    case 'flush':
    case 'full-house':
    case 'straight-flush':
      return cards;
    case 'high-card': {
      let best = cards[0]!;
      for (const card of cards) if (cardRank(card) > cardRank(best)) best = card;
      return [best];
    }
    default: {
      const counts = rankCounts(cards);
      return cards.filter((card) => (counts.get(cardRank(card)) ?? 0) >= 2);
    }
  }
}

function groupByRank(hand: readonly CardId[]): Map<number, CardId[]> {
  const groups = new Map<number, CardId[]>();
  for (const card of hand) {
    const group = groups.get(cardRank(card));
    if (group) group.push(card);
    else groups.set(cardRank(card), [card]);
  }
  return groups;
}

function combinations(items: readonly CardId[], size: number): CardId[][] {
  if (size === 0) return [[]];
  const out: CardId[][] = [];
  for (let i = 0; i <= items.length - size; i += 1) {
    for (const rest of combinations(items.slice(i + 1), size - 1)) out.push([items[i]!, ...rest]);
  }
  return out;
}

/** Candidate card sets worth playing from a hand; the scorer keeps the best per hand type. */
export function candidatePlays(hand: readonly CardId[]): CardId[][] {
  const out: CardId[][] = [];
  const groups = groupByRank(hand);
  const ranks = [...groups.keys()].sort((a, b) => b - a);
  for (const rank of ranks) {
    const group = groups.get(rank)!;
    out.push([group[0]!]);
    if (group.length >= 2) out.push(...combinations(group, 2));
    if (group.length >= 3) out.push(...combinations(group, 3));
    if (group.length === 4) out.push([...group]);
  }
  const multi = ranks.filter((rank) => groups.get(rank)!.length >= 2);
  for (let i = 0; i < multi.length; i += 1) {
    for (let j = 0; j < multi.length; j += 1) {
      if (i === j) continue;
      const a = groups.get(multi[i]!)!;
      const b = groups.get(multi[j]!)!;
      if (i < j) out.push([a[0]!, a[1]!, b[0]!, b[1]!]);
      if (a.length >= 3) out.push([a[0]!, a[1]!, a[2]!, b[0]!, b[1]!]);
    }
  }
  for (let low = 2; low <= 5; low += 1) {
    const run = [0, 1, 2, 3, 4].map((offset) => groups.get(low + offset));
    if (run.every((group) => group !== undefined)) {
      out.push(run.map((group) => group![0]!));
      for (let suit = 0; suit < 4; suit += 1) {
        const suited = run.map((group) => group!.find((card) => cardSuit(card) === suit));
        if (suited.every((card) => card !== undefined)) out.push(suited as CardId[]);
      }
    }
  }
  for (let suit = 0; suit < 4; suit += 1) {
    const suited = hand.filter((card) => cardSuit(card) === suit).sort((a, b) => cardRank(b) - cardRank(a));
    if (suited.length >= MAX_PLAY) out.push(suited.slice(0, MAX_PLAY));
  }
  return out;
}

function lowestFirst(cards: readonly CardId[]): CardId[] {
  return [...cards].sort((a, b) => cardRank(a) - cardRank(b) || a - b);
}

/** Cards each discard plan throws away (lowest first, at most five); empty when the plan has nothing to throw. */
export function discardPlan(hand: readonly CardId[], plan: DiscardPlan): readonly CardId[] {
  let keep: (card: CardId) => boolean;
  if (plan === 'chase-flush') {
    let bestSuit = 0;
    let bestKey = -1;
    for (let suit = 0; suit < 4; suit += 1) {
      const suited = hand.filter((card) => cardSuit(card) === suit);
      const key = suited.length * 100 + suited.reduce((sum, card) => sum + cardRank(card), 0);
      if (key > bestKey) {
        bestKey = key;
        bestSuit = suit;
      }
    }
    keep = (card) => cardSuit(card) === bestSuit;
  } else if (plan === 'chase-straight') {
    const present = new Set(hand.map(cardRank));
    let bestLow = 2;
    let bestCount = -1;
    for (let low = 2; low <= 5; low += 1) {
      let count = 0;
      for (let rank = low; rank < low + 5; rank += 1) if (present.has(rank)) count += 1;
      if (count >= bestCount) {
        bestCount = count;
        bestLow = low;
      }
    }
    const kept = new Set<number>();
    keep = (card) => {
      const rank = cardRank(card);
      if (rank < bestLow || rank >= bestLow + 5 || kept.has(rank)) return false;
      kept.add(rank);
      return true;
    };
  } else {
    const counts = rankCounts(hand);
    keep = (card) => (counts.get(cardRank(card)) ?? 0) >= 2;
  }
  const thrown = hand.filter((card) => !keep(card));
  return lowestFirst(thrown).slice(0, MAX_PLAY);
}
