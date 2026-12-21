import { Left, Right, idle } from '../../core/types';
import type { Input } from '../../core/types';
import type { State } from './game';

export function pilot(s: State): Input {
  if (s.phase === 'wind' && s.left === 8) return { mask: Left, x: 0, y: 0 };
  if (s.phase === 'open' && s.span - s.left === 14) return { mask: Right, x: 0, y: 0 };
  return idle;
}
