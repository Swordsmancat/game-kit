import type { Rules, Ending } from '../../../../game';

export type Guest = '鸮' | '熊' | '兔' | '鼠';
export type Beds = readonly (readonly number[])[];
export type State = {
  guests: readonly Guest[];
  beds: Beds;
  waiting: readonly number[];
  cones: number;
  dawn: boolean;
  previous: Beds | null;
  last: string;
  firstTrouble: boolean;
  explained: boolean;
};

function queue(seed: number): Guest[] {
  if (!seed) return ['鸮','鸮','鼠','熊','兔','兔','鼠','熊','鼠','兔','熊','鸮'];
  function pick(n: number) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return Math.floor((seed >>> 0) * n / 4294967296);
  }
  // Undo two rotations and twelve arrivals from a perfect hotel. Either
  // waiting slot can be the one that was just replenished in reverse.
  const floors = Array.from({length: 3}, () => {
    const row: Guest[] = ['鸮','熊','兔','鼠'];
    return pick(2) ? row : row.reverse();
  });
  for (let i = 0; i < 2; i++) {
    const row = floors[pick(3)]!;
    if (pick(2)) row.push(row.shift()!);
    else row.unshift(row.pop()!);
  }
  const result: Guest[] = [];
  while (floors.length) {
    const f = pick(floors.length);
    const row = floors[f]!;
    result.splice(pick(Math.min(2, result.length + 1)), 0, pick(2) ? row.pop()! : row.shift()!);
    if (!row.length) floors.splice(f, 1);
  }
  return result;
}

export function moods(guests: readonly Guest[], beds: Beds) {
  const happy: boolean[] = [];
  const bear = (y: number, x: number) => guests[beds[y]?.[x] ?? -1] === '熊';
  beds.forEach((row, y) => row.forEach((id, x) => {
    const kind = guests[id];
    if (kind === '鸮') happy[id] = x === 0 || x === 3;
    else if (kind === '熊') happy[id] = x > 0 && x + 1 < row.length;
    else {
      const hears = bear(y, x-1) || bear(y, x+1) || bear(y-1, x) || bear(y+1, x);
      happy[id] = kind === '兔' ? hears : !hears;
    }
  }));
  return happy;
}

export function arrange(s: State, floor: number, left: boolean, slot: number): Beds {
  const beds = s.beds.slice();
  const row = beds[floor]!.slice();
  if (s.waiting.length) {
    if (left) row.unshift(s.waiting[slot]!);
    else row.push(s.waiting[slot]!);
  } else if (left) row.push(row.shift()!);
  else row.unshift(row.pop()!);
  beds[floor] = row;
  return beds;
}

function end(s: State): Ending | null {
  if (!s.dawn) return null;
  const happy = moods(s.guests, s.beds);
  const score = happy.filter(Boolean).length;
  const unhappy = s.beds.flat().filter(i => !happy[i]);
  function reason() {
    const kinds = [...new Set(unhappy.map(i => s.guests[i]))].join('、');
    return `${kinds}没睡好，还差 ${11-score} 位开心旅客。`;
  }
  return {
    score, won: score >= 11,
    title: score === 12 ? '金叶旅店' : score === 11 ? '好梦满屋' : '天亮了，还有客人醒着',
    detail: `清晨，${score} / 12 位旅客开心。` + (score === 12 ? '全员一夜好梦，获得金叶！' : score === 11 ? '达到 11 位，旅店顺利过关！' : reason()),
    chain: { label: '好梦', value: score, unit: '位' },
  };
}

export const rules: Rules<State> = {
  start(seed) {
    return { guests: queue(seed), beds: [[], [], []], waiting: Array.from({length: 12}, (_, i) => i),
      cones: 0, dawn: false, previous: null, last: '', firstTrouble: false, explained: false };
  },
  moves(s) {
    if (s.dawn) return [];
    const moves: string[] = [];
    s.beds.forEach((row, y) => {
      if (s.waiting.length && row.length === 4) return;
      for (const side of ['l', 'r']) {
        if (!s.waiting.length) moves.push(`${side}${y}`);
        else for (let slot = 0; slot < Math.min(2, s.waiting.length); slot++) moves.push(`${side}${y}${slot}`);
      }
    });
    if (!s.waiting.length) moves.push('bell');
    return moves;
  },
  apply(s, move) {
    if (move === 'bell') return { ...s, dawn: true, last: move, previous: null, firstTrouble: false };
    const slot = Number(move[2] ?? 0);
    const beds = arrange(s, Number(move[1]), move[0] === 'l', slot);
    const waiting = s.waiting.slice();
    waiting.splice(slot, 1);
    const cones = !s.waiting.length ? s.cones - 1 : waiting.length ? 0 : 2;
    const firstTrouble = !s.explained && moods(s.guests, beds).includes(false);
    return { ...s, waiting, beds, cones, dawn: !waiting.length && !cones, previous: s.beds,
      last: move, firstTrouble, explained: s.explained || firstTrouble };
  },
  end,
};
