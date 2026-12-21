import type { Lesson } from '../../../../v32/contract';
import { landed, result, title, type State } from './game';
import { advance, available, channel, count, entering, farthest, gates, lanes, many, needed, options, stops, type Action } from './river';

// Prefer removing nearby overlaps first, especially at the bridge itself.
function localCost(water: number): number {
  const a = channel(water, 0);
  const b = channel(water, 1);
  const c = channel(water, 2);
  const overlap = (a & b) | (a & c) | (b & c);
  return ((water & gates) === gates ? 1000 : 0) + (overlap & 1) * 40
    + (overlap & 2) * 6 + count(overlap) * 3 + count(water) * 6 + farthest(water);
}

function choose(s: State, plan: boolean): Action | null {
  if (result(s)) return null;
  let best: Action | null = null;
  let cost = Number.POSITIVE_INFINITY;
  for (const move of options) {
    if (!available(s.water, move) || many(entering(s.water, move))) continue;
    const next = advance(s.water, move);
    if (next === s.water) continue;
    const value = plan ? needed(next) : localCost(next);
    if (value < cost) {
      cost = value;
      best = move;
    }
  }
  return best;
}

export const lesson: Lesson<State> = {
  basic: {
    knowledge: '只看洞口莲影。影子相叠时停住其中一巷，优先让灯多的巷过桥。',
    choose(s) {
      if (result(s)) return null;
      if (!many(s.water & gates)) return 'flow';
      let hold: Action = 'flow';
      let fewest = 3;
      for (const lane of lanes) {
        const lights = channel(s.water, lane);
        if ((lights & 1) && count(lights) < fewest) {
          hold = stops[lane];
          fewest = count(lights);
        }
      }
      return hold;
    },
  },
  local: {
    knowledge: '预看一拍，避开撞灯，优先拆开将到第一、二标的同排灯，再兼顾到岸数和最远水标。',
    choose: s => choose(s, false),
  },
  plan: {
    knowledge: '从三巷水标推演每种停排和齐流，排除撞灯和堵洞，选让余灯全部到岸所需拍数最少的一步。',
    choose: s => choose(s, true),
  },
  progress: s => landed(s) / 6,
  metric: '已到岸花灯占六盏的比例',
  impossible(s) {
    const reason = result(s);
    return reason && reason !== 'win' ? title(s) : null;
  },
};
