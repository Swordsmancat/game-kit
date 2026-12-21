import type { Lesson } from '../../../../v32/contract';
import { burns, directions, finished, landing, type State, type Direction } from './game';

function greedy(s: State, urgent: boolean) {
  if (finished(s)) return null;
  let best = -1, action: Direction = 'up';
  for (const aim of directions) {
    let score = 0;
    for (const c of s.crows) {
      if (burns(s.dragon, aim, c)) score += urgent ? 1 << (8 - c.height) : 1;
    }
    if (score > best) { best = score; action = aim; }
  }
  return action;
}

// With fixed descent, the survivors' bit set, elapsed beats and column determine every future ray.
function plan(s: State) {
  if (finished(s)) return null;
  const memo = new Map<number, number>();
  let action: Direction = 'up';
  function search(col: number, time: number, birds: number): number {
    const key = (time << 11) | (col << 8) | birds;
    const known = memo.get(key);
    if (known !== undefined) return known;
    let best = -1;
    for (const aim of directions) {
      let survivors = birds, hit = 0, lost = false;
      for (let bits = birds; bits; bits &= bits - 1) {
        const bit = bits & -bits;
        const c = s.crows[31 - Math.clz32(bit)]!;
        if (burns(col, aim, c, time)) { survivors ^= bit; hit++; }
        else if (c.height === time + 1) lost = true;
      }
      // Prefer a win in fewer breaths. In a forced loss maximize rescues, then time survived.
      const score = hit * 10 + (!survivors ? 100 - time : lost ? time : search(landing(col, aim), time + 1, survivors));
      if (score > best) {
        best = score;
        if (!time) action = aim;
      }
      if (!survivors) break;
    }
    memo.set(key, best);
    return best;
  }
  search(s.dragon, 0, (1 << s.crows.length) - 1);
  return action;
}

export const lesson: Lesson<State> = {
  basic: { knowledge: '看三条火线各穿过多少只鸦，选最多的一条。', choose: s => greedy(s, false) },
  local: { knowledge: '鸦离蛋越近越优先，每低一层命中权重加倍。', choose: s => greedy(s, true) },
  plan: { knowledge: '逐口推演反冲落点和余鸦下扑，寻找能保住全部龙蛋的最短路线。', choose: plan },
  progress: s => (8 - s.crows.length) / 8,
  metric: '已赶走的乌鸦占全部八只的比例',
  impossible(s) {
    const first = s.crows[0];
    if (!first) return null;
    if (!first.height) return '鸦爪已到巢沿。';
    if (first.height === 1 && (s.crows[1]?.height === 1 || Math.abs(first.col - s.dragon) > 1)) {
      return '一口火无法同时覆盖所有即将到巢的鸦。';
    }
    return null;
  },
};
