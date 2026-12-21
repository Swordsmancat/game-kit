export const ring = 0;
export const budget = 24;
export const segments = 20;
const all = (1 << segments) - 1;

export type State = {
  layout: number;
  trail: readonly number[];
  left: number;
  mask: number;
  blocked: number;
  retreats: number;
  removed: number | null;
};

type Link = { to: number; bit: number; move: string };

function makeBoard(layout: number) {
  const roots = [4, layout & 1 ? 2 : 4, layout & 2 ? 1 : 5, 5];
  const edges: [number, number][] = [];
  for (const mid of [ring, 3, 4, 5]) edges.push([mid, 1], [mid, 2]);
  roots.forEach((root, i) => {
    const inner = 6 + 2*i, outer = inner + 1;
    edges.push([root, inner], [inner, outer], [outer, root]);
  });
  const links = Array.from({length: 14}, (): Link[] => []);
  const incident = Array<number>(14).fill(0);
  const between = Array.from({length: 14}, () => Array<number>(14).fill(0));
  edges.forEach(([a,b], i) => {
    const bit = 1 << i;
    links[a]!.push({to: b, bit, move: `sew-${b}`});
    links[b]!.push({to: a, bit, move: `sew-${a}`});
    incident[a] = incident[a]! | bit;
    incident[b] = incident[b]! | bit;
    between[a]![b] = between[b]![a] = bit;
  });
  const neighbors = edges.map(([a,b]) => incident[a]! | incident[b]!);
  return { roots, edges, links, incident, between, neighbors };
}

export const boards = [0,1,2,3].map(makeBoard);
export type Board = typeof boards[number];

export function closed(mask: number, wing: number) {
  return ((mask >> (8 + wing*3)) & 7) === 7;
}

export function missing(s: State) {
  return segments + 1 - s.trail.length;
}

export function need(s: State) {
  return missing(s) + 2*s.retreats;
}

export function done(s: State) {
  return s.left < need(s) || missing(s) === 0 && s.trail[s.trail.length - 1] === ring;
}

// Flood only unfinished edges. A star with no loose ends needs no visit.
export function isolated(board: Board, mask: number, here: number) {
  let unseen = all ^ mask;
  let pending = board.incident[here]! & unseen;
  unseen ^= pending;
  while (pending && unseen) {
    const next = pending & -pending;
    const more = board.neighbors[31 - Math.clz32(next)]! & unseen;
    pending = (pending ^ next) | more;
    unseen ^= more;
  }
  return unseen;
}

export function measure(board: Board, trail: readonly number[], mask: number) {
  let i = trail.length - 1;
  const blocked = isolated(board, mask, trail[i]!);
  if (blocked === 0) return { blocked, retreats: 0 };
  // Removing a suffix restores parity automatically. The first connected
  // remainder admits an Euler trail to the ring, so this bound is tight.
  do {
    mask ^= board.between[trail[i]!]![trail[i - 1]!]!;
    i--;
  } while (isolated(board, mask, trail[i]!));
  return { blocked, retreats: trail.length - 1 - i };
}

export function undoMove(s: State) {
  return `undo-${s.trail[s.trail.length - 2]}`;
}

export function previousMask(s: State) {
  const i = s.trail.length - 1;
  const from = s.removed ?? s.trail[i - 1];
  return from === undefined ? s.mask : s.mask ^ boards[s.layout]!.between[from]![s.trail[i]!]!;
}
