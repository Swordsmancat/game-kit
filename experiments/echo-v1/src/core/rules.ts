import { corridor, DEADLINE, distance, paths, type Cell, type State, type Switches } from './cave';

export type Action = { readonly kind: 'whistle'; readonly decision: 'hold' | keyof Switches };
export type Event =
  | { kind: 'turn'; fork: keyof Switches; toward: Switches[keyof Switches] }
  | { kind: 'echo'; route: readonly Cell[]; reflection: 'wall' | 'rubble' }
  | { kind: 'step' | 'rescue'; miner: number; from: Cell; to: Cell }
  | { kind: 'lock' | 'release'; fork: keyof Switches }
  | { kind: 'collapse'; cell: Cell }
  | { kind: 'buried' | 'cut-off'; miner: number; cell: Cell }
  | { kind: 'end'; result: State['result'] };

const actions: readonly Action[] = [
  { kind: 'whistle', decision: 'hold' },
  { kind: 'whistle', decision: 'lower' },
  { kind: 'whistle', decision: 'upper' },
];
const forks = ['lower', 'upper'] as const;

export function validate(action: Readonly<Record<string, unknown>>): string | null {
  return actions.some(a => a.kind === action.kind && a.decision === action.decision)
    ? null : 'Choose hold, lower or upper for the whistle';
}

export function illegalReason(state: State, action: Action): string | null {
  if (state.result !== 'playing') return 'The cave rescue has ended';
  const invalid = validate(action);
  if (invalid || action.decision === 'hold') return invalid;
  if (state.miners.includes(action.decision)) return `A miner is standing on the ${action.decision} fork`;
  const fork = action.decision;
  const blocked = state.falls.some(f => f.at <= state.beat && paths[fork].includes(f.cell) && distance(f.cell) <= distance(fork));
  return blocked ? `The ${fork} fork is cut off` : null;
}

export function legal(state: State): readonly Action[] {
  return actions.filter(action => !illegalReason(state, action));
}

export function echo(state: State, decision: Action['decision']) {
  const lower = decision !== 'lower' ? state.lower : state.lower === 'side' ? 'gallery' : 'side';
  const upper = decision !== 'upper' ? state.upper : state.upper === 'left' ? 'right' : 'left';
  const switches: Switches = { lower, upper };
  const path = corridor(switches);
  let length = path.length;
  for (const fall of state.falls) {
    if (fall.at > state.beat) continue;
    const i = path.indexOf(fall.cell);
    if (i >= 0 && i < length) length = i;
  }
  const route = length === path.length ? path : path.slice(0, length);
  return { switches, route, rubble: length < path.length };
}

export function outcome(miners: readonly Cell[], falls: State['falls'], beat: number, events?: Event[]): State['result'] {
  if (miners.every(cell => cell === 'exit')) return 'rescued';
  let loss: 'buried' | 'cut-off' | undefined;
  for (const fall of falls) {
    if (fall.at > beat) continue;
    for (let miner = 0; miner < miners.length; miner++) {
      const cell = miners[miner]!;
      if (!paths[cell].includes(fall.cell) || distance(cell) < distance(fall.cell)) continue;
      const kind = cell === fall.cell ? 'buried' : 'cut-off';
      events?.push({ kind, miner, cell: fall.cell });
      if (!loss || kind === 'buried') loss = kind;
    }
  }
  return loss ?? (beat >= DEADLINE ? 'timeout' : 'playing');
}

export function applyAction(state: State, action: Action): { state: State; events: Event[] } {
  const reason = illegalReason(state, action);
  if (reason) throw new Error(reason);
  const beat = state.beat + 1;
  const events: Event[] = [];
  const { switches, route, rubble } = echo(state, action.decision);
  if (action.decision !== 'hold') {
    events.push({ kind: 'turn', fork: action.decision, toward: switches[action.decision] });
  }
  events.push({ kind: 'echo', route, reflection: rubble ? 'rubble' : 'wall' });
  let lastMoved = 0;
  const miners = state.miners.map((from, miner) => {
    const index = route.indexOf(from);
    if (index <= 0) return from;
    const to = route[index - 1]!;
    events.push({ kind: to === 'exit' ? 'rescue' : 'step', miner, from, to });
    lastMoved++;
    return to;
  });
  for (const fork of forks) {
    const locked = miners.includes(fork);
    if (locked !== state.miners.includes(fork)) events.push({ kind: locked ? 'lock' : 'release', fork });
  }
  for (const fall of state.falls) {
    if (fall.at === beat) events.push({ kind: 'collapse', cell: fall.cell });
  }
  const result = outcome(miners, state.falls, beat, events);
  if (result !== 'playing') events.push({ kind: 'end', result });
  return { state: { ...state, ...switches, beat, miners, lastMoved, result }, events };
}
