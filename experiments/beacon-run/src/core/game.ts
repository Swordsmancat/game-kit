import catalog from '../../content.json' with { type: 'json' };

export const tables = catalog.tables;
export type Tables = typeof tables;
export type Vessel = { id: string; enemy: string; lane: number; distance: number; hp: number };
export type Action = { kind: 'fire'; lane: number } | { kind: 'equip'; id: string };
export type TideEvent =
  | { kind: 'hit'; id: string; damage: number; lane: number; distance: number }
  | { kind: 'split' | 'kill' | 'breach' | 'spawn' | 'equip' | 'unlock'; id: string };
export interface State {
  phase: 'playing' | 'won' | 'lost';
  turn: number;
  kills: number;
  hull: number;
  weapon: string;
  attack: number;
  enemies: Vessel[];
  events: TideEvent[];
  feedback: string;
  feedbackColor: string;
}

function arrivals(data: Tables, turn: number): Vessel[] {
  return data.spawns.filter(s => s.turn === turn).map(({ id, enemy, lane, distance }) => ({
    id, enemy, lane, distance, hp: data.enemies.find(e => e.id === enemy)!.hp,
  }));
}

export function initialState(data = tables): State {
  const weapon = data.weapons.find(w => w.id === 'tide')!;
  return {
    phase: 'playing', turn: 0, kills: 0, hull: 3, weapon: weapon.id, attack: weapon.attack,
    enemies: arrivals(data, 0), events: [], feedback: '点击航道开火，每炮潮进一格', feedbackColor: '#fff3d5',
  };
}

export function legal(state: State, action: Action, data = tables): boolean {
  if (state.phase !== 'playing') return false;
  if (action.kind === 'fire') return Number.isInteger(action.lane) && action.lane >= 0 && action.lane < 3;
  return action.kind === 'equip' && action.id !== state.weapon &&
    data.weapons.some(w => w.id === action.id && w.unlockKills <= state.kills);
}

/** The bell follows a wavefront, the flare follows a channel. Both aim via its nearest ship. */
export function targets(state: State, lane: number): Vessel[] {
  const column = state.enemies.filter(e => e.lane === lane);
  if (column.length === 0 || state.weapon === 'flare') return column;
  const first = column.reduce((a, b) => a.distance <= b.distance ? a : b);
  return state.weapon === 'bell' ? state.enemies.filter(e => e.distance === first.distance) : [first];
}

export function step(state: State, action: Action, data = tables): State {
  if (!legal(state, action, data)) throw new Error('当前无法执行该操作');
  if (action.kind === 'equip') {
    const w = data.weapons.find(w => w.id === action.id)!;
    return { ...state, weapon: w.id, attack: w.attack, events: [{ kind: 'equip', id: w.id }],
      feedback: `换装 · ${w.name}`, feedbackColor: '#a4f5de' };
  }
  const events: TideEvent[] = [];
  const enemies: Vessel[] = [];
  const struck = targets(state, action.lane);
  let { hull, kills } = state;
  function advance(vessel: Vessel) {
    if (vessel.distance > 1) enemies.push({ ...vessel, distance: vessel.distance - 1 });
    else {
      hull = Math.max(0, hull - 1);
      events.push({ kind: 'breach', id: vessel.id });
    }
  }
  for (const vessel of state.enemies) {
    if (!struck.includes(vessel)) {
      advance(vessel);
      continue;
    }
    const { id, lane, distance, hp } = vessel;
    events.push({ kind: 'hit', id, lane, distance, damage: state.attack });
    if (hp > state.attack) {
      advance({ ...vessel, hp: hp - state.attack });
      continue;
    }
    kills++;
    events.push({ kind: 'kill', id });
    const type = data.enemies.find(e => e.id === vessel.enemy)!;
    if (type.behavior === 'split') {
      const child = data.enemies.find(e => e.id === type.child)!;
      events.push({ kind: 'split', id });
      for (let side = 0; side < 3; side++) {
        if (side !== lane) advance({ id: `${id}/${side}`, enemy: child.id, lane: side, distance, hp: child.hp });
      }
    }
  }
  for (const w of data.weapons) {
    if (state.kills < w.unlockKills && kills >= w.unlockKills) events.push({ kind: 'unlock', id: w.id });
  }
  const turn = state.turn + 1;
  for (const ship of arrivals(data, turn)) {
    events.push({ kind: 'spawn', id: ship.id });
    enemies.push(ship);
  }
  const clear = !enemies.length && !data.spawns.some(s => s.turn > turn);
  const weapon = data.weapons.find(w => w.id === state.weapon)!;
  const hit = data.feedback.find(f => f.id === 'hit')!;
  const feedback = struck.length ? `${weapon.name} · ${hit.label} ${state.attack}${struck.length > 1 ? ` × ${struck.length}` : ''}` : '空过一潮';
  return { ...state, phase: hull === 0 ? 'lost' : clear ? 'won' : 'playing', turn, hull, kills, events, enemies,
    feedback, feedbackColor: struck.length ? hit.color : '#fff3d5' };
}
