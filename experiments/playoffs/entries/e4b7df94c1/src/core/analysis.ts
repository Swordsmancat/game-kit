import type { Analysis } from '../../../../game';
import { action, directions, limit, neighbor, opened, ray, rules, spiral } from './game';
import type { State } from './game';

export function family(move: string): string {
  return move.slice(0, move.indexOf('-'));
}

// Each still useful curl can save at most one hit. A spent line of flowers
// beyond its tip rules out that saving, even if the curl itself is unopened.
function spare(state: State): number {
  let useful = 0;
  for (let cell = 0; cell < 25; cell++) {
    const tip = state.tips[cell];
    if (tip && !(state.open & (1 << cell)) && ray(state.open, cell, tip).bloom) useful++;
  }
  return limit - state.hits - Math.max(1, 25 - state.count - useful);
}

function progress(state: State): number {
  if (state.count === 25) return 1;
  const slack = spare(state);
  return Math.max(0, (state.count - 1 + (slack - 3) * 0.35) / 24);
}

const routes = directions.flatMap(first => [true, false].map(clockwise => {
  const path = spiral(first, clockwise);
  const cells = [12];
  const masks = [1 << 12];
  for (let i = 0; i < path.length; i++) {
    const to = neighbor(cells[i]!, path[i]!);
    cells.push(to);
    masks.push(masks[i]! | (1 << to));
  }
  return { path, cells, masks };
}));

function strategy(state: State): string | null {
  if (state.count === 25 || state.hits === limit) return null;
  const step = state.count - 1;
  // Follow a continuous sweep only if its entire suffix agrees with the
  // remaining visible arrows. Spent tips play no part in matching a route.
  route: for (const { path, cells, masks } of routes) {
    if (cells[step] !== state.at || masks[step] !== state.open) continue;
    if (step === 0 && path[0] !== state.guide) continue;
    for (let i = step + 1; i < cells.length; i++) {
      const tip = state.tips[cells[i]!];
      if (tip && tip !== path[i]) continue route;
    }
    return action(state, ray(state.open, state.at, path[step]!));
  }

  // Recover from free play by keeping reachable curls and multiple ways out.
  let choice: string | null = null;
  let highest = -Infinity;
  for (const move of rules.moves(state)) {
    const next = rules.apply(state, move);
    if (next.count === 25) return move;
    let exits = 0;
    for (const d of directions) if (ray(next.open, next.at, d).bloom) exits++;
    const value = 5 * spare(next) + 2 * opened(next.flight) + exits - (exits ? 0 : 6);
    if (value > highest) {
      highest = value;
      choice = move;
    }
  }
  return choice;
}

function anomaly(state: State): string | null {
  if (!Number.isInteger(state.at) || state.at < 0 || state.at >= 25 || !(state.open & (1 << state.at))) return '蜂群未停在花上';
  if (!(state.open & (1 << 12)) || state.open >>> 25) return '花园边界异常';
  if (!Number.isInteger(state.hits) || state.hits < 0 || state.hits > limit) return '击数异常';
  let count = 0;
  let curls = 0;
  let spent = 0;
  for (let cell = 0; cell < 25; cell++) {
    const open = !!(state.open & (1 << cell));
    if (open) count++;
    const d = state.tips[cell];
    if (!d) continue;
    if (!directions.includes(d) || neighbor(cell, d) < 0 || cell === 12) return '卷尖指向异常';
    curls++;
    if (open) spent++;
  }
  if (state.tips.length !== 25 || curls !== 7 || count !== state.count || count > 1 + state.hits + spent) return '花数异常';
  const flight = state.flight;
  if ((state.hits === 0) !== (flight.length === 0) || flight.length > 8) return '航程异常';
  if (state.best < opened(flight) || state.best > Math.min(count - 1, spent + 1)) return '连开纪录异常';
  let mask = state.open;
  let target = state.at;
  for (let i = flight.length - 1; i >= 0; i--) {
    const leg = flight[i]!;
    if (leg.to !== target || leg.distance < 1 || leg.distance > 4 || !(mask & (1 << target))) return '落点异常';
    if (leg.bloom) mask &= ~(1 << target);
    const check = ray(mask, leg.from, leg.direction);
    if (check.to !== target || check.bloom !== leg.bloom || check.distance !== leg.distance) return '滑行异常';
    const turn = leg.bloom ? state.tips[target] : null;
    if (turn !== (flight[i + 1]?.direction ?? null)) return '接力异常';
    target = leg.from;
  }
  return mask & (1 << target) ? null : '出发点未开花';
}

export const analysis: Analysis<State> = {
  progress, strategy, anomaly,
  redraw: state => state,
  pacing(state) {
    const output = opened(state.flight);
    const slack = spare(state);
    const pressure = state.count === 25 ? 0 : slack < 0 ? 1 :
      1 - (1 - state.hits / limit) * (1 + slack) / 4;
    return { pressure, output, synergyTriggered: output > 1 };
  },
};
