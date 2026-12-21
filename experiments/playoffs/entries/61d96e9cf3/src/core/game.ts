import type { Rules, Ending } from '../../../../game';

export type Guest = 'rabbit' | 'squirrel' | 'fox' | 'marten';
export const direction = { rabbit: -1, squirrel: 2, fox: 1, marten: 3 } as const;
export const goal = 6;
export const cells = Array.from({ length: 12 }, (_, i) => i);
const around = cells.map(i => [i >= 4 ? i - 4 : -1, i % 4 < 3 ? i + 1 : -1,
  i < 8 ? i + 4 : -1, i % 4 ? i - 1 : -1]);
export const neighbors = around.map(row => row.reduce((mask, cell) => cell < 0 ? mask : mask | (1 << cell), 0));

export type State = {
  readonly guests: readonly Guest[];
  // Guest indices stay fixed throughout the night. -1 means no tail.
  readonly heads: readonly number[];
  readonly tails: readonly number[];
  readonly sleeping: number;
  readonly count: number;
  readonly dozed: number;
  readonly woke: number;
  readonly best: number;
  readonly bumped: number;
  readonly bumps: number;
};

// Rank 68 is squirrel, marten, rabbit, fox, squirrel, marten.
function lineup(seed: number): Guest[] {
  const alphabet: Guest[] = ['rabbit', 'squirrel', 'fox', 'marten'];
  const left = [1, 2, 1, 2];
  const guests: Guest[] = ['rabbit', 'rabbit', 'fox'];
  let rank = (68 + 37 * seed) % 180;
  let permutations = 180;
  for (let n = 6; n > 0; n--) {
    for (let i = 0; i < alphabet.length; i++) {
      const size = permutations * left[i]! / n;
      if (rank < size) {
        guests.push(alphabet[i]!);
        left[i] = left[i]! - 1;
        permutations = size;
        break;
      }
      rank -= size;
    }
  }
  return guests;
}

export function maskOf(positions: readonly number[]): number {
  let mask = 0;
  for (const cell of positions) if (cell >= 0) mask |= 1 << cell;
  return mask;
}

export function population(mask: number): number {
  let n = 0;
  for (; mask; mask &= mask - 1) n++;
  return n;
}

function stretch(head: number, start: number, taken: number): number {
  const row = around[head]!;
  for (let i = 0; i < 4; i++) {
    const target = row[(start + i) & 3]!;
    if (target !== -1 && !(taken & (1 << target))) return target;
  }
  return -1;
}

export function place(s: State, cell: number): State {
  const heads = [...s.heads, cell];
  const tails = s.tails.slice();
  const bumped = tails.indexOf(cell);
  let taken = maskOf(heads) | maskOf(tails);
  if (bumped >= 0) {
    const owner = heads[bumped]!;
    const next = stretch(owner, around[owner]!.indexOf(cell) + 1, taken);
    tails[bumped] = next;
    if (next >= 0) taken |= 1 << next;
  }
  const start = direction[s.guests[s.heads.length]!];
  tails.push(start < 0 ? -1 : stretch(cell, start, taken));
  const blankets = maskOf(tails);
  let sleeping = 0;
  for (let i = 0; i < heads.length; i++) {
    const near = neighbors[heads[i]!]! & blankets;
    if (near && (tails[i] === -1 || near !== (1 << tails[i]!))) sleeping |= 1 << i;
  }
  const dozed = sleeping & ~s.sleeping;
  return {
    guests: s.guests, heads, tails, sleeping, count: population(sleeping), dozed,
    woke: s.sleeping & ~sleeping, best: Math.max(s.best, population(dozed)),
    bumped, bumps: s.bumps + Number(bumped >= 0),
  };
}

export function moveId(s: State, cell: number): string {
  return `${s.guests[s.heads.length]}-${s.tails.includes(cell) ? 'shift' : 'nest'}-${cell}`;
}

function end(s: State): Ending | null {
  if (s.heads.length < s.guests.length) return null;
  const won = s.count >= goal;
  return {
    won, title: won ? '好梦满树' : `还差 ${goal - s.count} 位睡着`,
    detail: `安睡 ${s.count}/9 · ${won ? '尾巴借得好，整棵树都暖了' : '醒着的客人身旁没有别人的尾巴'}`,
    score: s.count, chain: { label: '一次哄睡', value: s.best, unit: '位' },
  };
}

export const rules: Rules<State> = {
  openingPeriod: 180,
  start(seed) {
    return { guests: lineup(seed), heads: [1, 9], tails: [-1, -1], sleeping: 0, count: 0,
      dozed: 0, woke: 0, best: 0, bumped: -1, bumps: 0 };
  },
  moves(s) {
    if (s.heads.length === s.guests.length) return [];
    const taken = maskOf(s.heads);
    return cells.filter(cell => !(taken & (1 << cell))).map(cell => moveId(s, cell));
  },
  apply(s, move) {
    const cell = Number(move.slice(move.lastIndexOf('-') + 1));
    if (s.heads.length === s.guests.length || !cells.includes(cell) || s.heads.includes(cell) || move !== moveId(s, cell)) return s;
    return place(s, cell);
  },
  end,
};
