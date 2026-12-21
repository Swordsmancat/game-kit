import type { Ending, Rules } from '../../../../game';

export type State = {
  chart: number;
  tip: number;
  previous: number;
  woven: number;
  steps: number;
  bells: number;
  rang: boolean;
};

type Link = { to: number; bit: number; move: string };
export const stepLimit = 40;

function chart(name: string, bells: number[], route: number[]) {
  const stars = [...new Set(route)].sort((a, b) => a - b);
  const exits = new Map<number, Link[]>();
  for (const star of stars) exits.set(star, []);
  const tracks = route.slice(1).map((b, i) => {
    const a = route[i]!;
    const bit = 1 << i;
    exits.get(a)!.push({ to: b, bit, move: `s${b}` });
    exits.get(b)!.push({ to: a, bit, move: `s${a}` });
    return { a, b, bit };
  });
  for (const links of exits.values()) links.sort((a, b) => a.to - b.to);
  return { name, bells, stars, exits, tracks, start: route[0]!, finish: route[route.length - 1]! };
}

export const charts = [
  chart('月蝶', [11, 65, 71], [42, 21, 11, 13, 23, 14, 25, 44, 65, 74, 63, 73, 71, 61, 42, 23, 44, 63, 42, 44]),
  chart('逐风帆', [13, 73, 25], [34, 33, 13, 41, 33, 53, 41, 73, 53, 54, 74, 65, 25, 14, 34, 54]),
  chart('星海鱼', [71, 41, 45], [13, 32, 52, 63, 71, 75, 63, 54, 34, 13, 23, 32, 41, 52, 54, 45, 34, 32]),
];

function available(state: State, link: Link) {
  return !(state.woven & link.bit) && charts[state.chart]!.bells.indexOf(link.to) <= state.bells;
}

function end(state: State): Ending | null {
  const sky = charts[state.chart]!;
  const remaining = sky.tracks.length - state.steps;
  if (!remaining && state.bells === sky.bells.length && state.tip === sky.finish) {
    return { won: true, title: `「${sky.name}」绽放了`, detail: `三铃齐鸣，你用一根金线织完了 ${state.steps} 条星轨。` };
  }
  if (state.steps >= stepLimit) {
    return { won: false, title: '星线用尽了', detail: `已走完 ${stepLimit} 步，还有 ${remaining} 条星轨未织。` };
  }
  const links = sky.exits.get(state.tip)!;
  if (links.some(link => available(state, link))) return null;
  const locked = links.some(link => !(state.woven & link.bit));
  return {
    won: false, title: '线头打结了',
    detail: locked ? `前方的梦铃还锁着。先去唤醒第${'一二三'[state.bells]}铃，再走这条路。`
      : `这里已没有新星轨，还有 ${remaining} 条未织。试着把这条路留到后面。`,
  };
}

export const rules: Rules<State> = {
  openingPeriod: charts.length,
  start(seed) {
    const chart = seed % charts.length;
    const tip = charts[chart]!.start;
    return { chart, tip, previous: tip, steps: 0, woven: 0, bells: 0, rang: false };
  },
  moves(state) {
    if (state.steps >= stepLimit) return [];
    return charts[state.chart]!.exits.get(state.tip)!.filter(link => available(state, link)).map(link => link.move);
  },
  apply(state, move) {
    const sky = charts[state.chart]!;
    const link = sky.exits.get(state.tip)!.find(edge => edge.move === move);
    if (!link || !available(state, link) || state.steps >= stepLimit) return state;
    const rang = sky.bells[state.bells] === link.to;
    return {
      chart: state.chart, tip: link.to, previous: state.tip, woven: state.woven | link.bit,
      steps: state.steps + 1, bells: state.bells + Number(rang), rang,
    };
  },
  end,
};
