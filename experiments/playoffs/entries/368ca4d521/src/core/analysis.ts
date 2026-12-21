import type { Analysis } from '../../../../game';
import { closing, count, sides, type Bakery } from './game';
import { progress, strategy, workload } from './lesson';

export function family(move: string): string {
  return move.startsWith('load-') ? 'load' : move;
}

export const analysis: Analysis<Bakery> = {
  progress,
  strategy,
  redraw: s => s,
  pacing(s) {
    let output = 0;
    for (const side of sides) {
      const piece = s.last[side];
      if (piece && piece.heat + side + 1 === s.goals[piece.id]) output++;
    }
    const beats = closing - s.beat;
    const tightness = Math.min(1, workload(s) / Math.max(1, 3 * beats));
    return { pressure: .6 * s.beat / closing + .4 * tightness, output, synergyTriggered: output === 2 };
  },
  anomaly(s) {
    if (s.beat < 0 || s.beat > closing || count(s) > s.beat) return '拍数和交付数不符';
    const pending = new Set(s.queue);
    if (pending.size !== s.queue.length) return '同一客签重复排队';
    for (const piece of s.oven) {
      if (!piece) continue;
      if (pending.has(piece.id)) return '同一客签有两份面包';
      if (piece.heat <= 0 || piece.heat >= s.goals[piece.id]!) return '炉里留下了不该继续烤的面包';
      pending.add(piece.id);
    }
    for (let id = 0; id < s.char.length; id++) {
      if (s.char[id] && (!s.queue.includes(id) || s.char[id] !== s.goals[id]! + 1)) return '焦痕与退单不符';
    }
    return null;
  },
};
