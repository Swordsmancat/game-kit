import type { Ending, Rules } from '../../../../game';
import { advance, available, blocked, count, entering, gates, many, needed, options, type Action } from './river';

export type State = {
  water: number;
  beats: number;
  last: Action | null;
  incoming: number;
  chain: number;
  best: number;
};

function pair(front: number, back: number) {
  return (1 << (front - 1)) | (1 << (back - 1));
}
const openings = [
  [pair(1, 5), pair(2, 5), pair(1, 2)],
  [pair(2, 5), pair(2, 4), pair(2, 3)],
  [pair(2, 4), pair(1, 3), pair(1, 5)],
  [pair(3, 5), pair(3, 4), pair(3, 5)],
] as const;

export const landed = (s: State) => 6 - count(s.water) - (many(s.incoming) ? count(s.incoming) : 0);
export const delivered = (s: State) => s.incoming !== 0 && !many(s.incoming);

export function result(s: State) {
  if (many(s.incoming)) return 'crash';
  if (!s.water) return 'win';
  if (!s.beats) return 'expired';
  if ((s.water & gates) === gates) return 'jam';
  const cost = needed(s.water);
  if (cost === blocked) return 'blocked';
  if (cost > s.beats) return 'short';
  return null;
}

export function title(s: State): string {
  switch (result(s)) {
    case 'win': return '六灯到岸';
    case 'crash': return '同拍入洞，花灯相撞';
    case 'expired': return `八拍已尽，还差 ${6 - landed(s)} 盏`;
    case 'jam': return '三灯堵桥，只能停一巷';
    case 'short': return `还需 ${needed(s.water)} 拍，只余 ${s.beats} 拍`;
    case 'blocked': return '水道已堵，余灯无法错开';
    case null: return '八拍送六灯，一拍过一盏';
  }
}

function end(s: State): Ending | null {
  const reason = result(s);
  if (!reason) return null;
  const tips = {
    win: `用 ${8 - s.beats} 拍让六朵花灯依次穿过了桥洞。`,
    crash: '两道红线在洞口交叉时，点其中一巷的竹排让它等一拍。',
    jam: '在三盏灯齐到第一标之前，先停一巷错开灯位。',
    expired: '空拍也会耗去一拍，尽量让每拍都有灯到岸。',
    short: '留意最远的灯和同排金痕，给错开灯位留出拍数。',
    blocked: '三巷余灯已无法错开，试着更早拆开同排的灯。',
  };
  return {
    won: reason === 'win', title: title(s), detail: tips[reason], score: landed(s),
    chain: { label: '连续过桥', value: s.best, unit: '盏' },
  };
}

export const rules: Rules<State> = {
  openingPeriod: 7,
  start(seed) {
    const index = ((seed % 7) + 7) % 7;
    const [left, middle, right] = openings[index % 4]!;
    const water = index < 4 ? left | (middle << 5) | (right << 10)
      : right | (middle << 5) | (left << 10);
    return { water, beats: 8, last: null, incoming: 0, chain: 0, best: 0 };
  },
  moves(s) {
    return result(s) ? [] : options.filter(move => available(s.water, move));
  },
  apply(s, id) {
    const move = options.find(option => option === id);
    if (!move || !available(s.water, move) || result(s)) return s;
    const incoming = entering(s.water, move);
    const chain = incoming && !many(incoming) ? s.chain + 1 : 0;
    return {
      water: advance(s.water, move), beats: s.beats - 1, last: move, incoming,
      chain, best: Math.max(s.best, chain),
    };
  },
  end,
};
