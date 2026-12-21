import type { Lesson } from '../../../../v32/contract';
import { bake, closed, closing, count, moves, sides, type Bakery, type Loaf } from './game';

export function workload(s: Bakery) {
  let sum = 0;
  for (const id of s.queue) sum += s.goals[id]!;
  for (const piece of s.oven) if (piece) sum += s.goals[piece.id]! - piece.heat;
  return sum;
}

export function progress(s: Bakery) {
  let value = count(s);
  for (const piece of s.oven) if (piece) value += .5 * piece.heat / s.goals[piece.id]!;
  return value / 8;
}

function impossible(s: Bakery) {
  const beats = closing - s.beat;
  if (count(s) === 8) return null;
  if (!beats) return '已到满月，仍有客人没拿到面包。';
  if (s.queue.length > beats) return `还有${s.queue.length}份待入炉，每拍只能放入一份。`;
  // An empty oven loses at least the weak fire on the next beat.
  const capacity = beats * 3 - Number(!s.oven[0] && !s.oven[1]);
  const need = workload(s);
  if (need > capacity) return `还要${need}火，剩下${beats}拍最多只能加${capacity}火。`;
  for (let i = 0; i < s.queue.length; i++) {
    const id = s.queue[i]!;
    const available = beats - Math.max(0, i - 1);
    if (s.goals[id]! > available * 2) return `${id + 1}号最早入炉也只能烤${available}拍，旺火也来不及。`;
  }
  return null;
}

function basic(s: Bakery) {
  if (closed(s)) return null;
  const [left, right] = s.oven;
  if (right && right.heat + 1 === s.goals[right.id]) return left ? 'swap' : 'shift';
  if (s.queue.length) {
    if (!right) return 'load-0-R';
    if (!left) return 'load-0-L';
  }
  return 'stoke';
}

function local(s: Bakery) {
  let best = -Infinity, choice: string | null = null;
  for (const action of moves(s)) {
    const next = bake(s, action);
    const delivered = count(next) - count(s);
    let utility = delivered * 6 - workload(next);
    const [left, right] = next.oven;
    if (right && right.heat + 1 === next.goals[right.id]) {
      // Two loaves needing one fire force one of them to burn on the next beat.
      utility -= left && left.heat + 1 === next.goals[left.id] ? 8 : 1.5;
    }
    if (utility > best) {
      best = utility;
      choice = action;
    }
  }
  return choice;
}

// Equal orders are interchangeable for planning. Encode the queue in base five
// and retain each oven loaf's original target as well as its accumulated heat.
function key(s: Bakery) {
  let code = 0;
  for (const id of s.queue) code = code * 5 + s.goals[id]! - 1;
  for (const side of sides) {
    const piece: Loaf | null = s.oven[side];
    code = code * 32 + (piece ? s.goals[piece.id]! * 5 + piece.heat : 0);
  }
  return code * (closing + 1) + s.beat;
}

type Plan = { value: number; action: string | null };
const plans = new Map<number, Plan>();
function solve(s: Bakery): Plan {
  if (closed(s)) return { value: progress(s), action: null };
  const code = key(s);
  const hit = plans.get(code);
  if (hit) return hit;
  let value = -1, action: string | null = null;
  for (const move of moves(s)) {
    const candidate = solve(bake(s, move)).value;
    if (candidate > value) {
      value = candidate;
      action = move;
      if (value === 1) break;
    }
  }
  const plan = { value, action };
  plans.set(code, plan);
  return plan;
}

export function strategy(s: Bakery) {
  if (plans.size > 16384) plans.clear();
  return solve(s).action;
}

export const lesson: Lesson<Bakery> = {
  basic: { knowledge: '先把队首放到旺火，右边只欠一火就挪到温火。', choose: basic },
  local: { knowledge: '比较本拍两边的交付与总欠火，避开下拍两份同时只欠一火。', choose: local },
  plan: { knowledge: '按队列补位、两档火力和退单顺序推演到满月，优先让八份都正好出炉。', choose: strategy },
  progress, impossible,
  metric: '每交一份计一份，在炉面包按已达火候比例折半计入，合计除以八。',
};
