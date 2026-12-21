import type { Rules, Ending } from '../../../../game';

export type Treasure = 'cup' | 'ruby' | 'sapphire' | 'crown';
export const loot = {
  cup: { name: '金杯', weight: 1, points: 4 },
  ruby: { name: '红宝石', weight: 1, points: 2 },
  sapphire: { name: '蓝宝石', weight: 1, points: 2 },
  crown: { name: '王冠', weight: 2, points: 10 },
} as const;

const layout: readonly Treasure[] = [
  'cup', 'sapphire', 'ruby',
  'ruby', 'crown', 'cup',
  'sapphire', 'cup', 'ruby',
  'ruby', 'sapphire', 'cup',
  'crown', 'ruby', 'sapphire',
];

export type State = {
  readonly rooms: readonly (Treasure | null)[];
  readonly bag: readonly Treasure[];
  readonly air: number;
  readonly steps: number;
  // Negative indices represent the surface just above each of the three columns.
  readonly position: number;
  readonly bestLift: number;
  readonly last: { from: number; target: number; move: string } | null;
};

function start(seed: number): State {
  const rooms = layout.slice();
  let random = seed >>> 0;
  if (random) {
    for (let i = rooms.length - 1; i > 0; i--) {
      random = (random + 0x6d2b79f5) >>> 0;
      let value = Math.imul(random ^ (random >>> 15), random | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      const j = Math.floor((((value ^ (value >>> 14)) >>> 0) / 4294967296) * (i + 1));
      const temp = rooms[i]!;
      rooms[i] = rooms[j]!;
      rooms[j] = temp;
    }
  }
  return { rooms, bag: [], air: 20, steps: 0, position: -2, bestLift: 0, last: null };
}

export type Contents = {
  counts: Record<Treasure, number>;
  weight: number;
  base: number;
  pairs: number;
  score: number;
};

export function contents(bag: readonly Treasure[]): Contents {
  const counts = { cup: 0, ruby: 0, sapphire: 0, crown: 0 };
  let weight = 0;
  let base = 0;
  for (const item of bag) {
    counts[item]++;
    weight += loot[item].weight;
    base += loot[item].points;
  }
  const pairs = Math.floor(counts.ruby / 2) + Math.floor(counts.sapphire / 2);
  return { counts, weight, base, pairs, score: base + pairs * 8 };
}

export function hull(steps: number) {
  const lost = Math.max(0, Math.floor((steps - 7) / 3));
  return { floors: 5 - lost, remaining: 10 + 3 * lost - steps };
}

// Taking or breaking a plug opens the first room before following existing jets.
export function landing(state: State, target: number): number {
  let room = target === state.position ? target - 3 : target;
  while (room >= 0 && state.rooms[room] === null) room -= 3;
  return room;
}

function outcome(state: State) {
  if (!state.steps) return null;
  if (state.position < 0) return 'surface';
  if (state.position >= hull(state.steps).floors * 3) return 'collapse';
  return state.air === 0 ? 'empty' : null;
}

function moves(state: State): string[] {
  if (outcome(state)) return [];
  if (!state.steps) return ['swim-0', 'swim-1', 'swim-2'];
  const { position, air, rooms } = state;
  const { weight } = contents(state.bag);
  const options = ['smash'];
  if (weight + loot[rooms[position]!].weight <= 6) options.push('take');
  if (position % 3 > 0) options.push(`swim-${position - 1}`);
  if (position % 3 < 2) options.push(`swim-${position + 1}`);
  if (position + 3 < hull(state.steps).floors * 3) options.push(`swim-${position + 3}`);
  if (air >= 1 + weight) options.push(position < 3 ? 'rise' : `swim-${position - 3}`);
  return options;
}

export function airCost(state: State, target: number) {
  return target === state.position - 3 ? 1 + contents(state.bag).weight : 1;
}

function apply(state: State, move: string): State {
  if (!moves(state).includes(move)) return state;
  const from = state.position;
  const target = move === 'rise' ? from - 3 : move.startsWith('swim-') ? Number(move.slice(5)) : from;
  const position = landing(state, target);
  const cost = airCost(state, target);
  let rooms = state.rooms;
  let bag = state.bag;
  if (target === from) {
    if (move === 'take') bag = [...bag, rooms[from]!];
    const opened = rooms.slice();
    opened[from] = null;
    rooms = opened;
  }
  return {
    rooms, bag, position, air: state.air - cost, steps: state.steps + 1,
    bestLift: Math.max(state.bestLift, (target - position) / 3), last: { from, target, move },
  };
}

function end(state: State): Ending | null {
  const result = outcome(state);
  if (!result) return null;
  const { score, base, counts, pairs } = contents(state.bag);
  const won = result === 'surface' && score >= 20;
  const title = result === 'collapse' ? '被坍塌的船舱困住了' : result === 'empty' ? '氧气耗尽'
    : !won ? '出水时宝物不足' : score >= 38 ? '金章 · 满载而归' : score >= 30 ? '银章 · 寻宝成功' : '寻宝成功';
  const reason = result === 'collapse' ? `第${state.steps}步，所在的第${Math.floor(state.position / 3) + 1}层坍塌。`
    : result === 'empty' ? '氧气用尽时仍在水下。'
    : won ? `${state.steps}步出水，剩氧${state.air}。` : `已出水，离20分还差${20 - score}分。`;
  const list = (Object.keys(counts) as Treasure[]).filter(item => counts[item])
    .map(item => `${loot[item].name}×${counts[item]}`).join('、');
  return {
    won, score, title,
    detail: `${reason}${list || '背包空空'}，宝物${base}分，同色配对${pairs}组加${8 * pairs}分。`,
    chain: { label: '最长喷流', value: state.bestLift, unit: '层' },
  };
}

export const rules: Rules<State> = { start, moves, apply, end };
