import type { Rules } from '../../../../game';

const orders = [
  [5, 3, 3, 4, 4, 5, 2, 2],
  [3, 4, 5, 3, 4, 5, 2, 2],
  [4, 3, 2, 2, 5, 3, 4, 5],
  [4, 5, 2, 2, 5, 3, 3, 4],
] as const;
export const closing = 12;
export const sides = [0, 1] as const;
export type Side = typeof sides[number];
export type Loaf = { id: number; heat: number };
export type Oven = [Loaf | null, Loaf | null];
export type Bakery = {
  goals: readonly number[];
  queue: number[];
  oven: Oven;
  char: number[];
  beat: number;
  // Positions after the gesture, just before this beat's two fires.
  last: Oven;
};

export function count(s: Bakery) {
  return 8 - s.queue.length - Number(!!s.oven[0]) - Number(!!s.oven[1]);
}

export function closed(s: Bakery) {
  return s.beat === closing || count(s) === 8;
}

const loads = [['load-0-L', 'load-0-R'], ['load-1-L', 'load-1-R']] as const;
export function moves(s: Bakery): string[] {
  if (closed(s)) return [];
  const [left, right] = s.oven;
  const actions: string[] = [];
  for (const i of sides) {
    if (i >= s.queue.length) break;
    if (!left) actions.push(loads[i][0]);
    if (!right) actions.push(loads[i][1]);
  }
  if (left || right) actions.push(left && right ? 'swap' : 'shift', 'stoke');
  return actions;
}

export function position(s: Bakery, action: string): Oven {
  const [left, right] = s.oven;
  if (action === 'stoke') return s.oven;
  if (action === 'shift' || action === 'swap') return [right, left];
  const loaf = { id: s.queue[Number(action[5])]!, heat: 0 };
  return action[7] === 'L' ? [loaf, right] : [left, loaf];
}

export function bake(s: Bakery, action: string): Bakery {
  const last = position(s, action);
  const oven: Oven = [null, null];
  let queue = s.queue, char = s.char;
  for (const side of sides) {
    const loaf = last[side];
    if (!loaf) continue;
    const { id } = loaf;
    const heat = loaf.heat + side + 1;
    const goal = s.goals[id]!;
    if (!loaf.heat) {
      queue = queue.filter(item => item !== id);
      if (char[id]) {
        char = char.slice();
        char[id] = 0;
      }
    }
    if (heat < goal) oven[side] = { id, heat };
    if (heat > goal) {
      // Only the two-fire side can overshoot. A new loaf never can.
      queue = [id, ...queue];
      if (char === s.char) char = char.slice();
      char[id] = heat;
    }
  }
  return { goals: s.goals, queue, oven, char, last, beat: s.beat + 1 };
}

export const rules: Rules<Bakery> = {
  openingPeriod: orders.length,
  start(seed) {
    const goals = orders[((seed % orders.length) + orders.length) % orders.length]!;
    return { goals, queue: goals.map((_, i) => i), oven: [null, null], last: [null, null], char: goals.map(() => 0), beat: 0 };
  },
  moves,
  apply(s, action) {
    return moves(s).includes(action) ? bake(s, action) : s;
  },
  end(s) {
    if (!closed(s)) return null;
    const score = count(s);
    const won = score === 8;
    const reasons: string[] = [];
    if (!won) s.goals.forEach((goal, id) => {
      const loaf = s.oven.find(piece => piece?.id === id);
      if (loaf) reasons.push(`${id + 1}号欠${goal - loaf.heat}火`);
      else if (s.char[id]) reasons.push(`${id + 1}号烤焦退回（${s.char[id]}/${goal}）`);
      else if (s.queue.includes(id)) reasons.push(`${id + 1}号未入炉`);
    });
    return {
      won, score,
      title: won ? '八份都出炉了' : `满月到了，还差${8 - score}份`,
      detail: won ? `用时${s.beat}拍，八只月兔都拿到了合口的面包。` : reasons.join('，'),
    };
  },
};
