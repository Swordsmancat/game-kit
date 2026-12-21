import { Left, Right, type Round } from '../../../v33/core/types';

export type Mode = 'beat' | 'reply' | 'mirror';
export const quarter = 30, eighth = 15, barLength = quarter * 4;
export const first = 1 + barLength, tolerance = 6, bars = 20;
// Each eighth owns frames -7..+7. Resolve after the last legal tap, before the next cell starts.
export const close = 7, finish = first + bars * barLength - eighth + close;
export const maxHp = 16;
export const targets = { beat: 13, reply: 5, mirror: 18 };
export const feats = { beat: '反击', reply: '答对', mirror: '全接' };
export const counters = {
  guards: 0, strikes: 0, perfect: 0, early: 0, late: 0, missed: 0, wrong: 0, extra: 0,
  hurt: 0, damage: 0, openings: 0, lostOpenings: 0, callsGuarded: 0, answers: 0,
  authored: 0, authoredNotes: 0, longestPhrase: 0, echoMisses: 0, repeats: 0, accents: 0,
};

export interface State extends Round {
  mode: Mode;
  seed: number;
  hp: number;
  enemy: number;
  prev: number;
  bar: number;
  // Masks have one bit per eighth, starting with the least significant bit.
  played: number;
  errors: number;
  phrase: number;
  previousPhrase: number;
  notes: number;
  guards: number;
  broken: boolean;
  metrics: Record<string, number> & typeof counters;
  tone: 'guard' | 'strike' | 'hurt' | 'finish' | null;
  pitch: number;
  contact: State['tone'];
  contactAt: number;
  message: string;
  messageAt: number;
  fault: boolean;
}

// G = incoming blade, X = exposure after all preceding cuts have been parried.
const bouts = [
  ['G...X...', 'G.G...X.', 'G.X.G.X.', 'G..G.X..', 'G.GG..X.',
    'G..X.G.X', 'G.G.G.X.', 'GG..X...', 'G.X.GG.X', 'G..GG.X.'],
  ['G.G.X...', 'G...X...', 'G..G..X.', 'G.X.G..X', 'GG..G.X.',
    'G..X.GX.', 'G.G..X..', 'G..GG..X', 'GG.X.G.X', 'G.GG.X..'],
];
const calls = [
  ['G...G...', 'G.G...G.', 'G..G.G..', '.G..G.G.', 'G.GG..G.',
    'G..GG...', '..G.G..G', 'GG..G.G.', 'G.G..GG.', 'G..G.G.G'],
  ['G.G.....', 'G...G.G.', 'G..G..G.', '..G.GG..', 'G.G..G.G',
    '.G.G..G.', 'G.GG.G..', 'G..G..GG', '.G..GG.G', 'GG..G..G'],
];
const scale = [62, 65, 67, 69, 72];

export function pitchAt(s: State, slot: number) {
  const phrase = s.mode === 'beat' ? s.bar : s.bar >> 1;
  return scale[(s.seed * 2 + phrase + slot * 3) % scale.length]!;
}

export function accent(s: State, bar = s.bar) {
  return ((bar >> 1) * 3 + s.seed * 5 + 2) % 8;
}

export function action(s: State, bar: number, slot: number) {
  if (bar >= bars) return 0;
  if (s.mode === 'mirror') return bar % 2 ? (s.phrase & (1 << slot) ? Left : 0) : Right;
  if (s.mode === 'reply') return calls[s.seed]![bar >> 1]![slot] === 'G' ? (bar % 2 ? Right : Left) : 0;
  const row = bouts[s.seed]!;
  const note = row[bar % row.length]![slot];
  return note === 'G' ? Left : note === 'X' ? Right : 0;
}

export function mirrorPower(s: State) {
  if (s.notes < 2 || s.notes === 8 || s.phrase === s.previousPhrase) return 0;
  return s.notes + Number(!!(s.phrase & (1 << accent(s))));
}

export function barStart(bar: number) {
  return first + bar * barLength;
}
