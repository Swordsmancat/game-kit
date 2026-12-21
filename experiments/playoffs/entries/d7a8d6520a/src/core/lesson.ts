import type { Lesson } from '../../../../v32/contract';
import { boards, done, isolated, missing, need, segments, undoMove, type State } from './loom';

function degree(bits: number) {
  let n = 0;
  for (; bits; bits &= bits - 1) n++;
  return n;
}

function choose(s: State, policy: 'basic' | 'local' | 'plan') {
  if (done(s)) return null;
  if (s.retreats && policy !== 'basic') return undoMove(s);
  const board = boards[s.layout]!, here = s.trail[s.trail.length - 1]!;
  let best: string | null = null, bestValue = -Infinity;
  for (const {to, bit, move} of board.links[here]!) {
    if (bit & s.mask) continue;
    const next = s.mask | bit;
    if (policy === 'plan') {
      if (!isolated(board, next, to)) return move;
      continue;
    }
    const exits = degree(board.incident[to]! & ~next);
    // Fewer branches first picks off narrow side loops, but entering a
    // dead end before the final stitch strands every remaining thread.
    const value = policy === 'basic' ? exits : !exits && missing(s) > 1 ? -10 : -exits;
    if (value > bestValue) {
      best = move;
      bestValue = value;
    }
  }
  return best ?? undoMove(s);
}

export const lesson: Lesson<State> = {
  basic: {
    knowledge: '在白圈中选出路最多的邻星，无路再拆针。',
    choose: s => choose(s, 'basic'),
  },
  local: {
    knowledge: '优先穿过只剩一条出路的窄路，最后一针前避开死路，看到断口就退针。',
    choose: s => choose(s, 'local'),
  },
  plan: {
    knowledge: '每次落针后都要能沿虚线走到所有余线。若已断开，先拆到重新连通。',
    choose: s => choose(s, 'plan'),
  },
  progress: s => (segments - missing(s) - s.retreats) / segments,
  metric: '扣除必须拆回的针数后，已缝段数占全部星线的比例。',
  impossible(s) {
    if (s.left >= need(s)) return null;
    return `未缝 ${missing(s)} 段，恢复连通至少要退 ${s.retreats} 针再缝，最少需 ${need(s)} 针，只余 ${s.left} 针。`;
  },
};
