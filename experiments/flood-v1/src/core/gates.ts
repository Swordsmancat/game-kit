export type Pond = 0 | 1 | 2 | 3;
export const ponds = ['左上', '左下', '右下', '右上'] as const;
export type Water = readonly [number, number, number, number];

// Each pair partitions the square into two groups. Keep members in the order
// that receives the remainder, even for a channel wrapping past the top left.
const layouts = {
  '左下': [[0, 1, 2], [3]],
  '右下': [[0], [1, 2, 3]],
  '左右': [[0, 1], [2, 3]],
  '上下': [[0, 3], [1, 2]],
  '左上': [[0, 1, 3], [2]],
  '右上': [[0, 2, 3], [1]],
} as const;
export type Pair = keyof typeof layouts;
export type Gates = '左' | Pair;
export type Action = { readonly kind: 'gates'; readonly decision: Pair };
const pairs: readonly Pair[] = ['左下', '右下', '左右', '上下', '左上', '右上'];

export function groups(pair: Pair): readonly [readonly Pond[], readonly Pond[]] {
  return layouts[pair];
}

export function validPair(value: unknown): value is Pair {
  return typeof value === 'string' && Object.hasOwn(layouts, value);
}

function options(open: Gates): readonly Action[] {
  return pairs.filter(pair => pair.includes(open[0]!) || (open !== '左' && pair.includes(open[1]!)))
    .map(decision => ({ kind: 'gates', decision }));
}

const moves: Record<Gates, readonly Action[]> = {
  左: options('左'), 左下: options('左下'), 右下: options('右下'), 左右: options('左右'),
  上下: options('上下'), 左上: options('左上'), 右上: options('右上'),
};

export function available(open: Gates): readonly Action[] {
  return moves[open];
}
