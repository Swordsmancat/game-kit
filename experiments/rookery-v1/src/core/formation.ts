export type Cell = { readonly column: number; readonly row: number };
export type Bird = Cell & { readonly id: string };
export type Wall = { readonly rocks: number; readonly ice: number };
export type Action = {
  readonly kind: 'fly';
  readonly decision: 'straight' | `${'up' | 'down'}-${1 | 2 | 3 | 4}`;
};

// One bit per square, starting at the upper left. Rows are four bits wide.
export const INNER = 0x6666;
const TOP = 0x000f;
const BOTTOM = 0xf000;

export function square(column: number, row: number): number {
  return 1 << ((row - 1) * 4 + column - 1);
}

export function position(bird: Cell): number {
  return square(bird.column, bird.row);
}

export function occupied(flock: readonly Bird[]): number {
  let mask = 0;
  for (const bird of flock) mask |= position(bird);
  return mask;
}

export function cells(mask: number): Cell[] {
  const result: Cell[] = [];
  for (let row = 1; row <= 4; row++) {
    for (let column = 1; column <= 4; column++) {
      if (mask & square(column, row)) result.push({ column, row });
    }
  }
  return result;
}

export function count(mask: number): number {
  let total = 0;
  for (; mask; mask &= mask - 1) total++;
  return total;
}

export type Move = {
  readonly action: Action;
  readonly column: number;
  readonly delta: number;
  readonly mask: number;
};

function movesForColumn(column: 1 | 2 | 3 | 4): Move[] {
  const mask = 0x1111 << (column - 1);
  return [
    { action: { kind: 'fly', decision: `up-${column}` }, column, delta: -1, mask },
    { action: { kind: 'fly', decision: `down-${column}` }, column, delta: 1, mask },
  ];
}

export const MOVES: readonly Move[] = [
  { action: { kind: 'fly', decision: 'straight' }, column: 0, delta: 0, mask: 0 },
  ...movesForColumn(1), ...movesForColumn(2), ...movesForColumn(3), ...movesForColumn(4),
];

export function canMove(mask: number, move: Move): boolean {
  if (!move.delta) return true;
  const column = mask & move.mask;
  return column !== 0 && !(column & (move.delta < 0 ? TOP : BOTTOM));
}

export function shift(mask: number, move: Move): number {
  if (!move.delta) return mask;
  const column = mask & move.mask;
  return (mask ^ column) | (move.delta < 0 ? column >>> 4 : column << 4);
}

export function supported(mask: number): number {
  return mask & INNER & (mask << 1) & (mask >>> 1);
}

// All birds on ice lend support at the same instant, including those missing a wing themselves.
export function cross(mask: number, wall: Wall): number {
  const intact = mask & ~wall.rocks;
  return intact & (~wall.ice | supported(intact));
}
