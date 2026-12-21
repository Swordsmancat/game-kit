import type { Ending, Rules } from '../../../../game';

export const canals = [
  { name: '初晴', start: '2222', bridges: ['3221', '1313', '2231', '1312', '3121', '2221'] },
  { name: '听雨', start: '3131', bridges: ['3122', '2132', '3212', '1222', '2221', '2212'] },
  { name: '归潮', start: '1331', bridges: ['2132', '1222', '1213', '2131', '1223', '3213'] },
] as const;

export const taps = ['a', 'b', 'c', 'd'] as const;
export const lanes = '甲乙丙丁';
export const interval = 3;
export const distance = canals[0].bridges.length * interval;

export interface State {
  canal: (typeof canals)[number];
  row: number;
  lamps: string;
  from: string;
  tap: number;
}

// Keep the four positions in lane order, including the D → A return channel.
export function drift(lamps: string, tap: number): string {
  const next = (tap + 1) % taps.length;
  let result = '';
  for (let i = 0; i < taps.length; i++) {
    const pos = Number(lamps[i]);
    result += i === tap ? Math.min(3, pos + 1) : i === next ? Math.max(1, pos - 1) : pos;
  }
  return result;
}

export function collision({ row, lamps, canal }: State): boolean {
  return row > 0 && row % interval === 0 && lamps !== canal.bridges[row / interval - 1];
}

export function passed(state: State): number {
  return Math.floor(state.row / interval) - Number(collision(state));
}

function end(state: State): Ending | null {
  const lost = collision(state);
  if (!lost && state.row < distance) return null;
  const count = passed(state);
  const goal = state.canal.bridges[count];
  const hits = goal && Array.from(lanes).filter((_, i) => state.lamps[i] !== goal[i]).join('、');
  return {
    won: !lost,
    title: lost ? '花灯撞墩' : '六桥灯火，花开河口',
    detail: lost
      ? `${state.canal.name} · 第 ${count + 1} 桥，${hits}巷的灯没对准桥洞。碰岸时，另一盏灯仍会移动。`
      : `${state.canal.name} · 四盏莲灯同行 ${distance} 步，点亮了六座石桥的金铃。`,
    score: count,
    chain: { label: '连过', value: count, unit: '座桥' },
  };
}

export const rules: Rules<State> = {
  openingPeriod: canals.length,
  start(seed) {
    const canal = canals[seed % canals.length]!;
    return { canal, row: 0, lamps: canal.start, from: canal.start, tap: -1 };
  },
  moves(state) {
    return state.row === distance || collision(state) ? [] : taps;
  },
  apply(state, move) {
    const tap = taps.findIndex(id => id === move);
    if (tap < 0 || state.row === distance || collision(state)) return state;
    return { canal: state.canal, row: state.row + 1, lamps: drift(state.lamps, tap), from: state.lamps, tap };
  },
  end,
};
