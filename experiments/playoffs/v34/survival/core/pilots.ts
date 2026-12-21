import { Action, Pointer, type Input } from '../../../v33/core/types';
import { dangerRadius, field } from '../../../v33/swarm/core/game';
import { pilot as kite } from '../../../v33/swarm/core/pilot';
import type { State, Variant } from './games';
import { spirit, type Herd } from './herd';
import { blastRadius, full } from './surge';
import { baseline, distance, type Point } from './swarm';

// Try to cross the warning while there is time to escape. Start the turn on
// the side opposite the closest pursuer, then return to normal loot collection.
function bait(s: State, storm: Point & { delay: number }): Input {
  const d = distance(s.player, storm);
  let nearest = Infinity, hunter: Point = storm;
  for (const e of s.enemies) {
    const gap = distance(s.player, e) - e.r;
    if (gap < nearest) { hunter = e; nearest = gap; }
  }
  if (s.mode === 'lure' && !s.armed && storm.delay > 28 && nearest > 38) {
    return { mask: Pointer, x: Math.round(storm.x), y: Math.round(storm.y) };
  }
  if (d < dangerRadius + 16) {
    let best = -Infinity, escape = s.player;
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      const x = Math.round(s.player.x + 88 * Math.cos(a)), y = Math.round(s.player.y + 88 * Math.sin(a));
      if (x < field.left || x > field.right || y < field.top || y > field.bottom) continue;
      const point = { x, y };
      let score = distance(point, hunter) - 5 * Math.max(0, dangerRadius + 20 - distance(point, storm));
      for (const e of s.enemies) score -= 3 * Math.max(0, 57 + e.r - distance(point, e));
      if (score > best) { best = score; escape = point; }
    }
    return { mask: Pointer, x: Math.round(escape.x), y: Math.round(escape.y) };
  }
  return kite(baseline(s));
}

function flank(s: Herd): Input {
  // On a safe stretch cut past a pursuer, leaving the train across its path.
  const tail = spirit(s, s.souls);
  let best = Infinity, target: Point | undefined;
  for (const e of s.enemies) {
    const d = distance(s.player, e);
    if (d < 42 || distance(e, tail) < 52) return kite(baseline(s));
    if (d < best) { best = d; target = e; }
  }
  if (target && best < 136) {
    const x = Math.round(target.x - (target.y - s.player.y) * 58 / best);
    const y = Math.round(target.y + (target.x - s.player.x) * 58 / best);
    if (x > field.left && x < field.right && y > field.top && y < field.bottom) return { mask: Pointer, x, y };
  }
  return kite(baseline(s));
}

function pilot(s: State): Input {
  if (s.choice || s.end) return kite(baseline(s));
  if (s.mode === 'lure' && s.storm && s.hp > 1) return bait(s, s.storm);
  if (s.mode === 'herd' && !s.storm && s.souls >= 3 && s.hp > 2 && !s.special) return flank(s);
  const move = kite(baseline(s));
  if (s.mode !== 'surge' || s.charge < full) return move;
  let close = false, crowd = 0;
  for (const e of s.enemies) {
    const gap = distance(s.player, e) - e.r;
    if (gap < 46) close = true;
    if (gap <= blastRadius) crowd++;
  }
  if (close || crowd >= (s.special ? 4 : 2)) return { ...move, mask: move.mask | Action };
  return move;
}

export const pilots: Record<Variant, (s: State) => Input> = { lure: pilot, herd: pilot, surge: pilot };
