export const glyphs = ['山', '水', '火'] as const;
export const sides = ['left', 'right'] as const;
export const columnSize = 12;
export const wordLimit = 3;
export const deadline = { standard: 18, min: 17, max: 21 } as const;

export type Glyph = typeof glyphs[number];
export type Side = typeof sides[number];
export type Rack = Readonly<Record<Glyph, string>>;
export type Column = { readonly remaining: string; readonly red: string };
export type State = {
  readonly columns: Readonly<Record<Side, Column>>;
  readonly rack: Rack;
  readonly beatLimit: number;
  readonly beatsLeft: number;
  readonly lastRun: number;
};
export type Action =
  | { readonly kind: 'press'; readonly decision: Side }
  | { readonly kind: 'trim'; readonly decision: Glyph }
  | { readonly kind: 'tear'; readonly decision: Side };

export type Event =
  | { kind: 'printed'; side: Side; matched: string }
  | { kind: 'jammed'; side: Side; red: string; expected: string | null }
  | { kind: 'welded'; from: Side; word: string }
  | { kind: 'trimmed'; before: string; after: string }
  | { kind: 'cleared'; side: Side; red: string }
  | { kind: 'delivered' | 'expired'; beatsLeft: number };

export function other(side: Side): Side {
  return side === 'left' ? 'right' : 'left';
}

export function weld(word: string, donor: string): string {
  return word.length < wordLimit ? word + donor.charAt(0) : word;
}

export function isWin({ columns: { left, right } }: State): boolean {
  return !left.remaining && !right.remaining && !left.red && !right.red;
}

export function isTerminal(state: State): boolean {
  return state.beatsLeft === 0 || isWin(state);
}

export function progress({ columns: { left, right } }: State): number {
  // A jam always costs one more beat, even after the last correct impression.
  return 2 * columnSize - left.remaining.length - right.remaining.length - Number(!!left.red) - Number(!!right.red);
}
