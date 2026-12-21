import type { Rules } from '../../../../game';
import { boards, budget, done, measure, missing, need, ring, segments, undoMove, type State } from './loom';

export const rules: Rules<State> = {
  openingPeriod: boards.length,
  start(seed) {
    return {
      layout: ((seed % boards.length) + boards.length) % boards.length,
      trail: [ring], left: budget, mask: 0, blocked: 0, retreats: 0, removed: null,
    };
  },
  moves(s) {
    if (done(s)) return [];
    const here = s.trail[s.trail.length - 1]!;
    const moves: string[] = [];
    for (const link of boards[s.layout]!.links[here]!) {
      if (!(link.bit & s.mask)) moves.push(link.move);
    }
    if (s.trail.length > 1) moves.push(undoMove(s));
    return moves;
  },
  apply(s, move) {
    if (done(s)) return s;
    const board = boards[s.layout]!;
    const last = s.trail.length - 1, here = s.trail[last]!;
    const undo = last > 0 && move === undoMove(s);
    const to = undo ? s.trail[last - 1] : board.links[here]!.find(link => link.move === move && !(s.mask & link.bit))?.to;
    if (to === undefined) return s;
    const trail = undo ? s.trail.slice(0, last) : [...s.trail, to];
    const mask = s.mask ^ board.between[here]![to]!;
    return { layout: s.layout, trail, mask, left: s.left - 1, removed: undo ? here : null, ...measure(board, trail, mask) };
  },
  end(s) {
    if (!done(s)) return null;
    const remaining = missing(s), score = segments - remaining;
    if (remaining === 0) return { won: true, title: '月下蝶展翅', detail: `用了 ${budget - s.left} 针，缝完全部星线，回到金环。`, score };
    const cause = s.retreats ? `星线断开，至少退 ${s.retreats} 针，拆回再缝另需 ${2*s.retreats} 针。` : '拆去一段，还要重新缝上。';
    return { won: false, title: `还差 ${need(s) - s.left} 针`, detail: `未缝 ${remaining} 段，余 ${s.left} 针。${cause}`, score };
  },
};
