import type { Rules } from '../../../../game.js';

export interface Bird {
  readonly lane: number;
  readonly ring: number;
}

export interface State {
  readonly waves: readonly (readonly Bird[])[];
  readonly step: number;
  readonly position: number;
  readonly birds: readonly Bird[];
  readonly previous: { from: number; hit: readonly Bird[] } | null;
  readonly stolen: number | null;
  readonly saved: number;
}

const patterns = {
  A: [[1], [3], [2, 4, 5]],
  B: [[2], [3, 4], [5]],
  C: [[-2], [-1], [0, 1]],
  D: [[1], [-1], [2, -2, -3]],
};

function dial(n: number): number {
  return (n + 23) % 12 + 1;
}

function wave(pattern: keyof typeof patterns, base: number): Bird[] {
  return patterns[pattern].flatMap((row, i) => row.map(offset => ({ lane: dial(base + offset), ring: i + 1 })));
}

const opening = [wave('A', 12), wave('B', 4), wave('C', 9), wave('D', 10), wave('A', 8), wave('D', 12)];
const layouts = [
  opening,
  opening.map(row => row.map(({ lane, ring }) => ({ lane: dial(-lane), ring }))),
  [wave('B', 12), wave('D', 5), wave('C', 3), wave('A', 4), wave('D', 8), wave('B', 6)],
];

export const steps = 18;
export const waveIndex = (s: State): number => Math.floor((s.step - (s.stolen || s.step === steps ? 1 : 0)) / 3);

export function fire(from: number, to: number): number[] {
  if (to === dial(from + 1)) return [to, dial(to + 1)];
  if (to === dial(from - 1)) return [to, dial(to - 1)];
  return [to];
}

function moves(s: State): string[] {
  if (s.stolen || s.step === steps) return [];
  return [-2, -1, 1, 2].map(delta => String(dial(s.position + delta)));
}

export const rules: Rules<State> = {
  openingPeriod: layouts.length,
  start(seed) {
    const waves = layouts[seed % layouts.length]!;
    return { waves, step: 0, position: 12, birds: waves[0]!, previous: null, stolen: null, saved: 0 };
  },
  moves,
  apply(s, move) {
    if (!moves(s).includes(move)) return s;
    const position = Number(move);
    const lanes = fire(s.position, position);
    const hit: Bird[] = [];
    const flying: Bird[] = [];
    let stolen: number | null = null;
    for (const bird of s.birds) {
      if (lanes.includes(bird.lane)) hit.push(bird);
      else if (bird.ring === 1) stolen ??= bird.lane;
      else flying.push({ lane: bird.lane, ring: bird.ring - 1 });
    }
    const step = s.step + 1;
    const birds = !stolen && step < steps && step % 3 === 0 ? s.waves[step / 3]! : flying;
    return { waves: s.waves, step, position, birds, previous: { from: s.position, hit }, stolen, saved: s.saved + hit.length };
  },
  end(s) {
    if (s.stolen) return {
      won: false, title: '乌鸦叼走了龙蛋！',
      detail: `第 ${waveIndex(s) + 1} 波，${s.stolen} 号内圈的乌鸦冲进了巢。要在它前进前喷火！`,
      score: s.saved,
    };
    if (s.step === steps) return {
      won: true, title: '三只小龙破壳啦！',
      detail: `守住全部六波，赶走了 ${s.saved} 只乌鸦。三颗龙蛋都平安孵化了！`, score: s.saved,
    };
    return null;
  },
};
