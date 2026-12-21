import type { Lesson } from '../../../contract';
import { moveId } from '../../../../entries/61d96e9cf3/src/core/game';
import { place, type State } from './game';

// A player can see both the line and every tail. Break equal forecasts by
// preferring more sleepers one arrival earlier, then use board order.
function forecast(s: State, depth: number): number {
  if (depth === 0 || s.heads.length === s.guests.length) return s.count;
  let best = -1;
  for (const cell of s.beds) {
    if (!s.heads.includes(cell)) best = Math.max(best, forecast(place(s, cell), depth - 1));
  }
  return best * 10 + s.count;
}

function choose(s: State, depth: number): string | null {
  if (s.heads.length === s.guests.length) return null;
  let choice = -1;
  let best = -1;
  for (const cell of s.beds) {
    if (s.heads.includes(cell)) continue;
    const value = forecast(place(s, cell), depth - 1);
    if (value > best) {
      best = value;
      choice = cell;
    }
  }
  return moveId(s, choice);
}

function canFinish(s: State): boolean {
  if (s.heads.length === s.guests.length) return s.count >= s.target;
  for (const cell of s.beds) {
    if (!s.heads.includes(cell) && canFinish(place(s, cell))) return true;
  }
  return false;
}

export const lesson: Lesson<State> = {
  basic: {
    knowledge: '按从上到下、从左到右的顺序住进空窝，没空窝才挤尾巴。',
    choose(s) {
      if (s.heads.length === s.guests.length) return null;
      const cell = s.beds.find(i => !s.heads.includes(i) && !s.tails.includes(i)) ??
        s.beds.find(i => !s.heads.includes(i))!;
      return moveId(s, cell);
    },
  },
  local: {
    knowledge: '比较每个落点挤动后的邻格遮盖，选当下安睡人数最多的窝。',
    choose: s => choose(s, 1),
  },
  plan: {
    knowledge: '连同队里后两位的伸尾方向与挤动一起推演，优先保住三次入住后的安睡人数，临近天亮只看剩下的客人。',
    choose: s => choose(s, 3),
  },
  metric: '当前安睡人数占天亮目标的比例，达标计满，尾巴挪走后可能下降。',
  progress: s => Math.min(1, s.count / s.target),
  impossible(s) {
    const remaining = s.guests.length - s.heads.length;
    if (remaining === 0) return s.count < s.target ? `天亮时仅 ${s.count} 位安睡，少于 ${s.target} 位。` : null;
    // At most seven unoccupied head positions for four remaining arrivals.
    if (remaining > 4 || canFinish(s)) return null;
    return `穷尽余下 ${remaining} 位住客的全部落点及挤尾结果，天亮时均不足 ${s.target} 位安睡。`;
  },
};
