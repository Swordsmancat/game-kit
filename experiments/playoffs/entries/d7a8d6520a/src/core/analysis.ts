import type { Analysis } from '../../../../game';
import { lesson } from './lesson';
import { boards, budget, closed, measure, need, previousMask, ring, segments, type State } from './loom';

export function family(move: string) {
  return move.startsWith('undo-') ? 'undo' : 'sew';
}

export const analysis: Analysis<State> = {
  progress: lesson.progress,
  strategy: lesson.plan.choose,
  redraw: s => s,
  pacing(s) {
    const made = s.removed === null && s.trail.length > 1;
    const before = previousMask(s);
    let bloom = false;
    for (let w = 0; made && w < 4; w++) {
      if (closed(s.mask, w) && !closed(before, w)) {
        bloom = true;
        break;
      }
    }
    return {
      pressure: 1 - Math.max(0, s.left - need(s)) / (budget - segments),
      output: made ? 1 : 0,
      synergyTriggered: bloom,
    };
  },
  anomaly(s) {
    const board = boards[s.layout];
    if (!board || s.trail[0] !== ring) return '星图或起点不符';
    const spentUndo = budget - s.left - (s.trail.length - 1);
    if (s.left < 0 || spentUndo < 0 || spentUndo % 2) return '余针与走线长度不符';
    let mask = 0;
    for (let i = 1; i < s.trail.length; i++) {
      const bit = board.between[s.trail[i-1]!]?.[s.trail[i]!];
      if (!bit || (mask & bit)) return '走线跨过邻星或重复缝合';
      mask |= bit;
    }
    if (mask !== s.mask) return '金丝与走线不符';
    const {blocked, retreats} = measure(board, s.trail, mask);
    return blocked === s.blocked && retreats === s.retreats ? null : '断线或最少退针数不符';
  },
};
