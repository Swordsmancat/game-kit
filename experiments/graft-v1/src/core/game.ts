import { byDecision, count, inspect, strokes, type Stroke, type Zone } from './crown';
import { layout } from './layout';

export const goal = 8;
export const frostDays = { default: 8, min: 8, max: 10 } as const;
export type Action = { readonly kind: 'graft'; readonly decision: string };
export interface State {
  readonly flowers: number;
  readonly branches: readonly boolean[];
  readonly nodes: number;
  readonly zones: readonly Zone[];
  readonly fruit: number;
  readonly buds: number;
  readonly enclosed: number;
  readonly day: number;
  readonly frostDays: number;
  readonly last: { readonly decision: string; readonly ripened: number } | null;
}
export type Event =
  | { readonly kind: 'grafted'; readonly decision: string; readonly day: number }
  | { readonly kind: 'ripened'; readonly cells: number }
  | { readonly kind: 'budsChanged'; readonly gained: number; readonly lost: number }
  | { readonly kind: 'harvest' | 'frost'; readonly fruit: number; readonly day: number };

export function initial(seed: number, days: number = frostDays.default): State {
  if (!Number.isInteger(days) || days < frostDays.min || days > frostDays.max) throw new RangeError('Invalid frostDays');
  const tree = layout(seed);
  return { ...tree, ...inspect(tree.branches, tree.flowers), day: 0, frostDays: days, last: null };
}

export const win = (s: State) => count(s.fruit) >= goal;
export const terminal = (s: State) => s.day >= s.frostDays || win(s);

export function fits(s: State, stroke: Stroke): boolean {
  if (s.branches[stroke.first]) return false;
  if (stroke.second === undefined) return (s.nodes & stroke.ends) !== 0;
  return !s.branches[stroke.second] && (s.buds & stroke.ends) !== 0;
}

export function legal(s: State): Action[] {
  if (terminal(s)) return [];
  const moves: Action[] = [];
  for (const stroke of strokes) {
    if (fits(s, stroke)) moves.push({ kind: 'graft', decision: stroke.decision });
  }
  return moves;
}

export function blocked(s: State, action: Action): string | null {
  if (terminal(s)) return '本局已结束';
  const stroke = byDecision.get(action.decision);
  if (action.kind !== 'graft' || !stroke) return '须选横向或纵向的一格或两格枝条';
  if (s.branches[stroke.first] || (stroke.second !== undefined && s.branches[stroke.second])) return '枝条重叠';
  if (fits(s, stroke)) return null;
  return stroke.second === undefined ? '须从树上已有枝节接出' : '长枝须从当前果圈的绿芽接出';
}

export function advance(s: State, stroke: Stroke): State {
  const branches = s.branches.slice();
  branches[stroke.first] = true;
  if (stroke.second !== undefined) branches[stroke.second] = true;
  const crown = inspect(branches, s.flowers);
  return {
    branches, nodes: s.nodes | stroke.points, flowers: s.flowers, ...crown,
    day: s.day + 1, frostDays: s.frostDays,
    last: { decision: stroke.decision, ripened: crown.fruit & ~s.fruit },
  };
}

export function applyAction(s: State, action: Action) {
  const reason = blocked(s, action);
  if (reason) throw new Error(reason);
  const state = advance(s, byDecision.get(action.decision)!);
  const events: Event[] = [{ kind: 'grafted', decision: action.decision, day: state.day }];
  if (state.last!.ripened) events.push({ kind: 'ripened', cells: state.last!.ripened });
  if (s.buds !== state.buds) events.push({ kind: 'budsChanged', gained: state.buds & ~s.buds, lost: s.buds & ~state.buds });
  if (terminal(state)) events.push({ kind: win(state) ? 'harvest' : 'frost', fruit: count(state.fruit), day: state.day });
  return { state, events };
}
