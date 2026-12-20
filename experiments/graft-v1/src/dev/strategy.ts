import { byDecision, count, inspect, strokes } from '../core/crown';
import { advance, fits, frostDays, goal, terminal, win, type Action, type State } from '../core/game';

export function heuristic(s: State): Action | null {
  if (terminal(s)) return null;
  let best: string | null = null;
  let bestValue = -Infinity;
  for (const stroke of strokes) {
    if (!fits(s, stroke)) continue;
    const next = advance(s, stroke);
    if (win(next)) return { kind: 'graft', decision: stroke.decision };
    const length = stroke.second === undefined ? 1 : 2;
    // On a connected tree each edge that doesn't add a vertex closes one loop.
    const loops = length - count(next.nodes & ~s.nodes);
    const useful = next.enclosed - s.enclosed;
    let exposed = 0;
    let separated = 0;
    for (const zone of next.zones) {
      if (!zone.flowers) continue;
      exposed += zone.leaks.length;
      separated++;
    }
    // Prefer harvesting, then isolating flowers. Avoid spending a day on an empty loop.
    const value = 8 * count(next.last!.ripened) + 4 * useful - 4 * (loops - useful)
      + 2 * separated - exposed + length;
    if (value > bestValue) {
      bestValue = value;
      best = stroke.decision;
    }
  }
  return best === null ? null : { kind: 'graft', decision: best };
}

function long(s: State) {
  return s.last !== null && byDecision.get(s.last.decision)!.second !== undefined;
}

export function pacing(s: State) {
  const output = count(s.last?.ripened ?? 0);
  // Each missing sealed region needs at least one additional cycle before frost.
  // When every flower is trapped, leaving one behind still requires separating it.
  const canLeaveOutside = s.zones.some(zone => zone.flowers && zone.leaks.length);
  const missing = (canLeaveOutside ? goal : count(s.flowers)) - s.enclosed;
  const pressure = win(s) ? 0 : missing / (missing + s.frostDays - s.day);
  return { pressure, output, burstValue: output, synergyTriggered: output >= 2 || (long(s) && output > 0) };
}

export function buildTags(_s: State, history: readonly State[]) {
  const tags: string[] = [];
  if (history.some(long)) tags.push('long-graft');
  if (history.some(s => count(s.last?.ripened ?? 0) >= 2)) tags.push('shared-divider');
  return tags;
}

export function anomaly(s: State): string | null {
  if (!Number.isInteger(s.day) || s.day < 0 || s.day > s.frostDays || !Number.isInteger(s.frostDays)
    || s.frostDays < frostDays.min || s.frostDays > frostDays.max) return 'Invalid season';
  if (s.branches.length !== 40 || count(s.flowers & 0xffff) !== 9 || (s.flowers >>> 16)) return 'Invalid canopy';
  let occupied = 0;
  for (let i = 0; i < s.branches.length; i++) if (s.branches[i]) occupied |= strokes[i]!.points;
  if (occupied !== s.nodes) return 'Invalid junctions';
  let connected = occupied & -occupied;
  let before: number;
  do {
    before = connected;
    for (let i = 0; i < s.branches.length; i++) {
      if (s.branches[i] && (connected & strokes[i]!.points)) connected |= strokes[i]!.points;
    }
  } while (before !== connected);
  if (connected !== s.nodes || !connected) return 'Disconnected branches';
  const crown = inspect(s.branches, s.flowers);
  if (s.fruit !== crown.fruit || s.buds !== crown.buds || s.enclosed !== crown.enclosed) return 'Stale harvest';
  if (s.zones.length !== crown.zones.length || crown.zones.some((zone, i) => {
    const other = s.zones[i]!;
    return zone.cells !== other.cells || zone.flowers !== other.flowers || zone.leaks.length !== other.leaks.length
      || zone.leaks.some((edge, j) => edge !== other.leaks[j]);
  })) return 'Invalid flower regions';
  if ((s.day === 0) !== (s.last === null)) return 'Invalid graft history';
  if (s.last) {
    const stroke = byDecision.get(s.last.decision);
    if (!stroke || !s.branches[stroke.first] || (stroke.second !== undefined && !s.branches[stroke.second])
      || (s.last.ripened & ~s.fruit)) return 'Invalid last graft';
  }
  return null;
}
