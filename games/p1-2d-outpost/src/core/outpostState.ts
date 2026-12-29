import { mixSeed, Rng } from '@game-kit/core';
import type { RandomOpportunity } from '@game-kit/sim-tools/pure';
import {
  ASTROLABE, CORE_SHOP_ITEMS, EXTRA_SHOP_ITEMS, OUTPOST_EVENTS, OUTPOST_QUESTS, ROTATING_ITEMS, type OutpostItemDef,
} from './contentCatalog';

const MAX_TURNS = 4;
const MAX_HARVEST = 18;
export const BASE_GOLD = 20;
export const MERCHANT_BONUS = 20;
export const MERCHANT_OPENING_GOLD = BASE_GOLD + MERCHANT_BONUS;
export const MAX_SHOP_GOLD = MERCHANT_OPENING_GOLD + MAX_HARVEST * (MAX_TURNS - 1) + OUTPOST_EVENTS[0]!.rewardGold;

export type OutpostPhase = 'opening' | 'playing' | 'settled';
export type OpeningDoctrine = 'merchant' | 'engineer' | 'alchemist';
export type TurnDecision = 'harvest' | 'scout' | 'fortify';

export interface ShopOffer {
  readonly id: string;
  readonly nameKey: string;
  readonly cost: number;
  readonly scoreBonus: number;
  readonly requires: readonly string[];
  readonly sold: boolean;
}

export interface OutpostEventCard {
  readonly id: string;
  readonly titleKey: string;
  readonly rewardGold: number;
  readonly hullDelta: number;
  readonly rewardItemId?: string;
}

export interface PendingSettlement {
  readonly settlementId: string;
  readonly finalScore: number;
  readonly metaTokens: number;
}

export interface OutpostState {
  readonly runId: string;
  readonly seed: number;
  readonly phase: OutpostPhase;
  readonly doctrine: OpeningDoctrine | null;
  readonly turn: number;
  readonly maxTurns: number;
  readonly gold: number;
  readonly hull: number;
  readonly score: number;
  readonly bag: readonly string[];
  readonly shop: readonly ShopOffer[];
  readonly activeEvent: OutpostEventCard | null;
  readonly settledRewardGranted: boolean;
  readonly pendingSettlement: PendingSettlement | null;
  readonly sectorId: string;
  readonly activeQuestId: string | null;
  readonly migrationLog: readonly string[];
}

export type OutpostAction =
  | { readonly kind: 'choose_opening'; readonly doctrine: OpeningDoctrine }
  | { readonly kind: 'decide'; readonly decision: TurnDecision }
  | { readonly kind: 'buy_item'; readonly itemId: string }
  | { readonly kind: 'resolve_event'; readonly accept: boolean }
  | { readonly kind: 'settle' }
  | { readonly kind: 'confirm_settlement'; readonly settlementId: string }
  | { readonly kind: 'restart'; readonly seed?: number; readonly metaCompletedRuns?: number };

export type OutpostDomainEvent =
  | { readonly kind: 'opening_selected'; readonly doctrine: OpeningDoctrine }
  | { readonly kind: 'turn_resolved'; readonly turn: number; readonly decision: TurnDecision; readonly goldDelta: number }
  | { readonly kind: 'item_bagged'; readonly itemId: string; readonly cost: number; readonly bagCount: number }
  | { readonly kind: 'event_triggered'; readonly eventId: string }
  | { readonly kind: 'event_resolved'; readonly eventId: string; readonly accepted: boolean }
  | { readonly kind: 'run_settled'; readonly settlementId: string; readonly finalScore: number; readonly metaTokens: number }
  | { readonly kind: 'run_restarted'; readonly seed: number };

export interface OutpostOutcome {
  readonly state: OutpostState;
  readonly events: readonly OutpostDomainEvent[];
}

