// A1..E5 are junctions. Flowers use the label of their cell's upper-left corner.
export const junction = (x: number, y: number) => 5 * y + x;
export const cell = (x: number, y: number) => 4 * y + x;
export const label = (point: number) => 'ABCDE'[point % 5]! + (1 + Math.floor(point / 5));
export const horizontal = (x: number, y: number) => 4 * y + x;
export const vertical = (x: number, y: number) => 20 + 5 * y + x;

export function count(mask: number): number {
  let n = 0;
  for (; mask; mask &= mask - 1) n++;
  return n;
}

export interface Stroke {
  readonly decision: string;
  readonly ends: number;
  readonly points: number;
  readonly first: number;
  readonly second?: number;
}

function makeStrokes() {
  const short: Stroke[] = [];
  const long: Stroke[] = [];
  for (const across of [true, false]) {
    const edge = across ? horizontal : vertical;
    for (let y = 0; y <= 4; y++) {
      for (let x = 0; x <= 4; x++) {
        const room = 4 - (across ? x : y);
        if (!room) continue;
        const start = junction(x, y);
        const middle = start + (across ? 1 : 5);
        const end = middle + (across ? 1 : 5);
        const first = edge(x, y);
        const points = (1 << start) | (1 << middle);
        short.push({ decision: `${label(start)}-${label(middle)}`, ends: points, points, first });
        if (room >= 2) long.push({
          decision: `${label(start)}-${label(end)}`, ends: (1 << start) | (1 << end),
          points: points | (1 << end), first, second: first + (across ? 1 : 5),
        });
      }
    }
  }
  return short.concat(long);
}

// The first forty entries are single edges in horizontal()/vertical() order.
export const strokes: readonly Stroke[] = makeStrokes();
export const byDecision = new Map(strokes.map(stroke => [stroke.decision, stroke]));

const sides = Array.from({ length: 16 }, (_, index) => {
  const x = index % 4;
  const y = Math.floor(index / 4);
  return [
    { edge: horizontal(x, y), neighbor: y > 0 ? 1 << (index - 4) : 0 },
    { edge: horizontal(x, y + 1), neighbor: y < 3 ? 1 << (index + 4) : 0 },
    { edge: vertical(x, y), neighbor: x > 0 ? 1 << (index - 1) : 0 },
    { edge: vertical(x + 1, y), neighbor: x < 3 ? 1 << (index + 1) : 0 },
  ];
});

export interface Zone {
  readonly cells: number;
  readonly flowers: number;
  readonly leaks: readonly number[];
}

export function inspect(branches: readonly boolean[], flowers: number) {
  const zones: Zone[] = [];
  let remaining = 0xffff;
  let fruit = 0;
  let buds = 0;
  let enclosed = 0;
  while (remaining) {
    let frontier = remaining & -remaining;
    let cells = 0;
    const leaks: number[] = [];
    while (frontier) {
      const bit = frontier & -frontier;
      frontier ^= bit;
      cells |= bit;
      for (const { edge, neighbor } of sides[31 - Math.clz32(bit)]!) {
        if (branches[edge]) continue;
        if (!neighbor) leaks.push(edge);
        else frontier |= neighbor & ~cells;
      }
    }
    remaining &= ~cells;
    const blooms = cells & flowers;
    zones.push({ cells, flowers: blooms, leaks });
    if (!blooms || leaks.length) continue;
    enclosed++;
    if (blooms & (blooms - 1)) continue;
    fruit |= blooms;
    // A twig with the same region on both sides is not part of its perimeter.
    for (let mask = cells; mask; mask &= mask - 1) {
      for (const { edge, neighbor } of sides[31 - Math.clz32(mask)]!) {
        if (!(neighbor & cells)) buds |= strokes[edge]!.points;
      }
    }
  }
  return { zones, fruit, buds, enclosed };
}
