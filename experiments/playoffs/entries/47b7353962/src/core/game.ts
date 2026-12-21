import type { Rules, Ending } from '../../../../game';

export type State = {
  crowns: readonly number[];
  turn: number;
  score: number;
  last: number | null;
  hit: number;
  caught: boolean;
  exact: number;
  catches: number;
  streak: number;
  best: number;
};

const beats = Array.from({ length: 8 }, (_, i) => `beat-${i + 1}`);

function start(seed: number): State {
  let s = seed || 2026;
  const crowns: number[] = [];
  for (let group = 0; group < 4; group++) {
    const order = beats.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      const j = Math.floor(s / 4294967296 * (i + 1));
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    crowns.push(...order);
  }
  return { crowns, turn: 0, score: 0, last: null, hit: 0, caught: false,
    exact: 0, catches: 0, streak: 0, best: 0 };
}

export function ember(last: number): number {
  return (last + 6) % 8;
}

function apply(state: State, move: string): State {
  const last = beats.indexOf(move);
  const target = state.crowns[state.turn];
  if (target === undefined || last < 0) return state;
  const distance = Math.abs(last - target);
  const hit = distance === 0 ? 4 : distance === 1 || distance === 7 ? 2 : 0;
  const caught = state.last !== null && ember(state.last) === last;
  const streak = caught ? state.streak + 1 : 0;
  return {
    crowns: state.crowns, turn: state.turn + 1, last, hit, caught, streak,
    best: Math.max(state.best, streak), catches: state.catches + Number(caught),
    exact: state.exact + Number(hit === 4),
    score: state.score + hit + (caught ? 3 : 0) + (streak && streak % 3 === 0 ? 6 : 0),
  };
}

function end(state: State): Ending | null {
  if (state.turn < state.crowns.length) return null;
  const { score, best, exact, catches } = state;
  return { won: score >= 112, score,
    title: score >= 176 ? '火树银花' : score >= 144 ? '满河流金' : score >= 112 ? '金花成雨' : '花雨未成',
    detail: `铁水用尽，${score} 分${score < 112 ? `，距花雨还差 ${112 - score} 分` : '，达到 112 分目标'}。正中 ${exact} 次，接火 ${catches} 次。`,
    chain: { label: '最长连续接火', value: best, unit: '次' } };
}

export const rules: Rules<State> = {
  start, moves: state => state.turn < state.crowns.length ? beats : [], apply, end,
};
