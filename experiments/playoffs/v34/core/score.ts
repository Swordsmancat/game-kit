import { Left } from '../../v33/core/types';
import { action, barLength, eighth, first, pitchAt, type Mode, type State } from '../rhythm/core/score';

export function musical(id: string): id is Mode {
  return id === 'beat' || id === 'reply' || id === 'mirror';
}
export function nextEighth(completed: number) {
  return 1 + Math.ceil(completed / eighth) * eighth;
}

// D minor pentatonic. Leave melodic space for the blade and the answering phrase.
const bass = [38, 34, 41, 36, 38, 41, 43, 33];
const riffs = {
  beat: [62, 0, 69, 0, 72, 69, 0, 65, 67, 0, 65, 0, 62, 0, 57, 60],
  reply: [62, 0, 0, 65, 0, 0, 69, 0, 62, 0, 0, 65, 0, 0, 69, 0],
  mirror: [74, 0, 72, 0, 0, 69, 67, 0, 0, 67, 69, 0, 0, 72, 0, 74],
};
export type Voice = 'kick' | 'rim' | 'hat' | 'bass' | 'pluck';
// The backing track looks ahead across a bar boundary. In mirror mode the echo
// uses only notes the player has already struck, including omitted beats.
export function incoming(s: State, frame: number) {
  if (frame < first) return null;
  const bar = Math.floor((frame - first) / barLength), slot = ((frame - first) % barLength) / eighth;
  if (action(s, bar, slot) !== Left) return null;
  return pitchAt(s.bar === bar ? s : { ...s, bar }, slot);
}
export function arrange(style: Mode, frame: number, play: (voice: Voice, midi: number, strength: number) => void) {
  const i = (frame - 1) / eighth, slot = i % 8, bar = Math.floor(i / 8);
  const root = bass[bar % bass.length]!;
  const strong = slot % 2 === 0;
  if (!bar) {
    if (strong) play('rim', slot ? 77 : 86, 1);
    return;
  }
  play('hat', 104, strong ? 0.62 : 0.31);
  if (slot === 0 || slot === 4 || (bar % 4 === 3 && slot === 7)) play('kick', 46, slot ? 0.84 : 1);
  if (slot === 2 || slot === 6) play('rim', 70, 0.77);
  if (!slot || slot === 4 || (slot === 3 && style === 'beat')) play('bass', root + (slot === 3 ? 12 : 0), 1);
  const note = riffs[style][i % 16]!;
  if (note) play('pluck', note + (bar % 8 >= 4 ? 12 : 0), style === 'reply' ? 0.52 : 0.78);
}
