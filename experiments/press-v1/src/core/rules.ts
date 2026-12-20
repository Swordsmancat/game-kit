import {
  glyphs, sides, isTerminal, isWin, other, weld,
  type Action, type Event, type Glyph, type State,
} from './model';

export function validDecision(kind: string, decision: unknown): boolean {
  if (kind === 'trim') return glyphs.some(glyph => glyph === decision);
  return (kind === 'press' || kind === 'tear') && sides.some(side => side === decision);
}

export function blocked(state: State, action: Action): string | null {
  if (isTerminal(state)) return '本局已结束';
  if (!validDecision(action.kind, action.decision)) return '无此操作';
  if (action.kind === 'trim') return state.rack[action.decision].length === 1 ? '根字不能剪' : null;
  const column = state.columns[action.decision];
  if (action.kind === 'tear') return column.red ? null : '没有红纸';
  if (column.red) return '先撕红纸';
  return column.remaining ? null : '该栏已交';
}

export function legal(state: State): Action[] {
  if (isTerminal(state)) return [];
  const actions: Action[] = [];
  for (const decision of sides) {
    const { red, remaining } = state.columns[decision];
    if (red) actions.push({ kind: 'tear', decision });
    else if (remaining) actions.push({ kind: 'press', decision });
  }
  for (const decision of glyphs) {
    if (state.rack[decision].length > 1) actions.push({ kind: 'trim', decision });
  }
  return actions;
}

// The head selects the unique matching piece. Legal moves can be projected without an event log.
export function advance(state: State, action: Action): State {
  const beatsLeft = state.beatsLeft - 1;
  const { columns, rack } = state;
  if (action.kind === 'trim') {
    const root = action.decision;
    return { ...state, beatsLeft, lastRun: 0, rack: { ...rack, [root]: rack[root].slice(0, -1) } };
  }
  const side = action.decision;
  const text = columns[side].remaining;
  if (action.kind === 'tear') {
    return { ...state, beatsLeft, lastRun: 0, columns: { ...columns, [side]: { remaining: text, red: '' } } };
  }
  const root = text[0] as Glyph;
  const word = rack[root];
  let matched = 1;
  while (matched < word.length && word[matched] === text[matched]) matched++;
  const returned = weld(word, columns[other(side)].remaining);
  return {
    ...state, beatsLeft, lastRun: matched,
    columns: { ...columns, [side]: { remaining: text.slice(matched), red: word.slice(matched) } },
    rack: returned === word ? rack : { ...rack, [root]: returned },
  };
}

export function applyAction(state: State, action: Action): { state: State; events: Event[] } {
  const reason = blocked(state, action);
  if (reason) throw new RangeError(reason);
  const next = advance(state, action);
  const events: Event[] = [];
  if (action.kind === 'trim') {
    events.push({ kind: 'trimmed', before: state.rack[action.decision], after: next.rack[action.decision] });
  } else if (action.kind === 'tear') {
    events.push({ kind: 'cleared', side: action.decision, red: state.columns[action.decision].red });
  } else {
    const side = action.decision;
    const text = state.columns[side].remaining;
    const root = text[0] as Glyph;
    const { remaining, red } = next.columns[side];
    events.push({ kind: 'printed', side, matched: text.slice(0, next.lastRun) });
    if (red) events.push({ kind: 'jammed', side, red, expected: remaining[0] ?? null });
    if (next.rack !== state.rack) events.push({ kind: 'welded', from: other(side), word: next.rack[root] });
  }
  if (isTerminal(next)) events.push({ kind: isWin(next) ? 'delivered' : 'expired', beatsLeft: next.beatsLeft });
  return { state: next, events };
}
