import type { Rules } from '../../../../game';

export type Bread = '星' | '卷' | '兔';
export const recipe = {
  星: { name: '蜜星酥', beats: 1 },
  卷: { name: '桂花卷', beats: 2 },
  兔: { name: '玉兔包', beats: 3 },
} as const;
export const orders: readonly Bread[] = ['星', '卷', '星', '兔', '星', '兔', '卷', '卷', '星', '兔', '卷', '兔'];
export const baskets = ['a', 'b', 'c', 'd'] as const;
export const fullMoon = 14;
const nights = [
  { name: '赏月夜', stacks: ['星兔兔', '卷星星', '兔卷卷', '星卷兔'] },
  { name: '桂雨夜', stacks: ['星星卷', '卷兔卷', '兔星兔', '星兔卷'] },
  { name: '流萤夜', stacks: ['星兔星', '卷兔星', '兔卷兔', '星卷卷'] },
];

export type Loaf = { bread: Bread; due: number; shelf: number };
export type State = {
  night: string;
  stacks: readonly string[];
  oven: readonly Loaf[];
  beat: number;
  served: number;
  wrong: Loaf | null;
  last: { basket: number; placed: Loaf; delivered: readonly Loaf[] } | null;
};

export function top(state: State, basket: number): Bread | undefined {
  return state.stacks[basket]?.[0] as Bread | undefined;
}

function available(state: State, i: number) {
  const bread = top(state, i);
  return !!bread && !state.oven.some(loaf => loaf.due === state.beat + recipe[bread].beats);
}

function apply(state: State, move: string): State {
  const basket = baskets.findIndex(id => id === move);
  const bread = top(state, basket);
  if (state.wrong || !bread || !available(state, basket)) return state;

  const stacks = state.stacks.slice();
  stacks[basket] = stacks[basket]!.slice(1);
  let shelf = 0;
  while (state.oven.some(loaf => loaf.shelf === shelf)) shelf++;
  const placed = { bread, shelf, due: state.beat + recipe[bread].beats };
  const oven = [...state.oven, placed];
  const delivered: Loaf[] = [];
  let wrong: Loaf | null = null;
  let { served, beat } = state;
  // The last insertion starts the automatic bake, including empty beats.
  const until = beat + 1 === orders.length ? fullMoon : beat + 1;
  while (beat < until) {
    beat++;
    const ready = oven.findIndex(loaf => loaf.due === beat);
    if (ready < 0) continue;
    const loaf = oven.splice(ready, 1)[0]!;
    if (loaf.bread !== orders[served]) {
      wrong = loaf;
      break;
    }
    delivered.push(loaf);
    served++;
  }
  return { night: state.night, stacks, oven, beat, served, wrong, last: { basket, placed, delivered } };
}

export const rules: Rules<State> = {
  openingPeriod: nights.length,
  start(seed) {
    const { name, stacks } = nights[seed % nights.length]!;
    return { night: name, stacks, oven: [], beat: 0, served: 0, wrong: null, last: null };
  },
  moves(state) {
    return state.wrong ? [] : baskets.filter((_, i) => available(state, i));
  },
  apply,
  end(state) {
    const { served, wrong, beat } = state;
    if (wrong) return {
      won: false, score: served, title: '这份送错了',
      detail: `第 ${beat} 拍，客人想要${recipe[orders[served]!].name}，出炉的是${recipe[wrong.bread].name}。已送对 ${served} 份。`,
    };
    if (beat === fullMoon) return {
      won: true, score: served, title: '月圆，面包也齐了！',
      detail: `${state.night}的 ${served} 位客人都捧到了爱吃的热面包。`,
    };
    if (!baskets.some((_, i) => available(state, i))) return {
      won: false, score: served, title: '同拍撞炉',
      detail: `已送对 ${served} 份。剩下的篮顶面团都会跟炉里的面包同时出炉，每拍只能送出一份。`,
    };
    return null;
  },
};
