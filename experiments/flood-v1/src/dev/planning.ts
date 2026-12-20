import { ponds, type Action } from '../core/gates';
import { invalidReason, legal, route, type State } from '../core/rules';

export function pressure(state: State): number {
  if (!state.last) return 0;
  const [a, b] = state.last.rises;
  return Math.min(1, Math.max(a.peak / a.capacity, b.peak / b.capacity));
}

export function borrowed(state: State): boolean {
  return state.status !== 'flooded' && !!state.last?.rises.some(group => group.borrowed > 0);
}

// Prefer two safe beats, then more water discharged, then spare room at the tightest peak.
export function plan(state: State): Action | null {
  let best: Action | null = null;
  let bestValue = -Infinity;
  for (const move of legal(state)) {
    const next = route(state, move.decision);
    const risk = pressure(next);
    let value = next.status === 'flooded' ? -1 : next.last!.discharged - risk / 2;
    if (next.status === 'playing') {
      let future = 0;
      for (const follow of legal(next)) {
        const end = route(next, follow.decision);
        if (end.status === 'flooded') continue;
        future = Math.max(future, 3 + end.last!.discharged - pressure(end) / 2);
      }
      value += future;
    }
    if (value > bestValue || (value === bestValue && move.decision === state.open)) {
      best = move;
      bestValue = value;
    }
  }
  return best;
}

export function preview(state: State, action: Action) {
  const reason = invalidReason(state, action);
  if (reason) return { legal: false, reason, deltas: [] };
  const next = route(state, action.decision);
  const failed = next.status === 'flooded';
  const { rises, discharged } = next.last!;
  const warnings: string[] = [];
  const deltas = rises.map(group => {
    const targetId = group.members.map(i => ponds[i]).join('、');
    const lethal = group.peak > group.capacity;
    if (lethal) warnings.push(`${targetId}超容${group.peak - group.capacity}格，泄水前淹村`);
    return {
      targetId, field: `峰值（容量${group.capacity}）`, before: group.stored, after: group.peak, lethal,
      tag: lethal ? 'negative' as const : !failed && group.borrowed ? 'synergy' as const : 'risk' as const,
    };
  });
  if (failed) return { legal: true, deltas, warnings };
  return {
    legal: true, warnings,
    deltas: [
      ...deltas,
      { targetId: '下游', field: '本拍泄水', before: 0, after: discharged },
      ...ponds.map((targetId, i) => ({ targetId, field: '水位', before: state.water[i]!, after: next.water[i]! })),
    ],
  };
}
