import type { Analysis } from '../../../../game';
import { delivered, result, type State } from './game';
import { lesson } from './lesson';
import { channel, count, gates, lanes, many, needed, stops } from './river';

export function family(move: string): string {
  return move === 'flow' ? '齐流' : '截水';
}

export const analysis: Analysis<State> = {
  progress: lesson.progress,
  strategy: lesson.plan.choose,
  redraw: s => s,
  pacing(s) {
    const reason = result(s);
    const slack = s.beats - needed(s.water);
    const urgent = many(s.water & gates);
    const pressure = reason === 'win' ? 0 : reason ? 1
      : Math.min(1, 0.8 / (1 + slack) + (urgent ? 0.2 : 0));
    // A lamp still at the mouth of the held lane would have crossed too.
    const held = lanes.find(lane => s.last === stops[lane]);
    const success = delivered(s);
    return {
      pressure,
      output: success ? 1 : 0,
      synergyTriggered: success && held !== undefined && !!(channel(s.water, held) & 1),
    };
  },
  anomaly(s) {
    if (s.beats < 0 || s.beats > 8) return '余拍越界';
    if (s.water & ~32767 || s.incoming & ~gates) return '花灯离开水道';
    if (lanes.some(lane => count(channel(s.water, lane)) + channel(s.incoming, lane) > 2)) return '同巷灯数超出开局';
    const before = 6 - count(s.water) - count(s.incoming);
    if (before < 0 || before > Math.max(0, 7 - s.beats)) return '到岸数与已用拍数不符';
    return null;
  },
};
