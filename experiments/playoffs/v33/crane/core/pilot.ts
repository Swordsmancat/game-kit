import { Action, idle, type Input } from '../../core/types';
import { centre, flightTime, hook, ship, stock, type State } from './game';

export function pilot(s: State): Input {
  if (s.end || s.cooldown || s.flight || s.used === stock) return idle;
  const b = hook(s), t = flightTime(b, s.stack.length);
  const deck = ship(s.seed, s.frame);
  const drift = deck - ship(s.seed, s.frame - 1);
  // Lead the ship and aim a little back toward the mast when the pile leans.
  const top = centre(s);
  const target = top + drift * t * .9 + (deck - top) * .36;
  return Math.abs(b.x + (t + 1) * b.vx - target) < 5 ? { mask: Action, x: 0, y: 0 } : idle;
}
