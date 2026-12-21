import { Left, Right, Pointer, opening } from '../../core/types';
import type { Input, Round, Rules } from '../../core/types';

export const beat = 30;
export const first = 1 + 4 * beat;
export const windowFrames = 8;
const perfect = 3;

// Eight eighth notes per bar. B is a chord, playable as two taps in either order.
const songs = [
  [
    'L.R.L.R.', 'L.R.L.R.', 'L.L.R.R.', 'L.R.LR..',
    'L.R.L.RL', 'R.L.R.L.', 'L.RL..R.', 'L.R.L.B.',
    'L.RL..R.', 'R.LR..L.', 'L..R.LR.', 'L.R.B...',
    'L.RL..RL', 'R.LR..LR', 'L.R.B.R.', 'L.R.L.B.',
  ],
  [
    'R.L.R.L.', 'R.R.L.L.', 'R.L.RL..', 'R.L.R.L.',
    'R.LR..L.', 'R..L.R..', 'R.L.R.L.', 'R.L.B.L.',
    'R..LR.L.', 'R.L..RL.', 'L.R.L.RL', 'R.L.R.B.',
    'L..RL.R.', 'L.R.LR.L', 'R.L.RL..', 'B.L.R.B.',
  ],
] as const;

type Verdict = '精准' | '稍早' | '稍晚' | '漏拍' | '空敲' | '只敲一侧';
type Track = {
  notes: readonly number[];
  next: number;
  last: number;
  verdict: Verdict | null;
};
export interface State extends Round {
  left: Track;
  right: Track;
  finish: number;
  goal: number;
  combo: number;
  best: number;
  stray: number;
  prev: number;
  pending: number;
}

function track(notes: number[]): Track {
  return { notes, next: 0, last: 0, verdict: null };
}

function init(seed: number): State {
  const song = songs[seed & 1]!;
  const left: number[] = [], right: number[] = [];
  let at = first;
  for (const bar of song) {
    for (const note of bar) {
      if (note === 'L' || note === 'B') left.push(at);
      if (note === 'R' || note === 'B') right.push(at);
      at += beat / 2;
    }
  }
  return {
    ...opening, left: track(left), right: track(right), finish: at - 1,
    goal: Math.ceil((left.length + right.length) * 0.7),
    combo: 0, best: 0, stray: 0, prev: 0, pending: 0,
  };
}

function judge(t: Track, frame: number, delta: number, tap: number, wrongPair: boolean): Track {
  const missed = delta > windowFrames;
  if (!tap && !missed) return t;
  const hit = tap && !wrongPair && Math.abs(delta) <= windowFrames;
  const verdict = wrongPair ? '只敲一侧' : !tap ? '漏拍' : !hit ? '空敲'
    : Math.abs(delta) <= perfect ? '精准' : delta < 0 ? '稍早' : '稍晚';
  return { notes: t.notes, next: t.next + (hit || missed ? 1 : 0), last: frame, verdict };
}

function step(s: State, input: Input): State {
  if (s.end) return s;
  const frame = s.frame + 1;
  const edges = input.mask & ~s.prev;
  const taps = frame < first - windowFrames ? 0 : (edges & (Left | Right))
    | (edges & Pointer ? (input.x < 400 ? Left : Right) : 0);
  const dl = frame - (s.left.notes[s.left.next] ?? Infinity);
  const dr = frame - (s.right.notes[s.right.next] ?? Infinity);
  // Two keys cannot hedge a single note, even where adjacent timing windows overlap.
  const pair = taps === (Left | Right);
  const wrongPair = pair && dl !== dr && (Math.abs(dl) <= windowFrames || Math.abs(dr) <= windowFrames);
  const left = judge(s.left, frame, dl, taps & Left, wrongPair);
  const right = judge(s.right, frame, dr, taps & Right, wrongPair);
  const hitLeft = left.next !== s.left.next && dl <= windowFrames;
  const hitRight = right.next !== s.right.next && dr <= windowFrames;
  const hitCount = Number(hitLeft) + Number(hitRight);
  const stray = taps && !hitCount ? 1 : 0;
  const missed = dl > windowFrames || dr > windowFrames;
  const combo = (stray || missed ? 0 : s.combo) + hitCount;

  // The metronome owns its tick. Sound each struck drum on the first free tick.
  let pending = s.pending | (hitLeft ? Left : 0) | (hitRight ? Right : 0);
  let sound: State['sound'] = null;
  if ((frame - 1) % beat === 0) sound = 'beat';
  else if (pending & Left) { sound = 'kick'; pending &= ~Left; }
  else if (pending & Right) { sound = 'snare'; pending &= ~Right; }

  const next: State = {
    ...s, frame, left, right, prev: input.mask, pending, sound,
    hits: s.hits + hitCount, stray: s.stray + stray,
    special: s.special + Number(hitLeft && Math.abs(dl) <= perfect) + Number(hitRight && Math.abs(dr) <= perfect),
    score: Math.max(0, s.score + hitCount - stray), combo, best: Math.max(s.best, combo),
  };
  if (frame === s.finish) {
    const won = next.score >= s.goal;
    next.end = {
      won, title: won ? '雷鼓响彻全场' : `还差 ${s.goal - next.score} 分`,
      detail: `命中 ${next.hits}/${left.notes.length + right.notes.length} · 精准 ${next.special} · 空敲 ${next.stray} · 最高连击 ${next.best}`,
    };
  }
  return next;
}

export const rules: Rules<State> = { init, step };
