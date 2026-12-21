import type { Rules } from '../../../../game';

export const directions = ['left', 'up', 'right'] as const;
export type Direction = typeof directions[number];
export const slope = { left: -1, up: 0, right: 1 } as const;
export type Crow = { col: number; height: number };
export type Trace = { from: number; aim: Direction; to: number };
export type State = {
  name: string;
  dragon: number;
  crows: Crow[];
  hits: Crow[];
  traces: Trace[];
  best: number;
};

// The zero seed is reserved for the first visit. Positive multiples of three select 低飞.
const layouts: { name: string; cells: [number, number][] }[] = [
  { name: '火山口', cells: [[3,2],[6,2],[7,3],[1,4],[4,5],[6,6],[1,7],[6,8]] },
  { name: '远崖', cells: [[5,2],[3,4],[7,4],[6,5],[7,6],[2,7],[6,7],[3,8]] },
  { name: '回风', cells: [[5,2],[3,3],[1,5],[2,6],[6,6],[7,7],[2,8],[6,8]] },
  { name: '低飞', cells: [[3,1],[6,2],[7,3],[2,4],[6,4],[4,5],[2,7],[7,8]] },
];

export function landing(col: number, aim: Direction) {
  return Math.max(1, Math.min(7, col - slope[aim]));
}
export function burns(col: number, aim: Direction, crow: Crow, elapsed = 0) {
  return col + slope[aim] * (crow.height - elapsed) === crow.col;
}
export function finished(s: State) {
  return !s.crows.length || s.crows[0]!.height === 0;
}

export const rules: Rules<State> = {
  openingPeriod: 3,
  start(seed) {
    const layout = layouts[seed === 0 ? 0 : 1 + ((seed - 1) % 3 + 3) % 3]!;
    return { name: layout.name, dragon: 4, crows: layout.cells.map(([col, height]) => ({col, height})), hits: [], traces: [], best: 0 };
  },
  moves: s => finished(s) ? [] : directions,
  apply(s, move) {
    const aim = directions.find(d => d === move);
    if (!aim || finished(s)) return s;
    const hits: Crow[] = [], crows: Crow[] = [];
    for (const crow of s.crows) {
      if (burns(s.dragon, aim, crow)) hits.push(crow);
      else crows.push({ col: crow.col, height: crow.height - 1 });
    }
    const dragon = landing(s.dragon, aim);
    const trace = { from: s.dragon, aim, to: dragon };
    const previous = s.traces[s.traces.length - 1];
    return { name: s.name, dragon, crows, hits, traces: previous ? [previous, trace] : [trace], best: Math.max(s.best, hits.length) };
  },
  end(s) {
    if (!finished(s)) return null;
    const lost = s.crows.filter(c => !c.height).map(c => c.col);
    return {
      won: !lost.length,
      title: lost.length ? `第 ${lost.join('、')} 列的蛋被叼走了` : '守住了！七颗蛋都在',
      detail: lost.includes(s.dragon) ? '滑到蛋前也挡不住鸦爪' : lost.length ? '鸦爪落到巢沿前，要用火线赶走它。' : '八只乌鸦全飞出了火山口。',
      score: 8 - s.crows.length,
      chain: { label: '一口最多赶走', value: s.best, unit: '只' },
    };
  },
};
