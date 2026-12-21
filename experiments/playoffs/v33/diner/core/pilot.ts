import { idle, Pointer } from '../../core/types';
import type { Input } from '../../core/types';
import { columns, windowTime } from './game';
import type { State } from './game';

function tap(col: number, y: number): Input {
  return { mask: Pointer, x: columns[col]!, y };
}

export function pilot(s: State): Input {
  if (s.end) return idle;
  if (s.holding >= 3) return tap(s.holding - 3, 350);
  if (s.prev & Pointer || s.frame % 9) return idle;
  let choice = idle, deadline = Infinity;
  for (let i = 0; i < 3; i++) {
    const g = s.grills[i]!;
    if (g.stage === 'ready' && g.since + windowTime < deadline) {
      deadline = g.since + windowTime;
      choice = tap(i, 350);
    }
    const guest = s.guests[i]!;
    if (guest.result === 'waiting' && s.grills[guest.order]!.stage === 'plated' && guest.until < deadline) {
      deadline = guest.until;
      choice = tap(i, 130);
    }
  }
  if (choice !== idle) return choice;
  for (const guest of s.guests) {
    if (guest.result === 'waiting' && s.grills[guest.order]!.stage === 'prep' && guest.until < deadline) {
      deadline = guest.until;
      choice = tap(guest.order, 350);
    }
  }
  if (choice !== idle) return choice;
  const free = s.grills.findIndex(g => g.stage === 'prep');
  return free < 0 ? idle : tap(free, 350);
}
