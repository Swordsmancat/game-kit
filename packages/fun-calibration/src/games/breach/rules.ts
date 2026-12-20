/**
 * Into the Breach calibration mini: setup, legal actions, transitions. States are immutable values;
 * every transition copies into a `Work`, mutates it, and freezes a new state. ZERO DOM / ZERO Node I/O.
 */
import { mixSeed, Rng } from '@game-kit/core';
import type { ParameterValue } from '@game-kit/plugin-tuning/pure';
import { readVariant } from '../../variants';
import { reachableTiles, stepTile, tileX, walkableFor } from './board';
import {
  compactUnits,
  createWork,
  emit,
  enemyTarget,
  fireWeapon,
  resolveEnemyAttacks,
  type Work,
} from './combat';
import {
  GRID_SCORE_PER_TURN,
  MECH_HP,
  MECH_IDS,
  MECH_LOADOUTS,
  MECH_MOVE,
  VARIANT_RULES,
  WIN_SCORE,
  type WeaponRule,
} from './content';
import { emerge, pickSpawnTiles, planEnemies } from './enemyAi';
import {
  BUILDING,
  DIRS,
  GROUND,
  MOUNTAIN,
  TILE_COUNT,
  WATER,
  type BreachAction,
  type BreachEvent,
  type BreachState,
  type MechAction,
  type MechId,
  type StepReport,
  type Terrain,
  type Unit,
  type WeaponId,
} from './types';

/** Enemies emerge and spawn markers appear at x >= this column (the "back" of the board). */
const SPAWN_MIN_X = 3;

function pickTiles(tiles: Terrain[], count: number, allowed: (t: number) => boolean, rng: Rng): number[] {
  const pool: number[] = [];
  for (let t = 0; t < TILE_COUNT; t += 1) if (tiles[t] === GROUND && allowed(t)) pool.push(t);
  const out: number[] = [];
  while (out.length < count && pool.length > 0) out.push(pool.splice(rng.int(pool.length), 1)[0]!);
  return out;
}

export function createInitialState(seed: number, params: Readonly<Record<string, ParameterValue>>): BreachState {
  const variant = readVariant(params);
  const rules = VARIANT_RULES[variant];
  const rng = new Rng(mixSeed(seed, 0));
  const tiles: Terrain[] = new Array<Terrain>(TILE_COUNT).fill(GROUND);
  const deploy = pickTiles(tiles, MECH_IDS.length, (t) => tileX(t) <= 1, rng);
  const reserved = new Set(deploy);
  const place = (count: number, terrain: Terrain, minX: number, maxX: number): void => {
    for (const t of pickTiles(tiles, count, (x) => !reserved.has(x) && tileX(x) >= minX && tileX(x) <= maxX, rng)) {
      tiles[t] = terrain;
    }
  };
  place(rules.buildings, BUILDING, 0, 4);
  place(rules.mountains, MOUNTAIN, 2, 5);
  place(rules.water, WATER, 2, 5);
  const units: Unit[] = MECH_IDS.map((id, i) => ({
    id,
    side: 'mech',
    type: id,
    pos: deploy[i]!,
    hp: MECH_HP,
    acted: false,
    dir: -1,
    lockTile: -1,
    lockMech: null,
  }));
  const base: BreachState = {
    variant,
    seed,
    rngStep: 0,
    luckSeed: mixSeed(seed, 0x10c4),
    turn: 1,
    maxTurns: rules.maxTurns,
    phase: 'play',
    tiles,
    units,
    spawns: [],
    nextEnemyId: 0,
    grid: rules.gridStart,
    gridStart: rules.gridStart,
    score: 0,
    kills: 0,
    stats: {
      collisions: 0,
      drowned: 0,
      friendlyFire: 0,
      redirects: 0,
      spawnsBlocked: 0,
      buildingsLost: 0,
      weaponsUsed: { 'titan-fist': 0, 'taurus-cannon': 0, artemis: 0 },
    },
    last: { kind: 'start', scoreGain: 0, damage: 0, threatsRemoved: 0, interactions: 0 },
  };
  const w = createWork(base, rules, null);
  const nextEnemyId = emerge(w, pickSpawnTiles(w, rules.initialEnemies, SPAWN_MIN_X + 1, rng), 0, rng);
  planEnemies(w, rng);
  const spawns = pickSpawnTiles(w, rules.spawnsByTurn[1] ?? 0, SPAWN_MIN_X, rng);
  return { ...base, units: w.units, nextEnemyId, spawns };
}

/** Tiles a mech may end its move on (its own tile included). */
export function mechMoves(state: BreachState, mech: Unit): number[] {
  const occupant = new Array<Unit['side'] | null>(TILE_COUNT).fill(null);
  for (const u of state.units) occupant[u.pos] = u.side;
  return reachableTiles(
    mech.pos,
    MECH_MOVE,
    (t) => walkableFor('mech', state.tiles[t]!) && occupant[t] !== 'enemy',
    (t) => occupant[t] === null,
  );
}

