import type { Rules } from '../../../../game';
import { cells, direction, maskOf, moveId, neighbors, population } from '../../../../entries/61d96e9cf3/src/core/game';
import type { Guest, State as Inn } from '../../../../entries/61d96e9cf3/src/core/game';

export type Layout = {
  beds: readonly number[];
  residents: readonly number[];
  guests: readonly Guest[];
  target: number;
};

export type State = Inn & {
  readonly beds: readonly number[];
  readonly target: number;
  readonly startAt: number;
};

// Keep the original four-column coordinates. A tree root is never a free nest,
// including when a tail turns past it in search of the next empty neighbor.
const around = cells.map(i => [i >= 4 ? i - 4 : -1, i % 4 < 3 ? i + 1 : -1,
  i < 8 ? i + 4 : -1, i % 4 ? i - 1 : -1]);

function stretch(head: number, from: number, free: number): number {
  const row = around[head]!;
  for (let j = 0; j < 4; j++) {
    const cell = row[(from + j) & 3]!;
    if (cell >= 0 && (free & (1 << cell))) return cell;
  }
  return -1;
}

export function place(s: State, cell: number): State {
  const heads = [...s.heads, cell];
  const tails = s.tails.slice();
  let free = maskOf(s.beds) & ~(maskOf(heads) | maskOf(tails));
  const bumped = tails.indexOf(cell);
  if (bumped >= 0) {
    const owner = heads[bumped]!;
    const next = stretch(owner, around[owner]!.indexOf(cell) + 1, free);
    tails[bumped] = next;
    if (next >= 0) free &= ~(1 << next);
  }
  const start = direction[s.guests[s.heads.length]!];
  tails.push(start < 0 ? -1 : stretch(cell, start, free));

  const blankets = maskOf(tails);
  let sleeping = 0;
  for (const [i, head] of heads.entries()) {
    const own = tails[i]!;
    const others = own < 0 ? blankets : blankets & ~(1 << own);
    if (neighbors[head]! & others) sleeping |= 1 << i;
  }
  const dozed = sleeping & ~s.sleeping;
  return {
    ...s, heads, tails, sleeping, count: population(sleeping), dozed,
    woke: s.sleeping & ~sleeping, best: Math.max(s.best, population(dozed)),
    bumped, bumps: s.bumps + Number(bumped >= 0),
  };
}

function opening(layout: Layout): State {
  const { beds, residents, guests, target } = layout;
  let s: State = {
    beds, guests, target, startAt: residents.length, heads: [], tails: [],
    count: 0, sleeping: 0, dozed: 0, woke: 0, best: 0, bumped: -1, bumps: 0,
  };
  for (const cell of residents) s = place(s, cell);
  return { ...s, best: 0, dozed: 0, woke: 0, bumped: -1, bumps: 0 };
}

export function makeRules(layout: Layout): Rules<State> {
  return {
    start: () => opening(layout),
    moves(s) {
      if (s.heads.length === s.guests.length) return [];
      return s.beds.filter(i => !s.heads.includes(i)).map(i => moveId(s, i));
    },
    apply(s, move) {
      const cell = Number(move.slice(move.lastIndexOf('-') + 1));
      if (s.heads.length === s.guests.length || !s.beds.includes(cell) ||
          s.heads.includes(cell) || move !== moveId(s, cell)) return s;
      return place(s, cell);
    },
    end(s) {
      if (s.heads.length < s.guests.length) return null;
      const won = s.count >= s.target;
      const lost = population(s.woke);
      const cause = lost ? `最后一挤，有 ${lost} 位身旁的尾巴挪走了。` : '醒着的客人身旁没有别人的尾巴。';
      return {
        won, title: won ? '好梦满树' : `还差 ${s.target - s.count} 位睡着`,
        detail: `天亮时 ${s.count} 位安睡，目标 ${s.target} 位。${won ? '树洞里传来轻轻的鼾声。' : cause}`,
        score: s.count, chain: { label: '一次哄睡', value: s.best, unit: '位' },
      };
    },
  };
}
