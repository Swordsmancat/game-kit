import type { Analysis } from '../../../../game';
import { allowance, lakes, total, type State } from './game';
import { lesson } from './lesson';

export function family(move: string) {
  return move === 'left' || move === 'right' ? 'horizontal' : 'vertical';
}

export const analysis: Analysis<State> = {
  progress: lesson.progress,
  strategy: lesson.plan.choose,
  redraw: s => s,
  pacing(s) {
    const waiting = total - s.aboard - s.home;
    const minimum = waiting + Number(s.home < total);
    return {
      pressure: Math.min(1, minimum / Math.max(1, s.left)),
      output: s.last?.pickup ? 1 : s.last?.delivered ?? 0,
      synergyTriggered: (s.last?.delivered ?? 0) > 1,
    };
  },
  anomaly(s) {
    const board = lakes[s.lake]!;
    if (!board.paths[s.position] || board.rocks.includes(s.position)) return '雪橇驶出湖面或压在冰岩上';
    if (![s.aboard, s.home, s.left, s.waiting].every(n => Number.isInteger(n) && n >= 0) ||
      s.left > allowance || s.waiting >= 1 << total) return '人数、脚印或划数越界';
    const count = board.footprint.reduce((n, bit) => n + Number(!!(s.waiting & bit)), 0);
    if (count + s.aboard + s.home !== total) return '接送总数不守恒';
    if (board.footprint[s.position]! & s.waiting) return '到站后未接客';
    if (s.position === board.camp && s.aboard) return '到营后未卸客';
    if ((!s.last) !== (s.left === allowance) || s.last?.from === s.position) return '空划被扣步';
    return null;
  },
};