export function listActions(state: BreachState): BreachAction[] {
  if (state.phase !== 'play') return [];
  const rules = VARIANT_RULES[state.variant];
  // End turn, then plain moves, then shots: the heuristic keeps the first of equally valued
  // actions, so a pointless shot never beats doing nothing.
  const out: BreachAction[] = [{ kind: 'end-turn' }];
  for (const mech of state.units) {
    if (mech.side !== 'mech' || mech.acted) continue;
    const mechId = mech.type as MechId;
    const moves = mechMoves(state, mech);
    for (const to of moves) out.push({ kind: 'move', mechId, to });
    for (const to of moves) {
      for (const itemId of MECH_LOADOUTS[mechId]) {
        const weapon = rules.weapons[itemId];
        for (const dir of DIRS) {
          if (weapon.pattern !== 'arc') {
            if (stepTile(to, dir) >= 0) out.push({ kind: 'act', mechId, to, dir, range: 1, itemId });
            continue;
          }
          for (let range = weapon.minRange; range <= weapon.maxRange && stepTile(to, dir, range) >= 0; range += 1) {
            out.push({ kind: 'act', mechId, to, dir, range, itemId });
          }
        }
      }
    }
  }
  return out;
}

function isLegalAct(state: BreachState, action: MechAction): boolean {
  const mech = state.units.find((u) => u.id === action.mechId);
  if (!mech || mech.acted || !mechMoves(state, mech).includes(action.to)) return false;
  if (action.kind === 'move') return true;
  const weapon: WeaponRule | undefined = VARIANT_RULES[state.variant].weapons[action.itemId];
  if (!weapon || !MECH_LOADOUTS[action.mechId].includes(action.itemId) || !DIRS.includes(action.dir)) return false;
  return (
    action.range >= weapon.minRange && action.range <= weapon.maxRange && stepTile(action.to, action.dir, action.range) >= 0
  );
}

/**
 * Fast path (no validation, no bookkeeping): the mech moves, fires, dead units leave the board.
 * Bots pass no `luck`: hidden resistance rolls stay unseen and the hit is assumed to land.
 */
export function simulateAct(
  state: BreachState,
  action: MechAction,
  events: BreachEvent[] | null,
  luck: Rng | null = null,
): Work {
  const w = createWork(state, VARIANT_RULES[state.variant], events);
  w.luck = luck;
  const mech = w.units.find((u) => u.id === action.mechId)!;
  if (mech.pos !== action.to) emit(w, { type: 'move', unitId: mech.id, tile: action.to });
  mech.pos = action.to;
  mech.acted = true;
  if (action.kind === 'act') fireWeapon(w, mech, action.itemId, action.dir, action.range);
  compactUnits(w);
  return w;
}

/** Enemy id -> tile its telegraphed attack lands on right now. */
function intentTargets(w: Work): Map<string, number> {
  const out = new Map<string, number>();
  for (const u of w.units) if (u.side === 'enemy' && u.hp > 0) out.set(u.id, enemyTarget(w, u));
  return out;
}

function threatenedBuildings(w: Work, targets: Map<string, number>): number {
  const hit = new Set<number>();
  for (const tile of targets.values()) if (tile >= 0 && w.tiles[tile] === BUILDING) hit.add(tile);
  return hit.size;
}

function isLost(w: Work): boolean {
  return w.grid <= 0 || !w.units.some((u) => u.side === 'mech' && u.hp > 0);
}

function freeze(
  state: BreachState,
  w: Work,
  patch: Partial<BreachState>,
  report: Omit<StepReport, 'scoreGain' | 'damage' | 'interactions'>,
  redirects: number,
  weapon: WeaponId | null,
): BreachState {
  const t = w.tally;
  const s = state.stats;
  return {
    ...state,
    ...patch,
    tiles: w.tiles,
    units: w.units,
    grid: w.grid,
    score: w.score,
    kills: w.kills,
    stats: {
      collisions: s.collisions + t.collisions,
      drowned: s.drowned + t.drowned,
      friendlyFire: s.friendlyFire + t.friendlyFire,
      redirects: s.redirects + redirects,
      spawnsBlocked: s.spawnsBlocked + t.spawnsBlocked,
      buildingsLost: s.buildingsLost + t.buildingsLost,
      weaponsUsed: weapon ? { ...s.weaponsUsed, [weapon]: s.weaponsUsed[weapon] + 1 } : s.weaponsUsed,
    },
    last: {
      ...report,
      scoreGain: w.score - state.score,
      damage: t.damage,
      interactions: t.collisions + t.drowned + t.friendlyFire + t.spawnsBlocked + redirects,
    },
  };
}

