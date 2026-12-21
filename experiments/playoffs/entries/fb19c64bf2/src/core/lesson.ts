import type { Lesson } from '../../../../v32/contract';
import { cells, column, directions, lakes, moves, row, stop, total, type Direction, type State } from './game';

function gap(a: number, b: number) {
  return Math.abs(column(a) - column(b)) + Math.abs(row(a) - row(b));
}

// With no seating limit, only the sled and occupied footprints influence future stops.
// Every remaining passenger is home iff no footprints remain and the sled is at camp.
function route(s: State) {
  const board = lakes[s.lake]!;
  const root = s.waiting * cells + s.position;
  const queue = [root];
  const first = new Map<number, Direction | null>([[root, null]]);
  let cursor = 0;
  for (let cost = 1; cost <= s.left && cursor < queue.length; cost++) {
    const end = queue.length;
    while (cursor < end) {
      const key = queue[cursor++]!;
      const from = key % cells, waiting = Math.floor(key / cells);
      for (const d of directions) {
        const to = stop(board, from, waiting, d);
        if (to === from) continue;
        const next = (waiting & ~board.footprint[to]!) * cells + to;
        if (first.has(next)) continue;
        const move = first.get(key) ?? d;
        if (next === board.camp) return { cost, move };
        first.set(next, move);
        queue.push(next);
      }
    }
  }
  return null;
}

function choose(s: State, predict: boolean) {
  const board = lakes[s.lake]!;
  let target = board.camp;
  if (!s.aboard) {
    let distance = Infinity;
    for (const cell of board.flock) {
      if (!(board.footprint[cell]! & s.waiting)) continue;
      const value = gap(s.position, cell);
      if (value < distance) { distance = value; target = cell; }
    }
  }
  let pick: Direction | null = null, high = -Infinity;
  for (const d of moves(s)) {
    const to = predict ? stop(board, s.position, s.waiting, d) : board.paths[s.position]![d][0]!;
    const rescued = to === board.camp ? s.aboard : 0;
    const pickup = !!(board.footprint[to]! & s.waiting);
    const score = predict ? 40 * rescued + 15 * Number(pickup) - gap(to, target) : -gap(to, target);
    if (score > high) { high = score; pick = d; }
  }
  return pick;
}

export const lesson: Lesson<State> = {
  basic: { knowledge: '有乘客就朝灯划，空车朝最近的企鹅划，只看第一格是否靠近。', choose: s => choose(s, false) },
  local: { knowledge: '看一划双辙的刹停位置，优先送到家，其次接客，再看落点离目标多近。', choose: s => choose(s, true) },
  plan: {
    knowledge: '推演每次接客后消失的刹车点，找能把所有企鹅送回的最短路线。来不及时改为本划优先交付。',
    choose: s => s.home === total || !s.left ? null : route(s)?.move ?? choose(s, true),
  },
  metric: '接上车算半程，送回营地算全程，按六只总行程折算。',
  progress: s => (s.home + s.aboard / 2) / total,
  impossible(s) {
    if (s.home === total || route(s)) return null;
    return `按现有脚印穷尽余下 ${s.left} 划的停点，无法全员回营。`;
  },
};