export interface OutpostRuleOverrides {
  readonly shopCostOverrides?: Readonly<Record<string, number>>;
  readonly baseGold?: number;
  readonly merchantBonusGold?: number;
  readonly scoutHullCost?: number;
  readonly convoyHullDamage?: number;
}

export interface CreateOutpostOptions {
  readonly metaCompletedRuns?: number;
  readonly runIndex?: number;
  readonly overrides?: OutpostRuleOverrides;
}

export function buildShopFromCatalog(
  seed: number,
  metaCompletedRuns = 0,
  shopCostOverrides?: Readonly<Record<string, number>>,
  observe?: (draw: RandomOpportunity) => void,
): readonly ShopOffer[] {
  const offers: ShopOffer[] = [];
  function offer(item: OutpostItemDef): void {
    if (item.unlockMetaRuns > metaCompletedRuns) return;
    const override = shopCostOverrides?.[item.id];
    offers.push({
      id: item.id,
      nameKey: item.nameKey,
      cost: typeof override === 'number' && Number.isFinite(override) && override >= 0 ? override : item.cost,
      scoreBonus: item.scoreBonus,
      requires: item.requires,
      sold: false,
    });
  }

  for (const item of CORE_SHOP_ITEMS) offer(item);
  // Keep the two original draws with replacement, including the astrolabe once unlocked.
  const pool = ROTATING_ITEMS.filter(item => item.unlockMetaRuns <= metaCompletedRuns);
  const shopSeed = mixSeed(seed, metaCompletedRuns + 1, 0x51a7);
  const rng = new Rng(shopSeed);
  const poolKey = observe && JSON.stringify(pool.map(item => item.id));
  for (let i = 0; i < Math.min(2, pool.length); i++) {
    const pick = pool[rng.range(0, pool.length - 1)]!;
    observe?.({ stream: 'shop', seed: shopSeed, ordinal: i, purpose: 'rotating-offer', opportunity: `slot-${i}`,
      pool: poolKey!, result: pick.id });
    if (!offers.some(existing => existing.id === pick.id)) offer(pick);
  }
  if (!offers.some(existing => existing.id === ASTROLABE.id)) offer(ASTROLABE);
  for (const item of EXTRA_SHOP_ITEMS) offer(item);
  return offers;
}

export function canPurchaseOffer(state: OutpostState, offer: ShopOffer): boolean {
  if (offer.sold || state.gold < offer.cost) return false;
  return offer.requires.every((reqId) => state.bag.includes(reqId));
}

export function createInitialOutpostState(seed = 101, options: CreateOutpostOptions = {}): OutpostState {
  const normalizedSeed = seed >>> 0;
  const metaRuns = options.metaCompletedRuns ?? 0;
  const runIndex = options.runIndex ?? 1;
  const quest = OUTPOST_QUESTS[normalizedSeed % OUTPOST_QUESTS.length] ?? null;
  return {
    runId: `run-${normalizedSeed}-${runIndex}`,
    seed: normalizedSeed,
    phase: 'opening',
    doctrine: null,
    turn: 1,
    maxTurns: MAX_TURNS,
    gold: options.overrides?.baseGold ?? BASE_GOLD,
    hull: 10,
    score: 0,
    bag: [],
    shop: buildShopFromCatalog(normalizedSeed, metaRuns, options.overrides?.shopCostOverrides),
    activeEvent: null,
    settledRewardGranted: false,
    pendingSettlement: null,
    sectorId: 'frontier-alpha',
    activeQuestId: quest?.id ?? null,
    migrationLog: [],
  };
}

export function acceptedEventHull(hull: number, card: OutpostEventCard): number {
  return Math.max(1, hull + card.hullDelta);
}