function applyAct(state: BreachState, action: MechAction, events: BreachEvent[]): BreachState {
  const before = createWork(state, VARIANT_RULES[state.variant], null);
  const beforeTargets = intentTargets(before);
  const actedBefore = state.units.filter((u) => u.acted).length;
  const luck = before.rules.luck ? new Rng(mixSeed(state.luckSeed, state.turn, actedBefore + 1)) : null;
  const w = simulateAct(state, action, events, luck);
  w.luck = null;
  const afterTargets = intentTargets(w);
  let redirects = 0;
  for (const [id, tile] of afterTargets) {
    const was = beforeTargets.get(id) ?? -1;
    if (was >= 0 && before.tiles[was] === BUILDING && (tile < 0 || w.tiles[tile] !== BUILDING)) redirects += 1;
  }
  const lost = isLost(w);
  if (lost) emit(w, { type: 'lost' });
  return freeze(
    state,
    w,
    { phase: lost ? 'lost' : 'play' },
    { kind: 'act', threatsRemoved: threatenedBuildings(before, beforeTargets) - threatenedBuildings(w, afterTargets) },
    redirects,
    action.kind === 'act' ? action.itemId : null,
  );
}

function endTurn(state: BreachState, events: BreachEvent[]): BreachState {
  const rules = VARIANT_RULES[state.variant];
  const w = createWork(state, rules, events);
  const rngStep = state.rngStep + 1;
  const rng = new Rng(mixSeed(state.seed, rngStep));
  w.luck = rules.luck ? new Rng(mixSeed(state.luckSeed, state.turn)) : null;
  resolveEnemyAttacks(w);
  if (rules.luck) {
    // Own stream: the tremor schedule is the same whatever the player did.
    const quake = new Rng(mixSeed(state.luckSeed, state.turn, 0));
    const tremors = quake.int(rules.luck.tremorMax + 1);
    for (let i = 0; i < tremors; i += 1) {
      const standing: number[] = [];
      for (let t = 0; t < TILE_COUNT; t += 1) if (w.tiles[t] === BUILDING) standing.push(t);
      if (standing.length === 0) break;
      const tile = quake.pick(standing);
      w.tiles[tile] = GROUND;
      w.grid = Math.max(0, w.grid - 1);
      w.tally.buildingsLost += 1;
      emit(w, { type: 'tremor', tile });
    }
  }
  w.luck = null;
  compactUnits(w);
  const report = { kind: 'end-turn' as const, threatsRemoved: 0 };
  if (isLost(w)) {
    emit(w, { type: 'lost' });
    return freeze(state, w, { phase: 'lost', rngStep }, report, 0, null);
  }
  w.score += GRID_SCORE_PER_TURN * w.grid;
  if (state.turn >= state.maxTurns) {
    w.score += WIN_SCORE;
    emit(w, { type: 'won' });
    return freeze(state, w, { phase: 'won', rngStep }, report, 0, null);
  }
  const nextEnemyId = emerge(w, state.spawns, state.nextEnemyId, rng);
  compactUnits(w);
  if (isLost(w)) {
    emit(w, { type: 'lost' });
    return freeze(state, w, { phase: 'lost', rngStep, nextEnemyId, spawns: [] }, report, 0, null);
  }
  planEnemies(w, rng);
  const spawns = pickSpawnTiles(w, rules.spawnsByTurn[state.turn + 1] ?? 0, SPAWN_MIN_X, rng);
  for (const u of w.units) u.acted = false;
  return freeze(state, w, { turn: state.turn + 1, rngStep, nextEnemyId, spawns }, report, 0, null);
}

/**
 * Redraws what the player cannot see: `seed` (with `rngStep`) drives future emergence types, enemy
 * move/target tie-breaks and next spawn markers; `luckSeed` drives hidden resistance rolls and
 * tremors. Everything on the board (terrain, units, telegraphed intents and locks, current spawn
 * markers), counters and stats stay as they are.
 */
export function resampleHidden(state: BreachState, seed: number): BreachState {
  return { ...state, seed: mixSeed(seed, 0x5eed), luckSeed: mixSeed(seed, 0x10c4) };
}

export function applyAction(
  state: BreachState,
  action: BreachAction,
): { readonly state: BreachState; readonly events: readonly BreachEvent[] } {
  const events: BreachEvent[] = [];
  if (state.phase !== 'play') return { state, events: [{ type: 'rejected', reason: 'run is over' }] };
  if (action.kind === 'end-turn') return { state: endTurn(state, events), events };
  if (!isLegalAct(state, action)) return { state, events: [{ type: 'rejected', reason: 'illegal act' }] };
  return { state: applyAct(state, action, events), events };
}
