import { idle, Left, Right } from '../../core/types';
import type { Input } from '../../core/types';
import type { State } from './game';

export function pilot(s: State): Input {
  const at = s.frame + 1;
  const mask = (s.left.notes[s.left.next] === at ? Left : 0)
    | (s.right.notes[s.right.next] === at ? Right : 0);
  return mask ? { mask, x: 0, y: 0 } : idle;
}
