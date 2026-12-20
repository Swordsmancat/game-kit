import { available, groups, validPair, type Action, type Gates, type Pair, type Pond, type Water } from './gates';
import { forecast, type Rain } from './rain';

export const defaults = { pondCapacity: 3, startingWater: 3 } as const;
export type Settings = { readonly pondCapacity: number; readonly startingWater: number };

type Rise = {
  readonly members: readonly Pond[];
  readonly stored: number;
  readonly peak: number;
  readonly capacity: number;
  readonly outlets: number;
  readonly borrowed: number;
};
export type State = Settings & {
  readonly rain: readonly Rain[];
  readonly beat: number;
  readonly open: Gates;
  readonly water: Water;
  readonly status: 'playing' | 'flooded' | 'saved';
  readonly last: null | {
    readonly rises: readonly [Rise, Rise];
    readonly discharged: number;
  };
};
export type Event =
  | { readonly kind: 'gates'; readonly from: Gates; readonly to: Pair }
  | { readonly kind: 'rain'; readonly rain: Rain; readonly rises: readonly [Rise, Rise] }
  | { readonly kind: 'overflow'; readonly members: readonly Pond[]; readonly excess: number }
  | { readonly kind: 'borrow'; readonly members: readonly Pond[]; readonly amount: number }
  | { readonly kind: 'settle'; readonly discharged: number; readonly water: Water }
  | { readonly kind: 'saved' };

export function initial(seed: number, settings: Settings = defaults): State {
  return {
    ...settings, rain: forecast(seed), beat: 0, open: '左',
    water: [settings.startingWater, 0, 0, 0], status: 'playing', last: null,
  };
}

export function legal(state: State): readonly Action[] {
  return state.status === 'playing' ? available(state.open) : [];
}

export function invalidReason(state: State, action: Action): string | null {
  if (state.status !== 'playing') return '洪水已结算';
  if (action.kind !== 'gates' || !validPair(action.decision)) return '请选择两扇闸';
  if (legal(state).some(move => move.decision === action.decision)) return null;
  return state.beat === 0 ? '首拍保留左闸' : '每拍只能换一扇闸';
}

function rise(state: State, members: readonly Pond[], rain: Rain): Rise {
  let stored = 0, left = 0, right = 0, leftCount = 0, outlets = 0;
  for (const pond of members) {
    const amount = state.water[pond];
    stored += amount;
    if (pond < 2) {
      left += amount + (pond === 0 ? rain[0] : 0);
      leftCount++;
    } else {
      right += amount + (pond === 3 ? rain[1] : 0);
    }
    if (pond === 1 || pond === 2) outlets++;
  }
  const peak = left + right;
  const capacity = members.length * state.pondCapacity;
  // Remove the cross-channel connection conceptually. Only a deficit on one
  // bank met by spare capacity on the other counts as borrowed storage.
  const borrowed = peak > capacity ? 0 : Math.max(0,
    left - leftCount * state.pondCapacity, right - (members.length - leftCount) * state.pondCapacity);
  return { members, stored, peak, capacity, outlets, borrowed };
}

function settle(group: Rise, water: number[]): number {
  const discharged = Math.min(group.peak, group.outlets);
  const remainder = group.peak - discharged;
  const count = group.members.length;
  const level = Math.floor(remainder / count);
  for (let i = 0; i < count; i++) water[group.members[i]!] = level + (i < remainder % count ? 1 : 0);
  return discharged;
}

// Caller supplies a legal pair. The flood check is simultaneous, before either group drains.
export function route(state: State, open: Pair): State {
  const rain = state.rain[state.beat]!;
  const [a, b] = groups(open);
  const first = rise(state, a, rain), second = rise(state, b, rain);
  const rises = [first, second] as const;
  const beat = state.beat + 1;
  if (first.peak > first.capacity || second.peak > second.capacity) {
    return { ...state, beat, open, status: 'flooded', last: { rises, discharged: 0 } };
  }
  const water: [number, number, number, number] = [0, 0, 0, 0];
  const discharged = settle(first, water) + settle(second, water);
  return { ...state, beat, open, water, status: beat === state.rain.length ? 'saved' : 'playing', last: { rises, discharged } };
}

export function applyAction(state: State, action: Action): { state: State; events: Event[] } {
  const error = invalidReason(state, action);
  if (error) throw new Error(error);
  const next = route(state, action.decision);
  const { rises, discharged } = next.last!;
  const events: Event[] = [];
  if (state.open !== next.open) events.push({ kind: 'gates', from: state.open, to: action.decision });
  events.push({ kind: 'rain', rain: state.rain[state.beat]!, rises });
  for (const group of rises) {
    if (group.peak > group.capacity) {
      events.push({ kind: 'overflow', members: group.members, excess: group.peak - group.capacity });
    } else if (next.status !== 'flooded' && group.borrowed > 0) {
      events.push({ kind: 'borrow', members: group.members, amount: group.borrowed });
    }
  }
  if (next.status !== 'flooded') events.push({ kind: 'settle', discharged, water: next.water });
  if (next.status === 'saved') events.push({ kind: 'saved' });
  return { state: next, events };
}
