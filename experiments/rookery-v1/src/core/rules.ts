import { WALL_COUNT, ROCKS, canyon } from './canyon';
import { MOVES, canMove, cross, occupied, position, type Action, type Bird, type Move, type Wall } from './formation';

export const REQUIRED = 5;

export type State = {
  readonly flock: readonly Bird[];
  readonly walls: readonly Wall[];
  readonly rocksPerWall: number;
  readonly passed: number;
  readonly shattered: number;
};

export type Event =
  | { kind: 'shift'; bird: Bird; fromRow: number }
  | { kind: 'rock'; bird: Bird }
  | { kind: 'blocked'; bird: Bird; missing: 'left' | 'right' | 'both' }
  | { kind: 'break'; bird: Bird; left: string; right: string }
  | { kind: 'crossed'; wall: number; remaining: number }
  | { kind: 'arrived' | 'failed'; flock: readonly Bird[] };

export function initialState(seed: number, rocksPerWall: number = ROCKS.defaultValue): State {
  return { ...canyon(seed, rocksPerWall), passed: 0, shattered: 0 };
}

export function isTerminal(state: State): boolean {
  return state.flock.length < REQUIRED || state.passed === WALL_COUNT;
}

export function isWin(state: State): boolean {
  return state.passed === WALL_COUNT && state.flock.length >= REQUIRED;
}

export function legal(state: State): Action[] {
  if (isTerminal(state)) return [];
  const mask = occupied(state.flock);
  const actions: Action[] = [];
  for (const move of MOVES) if (canMove(mask, move)) actions.push(move.action);
  return actions;
}

export function parseMove(action: Readonly<Record<string, unknown>>): Move | undefined {
  if (action.kind !== 'fly') return undefined;
  return MOVES.find(move => move.action.decision === action.decision);
}

export function resolveMove(state: State, action: Action): Move | string {
  if (isTerminal(state)) return 'Flight already ended';
  const move = parseMove(action);
  if (!move) return 'Unknown flight decision';
  if (!canMove(occupied(state.flock), move)) return 'Column empty or wing would leave the canyon';
  return move;
}

export function traverse(state: State, move: Move): { state: State; events: Event[] } {
  const events: Event[] = [];
  const wall = state.walls[state.passed]!;
  const shifted = move.delta ? state.flock.map(bird => {
    if (bird.column !== move.column) return bird;
    const moved = { ...bird, row: bird.row + move.delta };
    events.push({ kind: 'shift', bird: moved, fromRow: bird.row });
    return moved;
  }) : state.flock;
  const mask = occupied(shifted);
  const survivors = cross(mask, wall);
  const shattered = wall.ice & survivors;
  if (mask & wall.rocks) {
    for (const bird of shifted) if (position(bird) & wall.rocks) events.push({ kind: 'rock', bird });
  }
  if (mask & wall.ice) {
    const intact = mask & ~wall.rocks;
    for (const bird of shifted) {
      const hit = position(bird) & wall.ice;
      if (!hit) continue;
      const left = shifted.find(other => position(other) & (hit >>> 1) & intact);
      const right = shifted.find(other => position(other) & (hit << 1) & intact);
      if (left && right) events.push({ kind: 'break', bird, left: left.id, right: right.id });
      else events.push({ kind: 'blocked', bird, missing: left ? 'right' : right ? 'left' : 'both' });
    }
  }
  const flock = survivors === mask ? shifted : shifted.filter(bird => position(bird) & survivors);
  const passed = state.passed + 1;
  const next = { ...state, passed, flock, shattered };
  events.push({ kind: 'crossed', wall: passed, remaining: flock.length });
  if (isTerminal(next)) events.push({ kind: isWin(next) ? 'arrived' : 'failed', flock });
  return { state: next, events };
}

export function applyAction(state: State, action: Action) {
  const move = resolveMove(state, action);
  if (typeof move === 'string') throw new RangeError(move);
  return traverse(state, move);
}
