import { idle, Right, type Input } from '../../../v33/core/types';
import { accent, action, barStart, eighth, type Mode, type State } from './score';

function pilot(s: State): Input {
  const age = s.frame + 1 - barStart(s.bar);
  if (age < 0 || age % eighth) return idle;
  const slot = age / eighth;
  let mask: number;
  if (s.mode === 'mirror' && !(s.bar % 2)) {
    // Choose three cuts around the illuminated eighth, leaving five rests.
    const distance = (slot - accent(s) + 8) % 8;
    mask = distance === 0 || distance === 2 || distance === 5 ? Right : 0;
  } else if (s.mode === 'reply' && s.bar % 2) {
    // Recall only cuts actually parried, without consulting the hidden answer chart.
    mask = s.phrase & (1 << slot) ? Right : 0;
  } else mask = action(s, s.bar, slot);
  return mask ? { mask, x: 0, y: 0 } : idle;
}

export const pilots: Record<Mode, (s: State) => Input> = { beat: pilot, reply: pilot, mirror: pilot };
