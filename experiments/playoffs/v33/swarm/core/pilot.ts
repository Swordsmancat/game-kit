import { Pointer, idle } from '../../core/types';
import type { Input } from '../../core/types';
import { cards, dangerRadius, field, options } from './game';
import type { State } from './game';

export function pilot(s: State): Input {
  if (s.end) return idle;
  if (s.choice) {
    // Try both builds: volleys on the first map, close-range bursts on the second.
    const pick = options(s).findIndex(skill => (skill === 'pulse' || skill === 'arc') === !!(s.seed & 1));
    return { mask: cards[pick]!.key, x: 0, y: 0 };
  }
  const p = s.player;
  let best = -Infinity, input = idle;
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const x = Math.round(p.x + 84 * dx), y = Math.round(p.y + 84 * dy);
    const margin = Math.min(x - field.left, field.right - x, y - field.top, field.bottom - y);
    if (margin < 0) continue;
    let score = Math.min(margin, 75) * 0.35;
    if (s.storm) score -= 6 * Math.max(0, dangerRadius + 25 - Math.hypot(x - s.storm.x, y - s.storm.y));
    for (const e of s.enemies) {
      const along = Math.max(0, Math.min(84, (e.x - p.x) * dx + (e.y - p.y) * dy));
      const gap = Math.hypot(p.x + along * dx - e.x, p.y + along * dy - e.y) - e.r - 10 - along * e.speed / 3.5;
      score -= Math.max(0, 38 - gap) + 4 * Math.max(0, 6 - gap);
    }
    let loot = Infinity;
    for (const g of s.drops) loot = Math.min(loot, Math.hypot(x - g.x, y - g.y));
    if (loot < Infinity) score -= loot;
    else score += (p.x - 400) * dy * 0.1 - (p.y - 252) * dx * 0.1;
    if (score > best) { best = score; input = { mask: Pointer, x, y }; }
  }
  return input;
}