export function applyOutpostAction(
  state: OutpostState,
  action: OutpostAction,
  overrides?: OutpostRuleOverrides,
): OutpostOutcome {
  switch (action.kind) {
    case 'choose_opening': {
      if (state.phase !== 'opening') return { state, events: [] };
      const bonusGold = action.doctrine === 'merchant' ? (overrides?.merchantBonusGold ?? MERCHANT_BONUS) : 0;
      const bonusHull = action.doctrine === 'engineer' ? 4 : 0;
      const starterBag = action.doctrine === 'alchemist' ? ['starter-vial'] : [];
      const next: OutpostState = {
        ...state,
        phase: 'playing',
        doctrine: action.doctrine,
        gold: state.gold + bonusGold,
        hull: state.hull + bonusHull,
        bag: starterBag,
        score: state.score + (starterBag.length > 0 ? 15 : 0),
      };
      return { state: next, events: [{ kind: 'opening_selected', doctrine: action.doctrine }] };
    }

    case 'buy_item': {
      if (state.phase !== 'playing') return { state, events: [] };
      const offer = state.shop.find((o) => o.id === action.itemId);
      if (!offer || !canPurchaseOffer(state, offer)) return { state, events: [] };
      const nextBag = [...state.bag, offer.id];
      const nextShop = state.shop.map((o) => (o.id === offer.id ? { ...o, sold: true } : o));
      const next: OutpostState = {
        ...state,
        gold: state.gold - offer.cost,
        score: state.score + offer.scoreBonus,
        bag: nextBag,
        shop: nextShop,
      };
      return {
        state: next,
        events: [{ kind: 'item_bagged', itemId: offer.id, cost: offer.cost, bagCount: nextBag.length }],
      };
    }

    case 'resolve_event': {
      if (state.phase !== 'playing' || !state.activeEvent) return { state, events: [] };
      const ev = state.activeEvent;
      const next: OutpostState = {
        ...state,
        gold: action.accept ? state.gold + ev.rewardGold : state.gold,
        hull: action.accept ? acceptedEventHull(state.hull, ev) : state.hull,
        score: action.accept ? state.score + 30 : state.score + 10,
        activeEvent: null,
      };
      return { state: next, events: [{ kind: 'event_resolved', eventId: ev.id, accepted: action.accept }] };
    }

    case 'decide': {
      if (state.phase !== 'playing' || state.activeEvent) return { state, events: [] };
      const rng = new Rng(mixSeed(state.seed, state.turn, action.decision.length * 97));
      let goldDelta = 0;
      let hullDelta = 0;
      let scoreDelta = 0;
      const scoutHullCost = overrides?.scoutHullCost ?? 2;
      if (action.decision === 'harvest') {
        goldDelta = rng.range(10, MAX_HARVEST);
        hullDelta = -1;
        scoreDelta = 20;
      } else if (action.decision === 'scout') {
        goldDelta = rng.range(6, 14);
        hullDelta = -scoutHullCost;
        scoreDelta = 35;
      } else {
        goldDelta = 4;
        hullDelta = 3;
        scoreDelta = 15;
      }

      const events: OutpostDomainEvent[] = [
        { kind: 'turn_resolved', turn: state.turn, decision: action.decision, goldDelta },
      ];
      const nextTurn = state.turn + 1;
      const finished = nextTurn > state.maxTurns;
      let activeEvent: OutpostEventCard | null = null;
      if (!finished && state.turn === 2) {
        const catalogEvent = OUTPOST_EVENTS[0]!;
        const convoyHullDelta =
          overrides?.convoyHullDamage !== undefined ? -Math.abs(overrides.convoyHullDamage) : catalogEvent.hullDelta;
        activeEvent = {
          id: catalogEvent.id,
          titleKey: catalogEvent.titleKey,
          rewardGold: catalogEvent.rewardGold,
          hullDelta: convoyHullDelta,
          rewardItemId: catalogEvent.rewardItemId,
        };
        events.push({ kind: 'event_triggered', eventId: activeEvent.id });
      }

      const nextScore = state.score + scoreDelta;
      const settlement: PendingSettlement | null = finished
        ? {
            settlementId: `settle-${state.runId}`,
            finalScore: nextScore,
            metaTokens: Math.max(1, Math.floor(nextScore / 25)),
          }
        : state.pendingSettlement;

      const maxHull = state.doctrine === 'engineer' ? 14 : 10;
      const next: OutpostState = {
        ...state,
        turn: finished ? state.maxTurns : nextTurn,
        phase: finished ? 'settled' : 'playing',
        gold: state.gold + goldDelta,
        hull: Math.min(maxHull, Math.max(1, state.hull + hullDelta)),
        score: nextScore,
        activeEvent,
        settledRewardGranted: finished ? true : state.settledRewardGranted,
        pendingSettlement: settlement,
      };
      if (finished && settlement) {
        events.push({
          kind: 'run_settled',
          settlementId: settlement.settlementId,
          finalScore: settlement.finalScore,
          metaTokens: settlement.metaTokens,
        });
      }
      return { state: next, events };
    }

    case 'settle': {
      if (state.phase === 'opening' || state.settledRewardGranted) return { state, events: [] };
      const settlement: PendingSettlement = {
        settlementId: `settle-${state.runId}`,
        finalScore: state.score,
        metaTokens: Math.max(1, Math.floor(state.score / 25)),
      };
      const next: OutpostState = {
        ...state,
        phase: 'settled',
        activeEvent: null,
        settledRewardGranted: true,
        pendingSettlement: settlement,
      };
      return {
        state: next,
        events: [
          {
            kind: 'run_settled',
            settlementId: settlement.settlementId,
            finalScore: settlement.finalScore,
            metaTokens: settlement.metaTokens,
          },
        ],
      };
    }

    case 'confirm_settlement': {
      if (!state.pendingSettlement || state.pendingSettlement.settlementId !== action.settlementId) {
        return { state, events: [] };
      }
      return {
        state: { ...state, pendingSettlement: null },
        events: [],
      };
    }

    case 'restart': {
      const seed = action.seed ?? state.seed;
      const prevIndex = Number(state.runId.split('-').pop() ?? '1');
      const nextRunIndex = Number.isInteger(prevIndex) && prevIndex >= 1 ? prevIndex + 1 : 2;
      return {
        state: createInitialOutpostState(seed, {
          metaCompletedRuns: action.metaCompletedRuns ?? 0,
          runIndex: nextRunIndex,
          overrides,
        }),
        events: [{ kind: 'run_restarted', seed }],
      };
    }
  }
}

