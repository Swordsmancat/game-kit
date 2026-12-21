import type { Lesson } from '../../../contract';
import { directions, ray } from '../../../../entries/e4b7df94c1/src/core/game';
import type { Direction } from '../../../../entries/e4b7df94c1/src/core/game';
import { launch, moves } from './game';
import type { State } from './game';

// Each remaining tip can add at most one flower. A line with no buds stays empty.
function opportunities(state: State) {
  let relays = 0;
  for (let cell = 0; cell < 25; cell++) {
    const tip = state.tips[cell];
    if (tip && !(state.open & (1 << cell)) && ray(state.open, cell, tip).bloom) relays++;
  }
  let exits = 0;
  for (const d of directions) if (ray(state.open, state.at, d).bloom) exits++;
  const buds = 25 - state.count;
  const required = Math.max(1, buds - relays) + (exits ? 0 : 1);
  return { relays, exits, required };
}

function choose(state: State, value: (state: State, d: Direction) => number): Direction | null {
  let best: Direction | null = null;
  let score = -Infinity;
  for (const d of moves(state)) {
    const candidate = value(state, d);
    if (candidate > score) {
      best = d;
      score = candidate;
    }
  }
  return best;
}

function nearest(state: State, d: Direction) {
  const leg = ray(state.open, state.at, d);
  return (leg.bloom ? 5 : 0) - leg.distance;
}

function outlook(state: State, depth: number): number {
  const left = state.limit - state.hits;
  if (state.count === 25) return 100 + left;
  if (depth && left) {
    let best = -Infinity;
    for (const d of moves(state)) best = Math.max(best, outlook(launch(state, d), depth - 1));
    return best;
  }
  const { exits, required } = opportunities(state);
  // Prefer keeping a feasible continuation, then favour slack, flowers and open exits.
  return (left < required ? -50 : 0) + 3 * (left - required) + state.count + exits / 5;
}

export const lesson: Lesson<State> = {
  basic: {
    knowledge: '直飞找最近的花苞，四周都没有花苞时滑到最近的园边。',
    choose: state => choose(state, nearest),
  },
  local: {
    knowledge: '顺着卷尖追完本击的接力，选一击开花最多的方向。',
    choose: state => choose(state, (s, d) => launch(s, d).count),
  },
  plan: {
    knowledge: '预看三击，检查余下的卷尖还能否接到花苞，兼顾下一处能起飞的停点与余击。',
    choose: state => choose(state, (s, d) => outlook(launch(s, d), 2)),
  },
  metric: '新开花数占开局花苞数的比例',
  progress: state => (state.count - state.initialCount) / (25 - state.initialCount),
  impossible(state) {
    if (state.count === 25) return null;
    const { relays, exits, required } = opportunities(state);
    const left = state.limit - state.hits;
    if (left >= required) return null;
    const coast = exits ? '' : '眼前四向都无花苞，须先空滑一击。';
    return `还剩 ${25 - state.count} 朵，每击最多直开一朵，卷瓣至多额外开 ${relays} 朵。${coast}至少需要 ${required} 击，只余 ${left} 击。`;
  },
};
