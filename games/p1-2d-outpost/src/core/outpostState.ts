import { mixSeed, Rng } from '@game-kit/core';

export type OutpostPhase = 'opening' | 'playing' | 'settled';
export type OpeningDoctrine = 'merchant' | 'engineer' | 'alchemist';
export type TurnDecision = 'harvest' | 'scout' | 'fortify';

export interface ShopOffer {
  readonly id: string;
  readonly nameKey: string;
  readonly cost: number;
  readonly scoreBonus: number;
  readonly sold: boolean;
}

export interface OutpostEventCard {
  readonly id: string;
  readonly titleKey: string;
  readonly rewardGold: number;
  readonly hullDelta: number;
}

export interface OutpostState {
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
}

export type OutpostAction =
  | { readonly kind: 'choose_opening'; readonly doctrine: OpeningDoctrine }
  | { readonly kind: 'decide'; readonly decision: TurnDecision }
  | { readonly kind: 'buy_item'; readonly itemId: string }
  | { readonly kind: 'resolve_event'; readonly accept: boolean }
  | { readonly kind: 'settle' }
  | { readonly kind: 'restart'; readonly seed?: number };

export type OutpostDomainEvent =
  | { readonly kind: 'opening_selected'; readonly doctrine: OpeningDoctrine }
  | { readonly kind: 'turn_resolved'; readonly turn: number; readonly decision: TurnDecision; readonly goldDelta: number }
  | { readonly kind: 'item_bagged'; readonly itemId: string; readonly cost: number; readonly bagCount: number }
  | { readonly kind: 'event_triggered'; readonly eventId: string }
  | { readonly kind: 'event_resolved'; readonly eventId: string; readonly accepted: boolean }
  | { readonly kind: 'run_settled'; readonly finalScore: number; readonly metaTokens: number }
  | { readonly kind: 'run_restarted'; readonly seed: number };

export interface OutpostOutcome {
  readonly state: OutpostState;
  readonly events: readonly OutpostDomainEvent[];
}

const BASE_SHOP: readonly ShopOffer[] = [
  { id: 'relic-compass', nameKey: 'item.compass', cost: 15, scoreBonus: 40, sold: false },
  { id: 'ember-flask', nameKey: 'item.flask', cost: 20, scoreBonus: 55, sold: false },
  { id: 'aegis-plate', nameKey: 'item.plate', cost: 25, scoreBonus: 70, sold: false },
];

export function createInitialOutpostState(seed = 101): OutpostState {
  return {
    seed: seed >>> 0,
    phase: 'opening',
    doctrine: null,
    turn: 1,
    maxTurns: 4,
    gold: 20,
    hull: 10,
    score: 0,
    bag: [],
    shop: BASE_SHOP.map((offer) => ({ ...offer })),
    activeEvent: null,
    settledRewardGranted: false,
  };
}

export function applyOutpostAction(state: OutpostState, action: OutpostAction): OutpostOutcome {
  switch (action.kind) {
    case 'choose_opening': {
      if (state.phase !== 'opening') return { state, events: [] };
      const bonusGold = action.doctrine === 'merchant' ? 20 : 0;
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
      if (!offer || offer.sold || state.gold < offer.cost) return { state, events: [] };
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
        hull: action.accept ? Math.max(1, state.hull + ev.hullDelta) : state.hull,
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
      if (action.decision === 'harvest') {
        goldDelta = rng.range(10, 18);
        scoreDelta = 20;
      } else if (action.decision === 'scout') {
        goldDelta = rng.range(6, 14);
        scoreDelta = 35;
      } else {
        goldDelta = 4;
        hullDelta = 2;
        scoreDelta = 15;
      }

      const events: OutpostDomainEvent[] = [
        { kind: 'turn_resolved', turn: state.turn, decision: action.decision, goldDelta },
      ];
      const nextTurn = state.turn + 1;
      const finished = nextTurn > state.maxTurns;
      let activeEvent: OutpostEventCard | null = null;
      if (!finished && state.turn === 2) {
        activeEvent = {
          id: `convoy-t${state.turn}`,
          titleKey: 'event.convoy',
          rewardGold: 18,
          hullDelta: -1,
        };
        events.push({ kind: 'event_triggered', eventId: activeEvent.id });
      }

      const next: OutpostState = {
        ...state,
        turn: finished ? state.maxTurns : nextTurn,
        phase: finished ? 'settled' : 'playing',
        gold: state.gold + goldDelta,
        hull: state.hull + hullDelta,
        score: state.score + scoreDelta,
        activeEvent,
        settledRewardGranted: finished ? true : state.settledRewardGranted,
      };
      if (finished) {
        events.push({
          kind: 'run_settled',
          finalScore: next.score,
          metaTokens: Math.max(1, Math.floor(next.score / 25)),
        });
      }
      return { state: next, events };
    }

    case 'settle': {
      if (state.phase === 'opening' || state.settledRewardGranted) return { state, events: [] };
      const metaTokens = Math.max(1, Math.floor(state.score / 25));
      const next: OutpostState = {
        ...state,
        phase: 'settled',
        activeEvent: null,
        settledRewardGranted: true,
      };
      return { state: next, events: [{ kind: 'run_settled', finalScore: next.score, metaTokens }] };
    }

    case 'restart': {
      const seed = action.seed ?? state.seed;
      return {
        state: createInitialOutpostState(seed),
        events: [{ kind: 'run_restarted', seed }],
      };
    }
  }
}

export function validateOutpostState(candidate: unknown): OutpostState | null {
  if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) return null;
  const r = candidate as Record<string, unknown>;
  if (
    typeof r.seed !== 'number' ||
    (r.phase !== 'opening' && r.phase !== 'playing' && r.phase !== 'settled') ||
    typeof r.turn !== 'number' ||
    typeof r.maxTurns !== 'number' ||
    typeof r.gold !== 'number' ||
    typeof r.hull !== 'number' ||
    typeof r.score !== 'number' ||
    !Array.isArray(r.bag) ||
    !Array.isArray(r.shop) ||
    typeof r.settledRewardGranted !== 'boolean'
  ) {
    return null;
  }
  return candidate as OutpostState;
}