export function validateOutpostState(candidate: unknown): OutpostState | null {
  if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) return null;
  const r = candidate as Record<string, unknown>;
  if (
    typeof r.runId !== 'string' ||
    typeof r.seed !== 'number' ||
    (r.phase !== 'opening' && r.phase !== 'playing' && r.phase !== 'settled') ||
    typeof r.turn !== 'number' ||
    typeof r.maxTurns !== 'number' ||
    typeof r.gold !== 'number' ||
    typeof r.hull !== 'number' ||
    typeof r.score !== 'number' ||
    !Array.isArray(r.bag) ||
    !Array.isArray(r.shop) ||
    typeof r.settledRewardGranted !== 'boolean' ||
    typeof r.sectorId !== 'string' ||
    !Array.isArray(r.migrationLog)
  ) {
    return null;
  }
  return candidate as OutpostState;
}

/**
 * Audit hook: redraws what the player cannot see. The only hidden information is `seed`, which drives
 * the gold rolls of future `decide` turns (the shop and quest were already derived from it and stay as
 * shown). Bag, shop, event, score and settlement are all on screen. A settled run is left untouched:
 * its seed is surfaced in the legal `restart` action and no further randomness remains in the run.
 */
export function resampleOutpostHidden(state: OutpostState, seed: number): OutpostState {
  if (state.phase === 'settled') return state;
  return { ...state, seed: mixSeed(seed, 0x0b5e) };
}
