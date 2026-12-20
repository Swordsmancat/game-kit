export const LIMIT = { min: 16, default: 18, max: 21 } as const;
export const ORDER = 7;
export const STACKS = 3;
export const HEIGHT = 3;
export const MARKS = 3;
export const CAPACITY = STACKS * HEIGHT;

export const controls = [
  { kind: 'kiln', decision: '文火' },
  { kind: 'kiln', decision: '武火' },
  { kind: 'kiln', decision: '开风门' },
] as const;
export type Action = typeof controls[number];
export type Stack = {
  /** Bottom first. Each character is the next required fire, 文 or 武. */
  readonly pieces: readonly string[];
  readonly lit: number;
};
export type State = {
  readonly stacks: readonly Stack[];
  readonly stepLimit: number;
  readonly steps: number;
  readonly delivered: number;
  readonly cracked: number;
  readonly lastBatch: number;
};

export type Closure = 'fulfilled' | 'shortage' | 'deadline';

export function outcome(s: State): Closure | 'firing' {
  if (s.delivered >= ORDER) return 'fulfilled';
  if (CAPACITY - s.cracked < ORDER) return 'shortage';
  if (s.steps >= s.stepLimit) return 'deadline';
  return 'firing';
}

export type Event =
  | { readonly kind: 'heated' | 'red' | 'cooled' | 'delivered' | 'cracked'; readonly stack: number;
      readonly piece: string; readonly before: number; readonly after: number }
  | { readonly kind: 'loaded'; readonly stack: number; readonly piece: string }
  | { readonly kind: 'closed'; readonly reason: Closure };

export function validControl(a: Readonly<Record<string, unknown>>) {
  return a.kind === 'kiln' && controls.some(c => c.decision === a.decision);
}

function affects(stack: Stack, action: Action) {
  if (action.decision === '开风门') return stack.lit > 0;
  return stack.lit === MARKS || stack.pieces[0]?.[stack.lit] === action.decision[0];
}

export function legal(s: State): readonly Action[] {
  if (outcome(s) !== 'firing') return [];
  return controls.filter(a => s.stacks.some(stack => affects(stack, a)));
}

export function blocked(s: State, a: Action) {
  if (outcome(s) !== 'firing') return '已收窑';
  if (!validControl(a)) return '未知火候或风门指令';
  return s.stacks.some(stack => affects(stack, a)) ? null : '全窑无变化';
}

/** Resolve one legal input against the old bottoms. A replacement never takes the same fire. */
export function advance(s: State, action: Action, events?: Event[]): State {
  const vent = action.decision === '开风门';
  let lastBatch = 0;
  let cracked = s.cracked;
  const stacks = s.stacks.map((stack, index) => {
    if (!affects(stack, action)) return stack;
    const { pieces, lit } = stack;
    if (lit === MARKS) {
      if (vent) lastBatch++;
      else cracked++;
      events?.push({ kind: vent ? 'delivered' : 'cracked', stack: index, piece: pieces[0]!, before: lit, after: 0 });
      if (pieces[1]) events?.push({ kind: 'loaded', stack: index, piece: pieces[1] });
      return { pieces: pieces.slice(1), lit: 0 };
    }
    const after = lit + (vent ? -1 : 1);
    events?.push({ kind: vent ? 'cooled' : after === MARKS ? 'red' : 'heated',
      stack: index, piece: pieces[0]!, before: lit, after });
    return { pieces, lit: after };
  });
  return { stacks, steps: s.steps + 1, stepLimit: s.stepLimit,
    delivered: s.delivered + lastBatch, cracked, lastBatch };
}

export function applyAction(s: State, action: Action) {
  const reason = blocked(s, action);
  if (reason) throw new RangeError(reason);
  const events: Event[] = [];
  const state = advance(s, action, events);
  const result = outcome(state);
  if (result !== 'firing') events.push({ kind: 'closed', reason: result });
  return { state, events };
}
