import type { Analysis } from '../../../../game';
import { burns, directions, type State } from './game';
import { lesson } from './lesson';

export function family(move: string): string {
  return move === 'up' ? '直喷' : '斜喷反冲';
}

export const analysis: Analysis<State> = {
  progress: lesson.progress,
  strategy: lesson.plan.choose,
  redraw: s => s,
  pacing(s) {
    const last = s.traces[s.traces.length - 1];
    const linedUp = last && last.to !== last.from && s.crows.some(c => c.height > 0 &&
      directions.some(d => burns(last.to, d, c)) && !directions.some(d => burns(last.from, d, c)));
    return {
      pressure: 1 - (s.crows[0]?.height ?? 8) / 8,
      output: s.hits.length,
      synergyTriggered: s.hits.length > 1 || !!linedUp,
    };
  },
  anomaly(s) {
    if (s.dragon < 1 || s.dragon > 7) return '幼龙滑出巢沿';
    if (s.crows.some(c => c.height < 0 || c.height > 8 || c.col < 1 || c.col > 7)) return '乌鸦越界';
    return null;
  },
};
