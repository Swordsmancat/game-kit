import type { Analysis } from '../../../../game';
import { cells, goal, maskOf, moveId, neighbors, place, population } from './game';
import type { State } from './game';

export function family(move: string): string {
  return move.slice(0, move.lastIndexOf('-'));
}

// At dawn only three nests are free. A tail can cover at most three
// other heads, and the only two four-neighbor nests touch each other.
// Enumerate viable sets of three blankets once, independently of the queue.
function blanketPlans() {
  const rabbits = (1 << 1) | (1 << 9);
  const edges = [];
  for (const tail of cells) {
    if (rabbits & (1 << tail)) continue;
    for (const owner of cells) {
      const root = 1 << owner;
      if ((root & rabbits) || !(neighbors[tail]! & root)) continue;
      edges.push({ owner, tail, footprint: root | (1 << tail), covers: neighbors[tail]! & ~root });
    }
  }
  const plans = [];
  for (const [i, a] of edges.entries()) {
    for (let j = i + 1; j < edges.length; j++) {
      const b = edges[j]!;
      if (a.footprint & b.footprint) continue;
      for (let k = j + 1; k < edges.length; k++) {
        const c = edges[k]!;
        if ((a.footprint | b.footprint) & c.footprint) continue;
        const blankets = (1 << a.tail) | (1 << b.tail) | (1 << c.tail);
        if (population((a.covers | b.covers | c.covers) & ~blankets) >= goal) {
          plans.push({ blankets, pairs: [a, b, c] });
        }
      }
    }
  }
  return plans;
}
const plans = blanketPlans();

function potential(s: State, planning = false): number {
  if (s.heads.length === 9) return s.count / goal;
  if (s.heads.length === 2) return 0;
  const heads = maskOf(s.heads);
  const tails = maskOf(s.tails);
  const remaining = 9 - s.heads.length - Number(s.guests.indexOf('rabbit', s.heads.length) >= 0);
  let secured = -1;
  let ready = 0;
  let options = 0;
  nextPlan: for (const plan of plans) {
    // A tail sitting in a final blanket nest cannot change owners
    // without permanently blocking that nest with a head.
    if (heads & plan.blankets) continue;
    let kept = 0;
    let forced = 0;
    let needed = 0;
    for (const pair of plan.pairs) {
      const i = s.heads.indexOf(pair.owner);
      if (tails & (1 << pair.tail)) {
        if (i < 0 || s.tails[i] !== pair.tail) continue nextPlan;
        kept++;
      } else if (i < 0) {
        needed++;
        // With just one free neighbor, any long-tailed guest will fit.
        if ((neighbors[pair.owner]! & ~(heads | tails)) === (1 << pair.tail)) forced++;
      } else if (s.tails[i] === -1) continue nextPlan;
    }
    if (needed > remaining) continue;
    options++;
    if (kept > secured || (kept === secured && forced > ready)) {
      secured = kept;
      ready = forced;
    }
  }
  const asleep = Math.min(1, s.count / goal);
  const commitment = (s.heads.length - 2) / 7;
  if (!options) return planning ? asleep : asleep * (0.18 + 0.42 * commitment);
  if (planning) return 2 + 8 * secured + 2 * ready + asleep + Math.min(1, options / 10);
  return 0.36 * asleep + 0.38 * secured / 3 + 0.2 * commitment + 0.06 * ready / 3;
}

function strategy(s: State): string | null {
  if (s.heads.length === 9) return null;
  let choice = -1;
  let best = -Infinity;
  const taken = maskOf(s.heads);
  for (const cell of cells) {
    if (taken & (1 << cell)) continue;
    const score = potential(place(s, cell), true);
    if (score > best) {
      best = score;
      choice = cell;
    }
  }
  return moveId(s, choice);
}

function synergy(s: State): boolean {
  if (!s.dozed) return false;
  for (let i = 0; i < s.tails.length; i++) {
    const tail = s.tails[i]!;
    if (tail < 0) continue;
    let tucked = 0;
    for (let j = 0; j < s.heads.length; j++) {
      if (i === j || !(s.dozed & (1 << j))) continue;
      if ((neighbors[tail]! & (1 << s.heads[j]!)) && (i === s.bumped || ++tucked >= 2)) return true;
    }
  }
  return false;
}

function anomaly(s: State): string | null {
  const n = s.heads.length;
  if (n < 2 || n > 9 || s.tails.length !== n || s.guests.length !== 9) return '入住人数异常';
  if (s.heads[0] !== 1 || s.heads[1] !== 9 || s.guests[0] !== 'rabbit' || s.guests[1] !== 'rabbit' ||
    s.guests[2] !== 'fox') return '开门时的住客异常';
  let occupied = 0;
  let blankets = 0;
  for (let i = 0; i < n; i++) {
    const head = s.heads[i]!;
    const tail = s.tails[i]!;
    if (!cells.includes(head) || (occupied & (1 << head))) return '窝位重叠或越界';
    occupied |= 1 << head;
    if (tail === -1) continue;
    if (s.guests[i] === 'rabbit' || !cells.includes(tail) || !(neighbors[head]! & (1 << tail))) return '尾巴归属异常';
    if (occupied & (1 << tail)) return '尾巴重叠';
    occupied |= 1 << tail;
    blankets |= neighbors[tail]! & ~(1 << head);
  }
  let asleep = 0;
  for (let i = 0; i < n; i++) if (blankets & (1 << s.heads[i]!)) asleep |= 1 << i;
  if (s.sleeping !== asleep || s.count !== population(asleep)) return '安睡人数不符';
  if ((s.dozed & ~asleep) || (s.woke & asleep) || (s.woke >>> (n - 1)) || population(s.dozed) > s.best) return '睡醒变化异常';
  return null;
}

export const analysis: Analysis<State> = {
  progress: s => potential(s),
  strategy,
  redraw: s => s,
  pacing(s) {
    const elapsed = (s.heads.length - 2) / 7;
    const shortage = Math.max(0, goal - s.count) / goal;
    return { pressure: elapsed * (0.6 + 0.4 * shortage), output: population(s.dozed), synergyTriggered: synergy(s) };
  },
  anomaly,
};
