import type { Rules } from '../../../../game';
import { directions, neighbor, opened, ray } from '../../../../entries/e4b7df94c1/src/core/game';
import type { Direction, Leg, State as Orchard } from '../../../../entries/e4b7df94c1/src/core/game';

export type State = Omit<Orchard, 'guide'> & {
  readonly limit: number;
  readonly initialOpen: number;
  readonly initialCount: number;
};

// S is the launch flower, . an open flower, o a bud, and each arrow a curling bud.
export type Layout = readonly [string, string, string, string, string];

function opening(rows: Layout, limit: number): State {
  const cells = rows.join('');
  const at = cells.indexOf('S');
  let open = 0;
  let count = 0;
  const tips = Array.from(cells, (cell, i) => {
    if (cell === '.' || cell === 'S') {
      open |= 1 << i;
      count++;
    }
    return directions['^>v<'.indexOf(cell)] ?? null;
  });
  return { tips, open, at, count, limit, initialOpen: open, initialCount: count, hits: 0, best: 0, flight: [] };
}

export function moves(state: State): readonly Direction[] {
  if (state.hits === state.limit || state.count === 25) return [];
  return directions.filter(d => neighbor(state.at, d) >= 0);
}

// A recorded direction remains the same gesture when its destination changes between gardens.
export function launch(state: State, first: Direction): State {
  const flight: Leg[] = [];
  let { at, open } = state;
  let direction: Direction | null = first;
  while (direction) {
    const leg = ray(open, at, direction);
    flight.push(leg);
    at = leg.to;
    if (!leg.bloom) break;
    open |= 1 << at;
    direction = state.tips[at] ?? null;
  }
  const gain = opened(flight);
  return { ...state, open, at, flight, count: state.count + gain, hits: state.hits + 1, best: Math.max(state.best, gain) };
}

export function garden(rows: Layout, limit: number): Rules<State> {
  const initial = opening(rows, limit);
  return {
    start: () => initial,
    moves,
    apply: (state, move) => launch(state, move as Direction),
    end(state) {
      const won = state.count === 25;
      if (!won && state.hits < limit) return null;
      const gained = state.count - state.initialCount;
      const result = won ? '全园盛开' : '击数用尽';
      return {
        won,
        title: won ? '花海盛开' : `还差 ${25 - state.count} 朵`,
        detail: `${result}，${state.hits} 击新开 ${gained} 朵，单击最多开 ${state.best} 朵。`,
        score: gained * 100 + (limit - state.hits) * 10 + state.best,
        chain: { label: '单击最多开花', value: state.best, unit: '朵' },
      };
    },
  };
}
