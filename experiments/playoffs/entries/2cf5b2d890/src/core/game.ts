import type { Ending, Rules } from '../../../../game';

const relics = ['harp', 'crown', 'bell'] as const;
export type Relic = typeof relics[number];
export const names: Record<Relic, string> = { harp: '竖琴', crown: '王冠', bell: '金钟' };

export type Swing = {
  kind: 'swing';
  id: 'dive' | 'rise' | 'left' | 'right';
  ring: number;
  x: number;
  y: number;
};
export type Choice = Swing | { kind: 'take'; id: `take-${Relic}`; relic: Relic };
export type State = {
  x: number;
  y: number;
  oxygen: number;
  pins: readonly number[];
  floor: readonly Relic[];
  bag: readonly Relic[];
  last: Choice | null;
};

function start(seed: number): State {
  const pins = Array.from({ length: 16 }, (_, i): number => i < 8 ? 1 : 2);
  if (seed !== 0) {
    const k = (seed - 1) % 4;
    pins[k + 12] = 1;
    pins[k + 4] = 2;
  }
  const floor = relics.map((_, i) => relics[(i + 3 - seed % 3) % 3]!);
  return { x: 2, y: 0, oxygen: 13, pins, floor, bag: [], last: null };
}

export function choices(s: State): Choice[] {
  const { x, y, oxygen, pins, floor, bag } = s;
  if (oxygen === 0 || (y === 0 && s.last)) return [];
  const result: Choice[] = [];
  const i = 4 * y + x;
  if (x > 0 && y < 4 && pins[i - 1]) result.push({ kind: 'swing', id: 'dive', ring: i - 1, x, y: y + 1 });
  if (x < 4 && y > 0 && pins[i - 4]) result.push({ kind: 'swing', id: 'rise', ring: i - 4, x, y: y - 1 });
  if (x > 0 && y > 0 && pins[i - 5]) result.push({ kind: 'swing', id: 'left', ring: i - 5, x: x - 1, y });
  if (x < 4 && y > 0 && y < 4 && pins[i]) result.push({ kind: 'swing', id: 'right', ring: i, x: x + 1, y });
  const relic = floor[x - 1];
  if (y === 4 && relic && !bag.includes(relic)) result.push({ kind: 'take', id: `take-${relic}`, relic });
  return result;
}

export function advance(s: State, last: Choice): State {
  const oxygen = s.oxygen - 1;
  if (last.kind === 'take') return { ...s, oxygen, last, bag: [...s.bag, last.relic] };
  const pins = s.pins.slice();
  pins[last.ring] = pins[last.ring]! - 1;
  return { ...s, oxygen, last, pins, x: last.x, y: last.y };
}

function end(s: State): Ending | null {
  if (!s.last) return null;
  const won = s.oxygen > 0 && s.y === 0 && s.bag.length > 0;
  let title: string;
  if (!s.oxygen) title = s.y === 0 ? '出水一刻，氧气耗尽' : '氧气耗尽';
  else if (!s.y) title = won ? '携宝浮出水面' : '空手浮出水面';
  else if (!choices(s).length) title = '船肋断尽，无处借力';
  else return null;
  const score = won ? s.bag.length : 0;
  const loot = won ? `带回${s.bag.map(t => names[t]).join('、')}` : '宝物全部失落，带回 0 件';
  return {
    won, title, score, detail: `${loot} · ${13 - s.oxygen} 步 · 余氧 ${s.oxygen}`,
    chain: { label: '单潜带回', value: score, unit: '件' },
  };
}

export const rules: Rules<State> = {
  openingPeriod: 12, // Four pin columns × three rotations of the treasure.
  start, end,
  moves: s => choices(s).map(c => c.id),
  apply(s, move) {
    const c = choices(s).find(option => option.id === move);
    return c ? advance(s, c) : s;
  },
};
