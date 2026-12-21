import { Action, idle } from '../../core/types';
import type { Input } from '../../core/types';
import { run } from './game';
import type { State } from './game';

const hold: Input = { mask: Action, x: 0, y: 0 };

export function pilot(s: State): Input {
  if (s.end || s.rescue) return idle;
  if (s.grounded) return s.docks[s.dock]!.right - s.x <= 26 ? hold : idle;
  if (!s.held) return idle;
  const target = s.docks[s.dock + 1]!;
  // Allow for the first few frames of acceleration before the dive reaches full speed.
  const diveFrames = Math.max(0, Math.ceil((target.y - s.y + 28) / 12));
  return s.x + run * diveFrames < target.gold ? hold : idle;
}
