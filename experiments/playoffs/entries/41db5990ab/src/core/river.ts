// Each five-bit lane starts with its bridge mark in the low bit.
export const lanes = [0, 1, 2] as const;
export const stops = ['left', 'middle', 'right'] as const;
export type Action = 'flow' | typeof stops[number];
export const options: readonly Action[] = ['flow', ...stops];
export const gate = (lane: number) => 1 << (5 * lane);
export const channel = (water: number, lane: number) => (water >> (5 * lane)) & 31;
export const gates = gate(0) | gate(1) | gate(2);
const held: Record<Action, number> = {
  flow: 0, left: 31, middle: 31 << 5, right: 31 << 10,
};

export function count(bits: number): number {
  let size = 0;
  while (bits) {
    bits &= bits - 1;
    size++;
  }
  return size;
}

export const many = (bits: number) => (bits & (bits - 1)) !== 0;
export const available = (water: number, move: Action) => move === 'flow' || !!(water & held[move]);
export const entering = (water: number, move: Action) => water & gates & ~held[move];
export const advance = (water: number, move: Action) =>
  (water & held[move]) | ((water & ~(held[move] | gates)) >> 1);
export const farthest = (water: number) =>
  32 - Math.clz32(channel(water, 0) | channel(water, 1) | channel(water, 2));

export const blocked = 255;
const costs = new Uint8Array(1 << 15);

// A changing move strictly reduces total distance. Remaining lights and
// the farthest mark are independent lower bounds on completion time.
export function needed(water: number): number {
  if (!water) return 0;
  const known = costs[water];
  if (known) return known;
  const bound = Math.max(farthest(water), count(water));
  let best = blocked;
  for (const move of options) {
    if (!available(water, move) || many(entering(water, move))) continue;
    const next = advance(water, move);
    if (next === water) continue;
    best = Math.min(best, 1 + needed(next));
    if (best === bound) break;
  }
  costs[water] = best;
  return best;
}
