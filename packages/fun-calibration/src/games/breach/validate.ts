/**
 * Into the Breach calibration mini: structural invariants of a state. ZERO DOM / ZERO Node I/O.
 */
import { CALIBRATION_VARIANTS } from '../../variants';
import { ENEMIES, MECH_HP, MECH_IDS } from './content';
import { BUILDING, GROUND, MOUNTAIN, TILE_COUNT, WATER, type BreachState, type EnemyType } from './types';

export function findStateIssues(state: BreachState): string[] {
  const issues: string[] = [];
  if (!CALIBRATION_VARIANTS.includes(state.variant)) issues.push(`unknown variant ${String(state.variant)}`);
  if (state.tiles.length !== TILE_COUNT) issues.push('tile count');
  if (state.tiles.some((t) => t !== GROUND && t !== BUILDING && t !== MOUNTAIN && t !== WATER)) issues.push('bad terrain');
  if (!Number.isInteger(state.grid) || state.grid < 0 || state.grid > state.gridStart) issues.push(`grid ${state.grid}`);
  if (state.turn < 1 || state.turn > state.maxTurns) issues.push(`turn ${state.turn}`);
  const seen = new Set<number>();
  const ids = new Set<string>();
  for (const u of state.units) {
    if (ids.has(u.id)) issues.push(`duplicate unit ${u.id}`);
    ids.add(u.id);
    if (!Number.isInteger(u.pos) || u.pos < 0 || u.pos >= TILE_COUNT) {
      issues.push(`${u.id} off board`);
      continue;
    }
    if (seen.has(u.pos)) issues.push(`stacked units at ${u.pos}`);
    seen.add(u.pos);
    const terrain = state.tiles[u.pos];
    if (terrain === BUILDING || terrain === MOUNTAIN) issues.push(`${u.id} inside solid tile`);
    if (u.side === 'mech') {
      if (!MECH_IDS.includes(u.id as (typeof MECH_IDS)[number])) issues.push(`bad mech ${u.id}`);
      if (u.hp < 1 || u.hp > MECH_HP) issues.push(`${u.id} hp ${u.hp}`);
    } else {
      const template = ENEMIES[u.type as EnemyType];
      if (!template) issues.push(`bad enemy type ${u.type}`);
      if (u.hp < 1 || (template && u.hp > template.hp + 2)) issues.push(`${u.id} hp ${u.hp}`);
      if (terrain === WATER) issues.push(`${u.id} alive in water`);
      if (state.phase === 'play' && u.dir < 0) issues.push(`${u.id} has no telegraphed attack`);
    }
  }
  for (const tile of state.spawns) {
    if (tile < 0 || tile >= TILE_COUNT || state.tiles[tile] !== GROUND) issues.push(`bad spawn tile ${tile}`);
  }
  if (state.phase === 'play') {
    if (state.grid <= 0) issues.push('playing with zero grid');
    if (!state.units.some((u) => u.side === 'mech')) issues.push('playing without mechs');
  }
  return issues;
}

export function validateState(value: unknown): BreachState | null {
  if (typeof value !== 'object' || value === null) return null;
  const state = value as BreachState;
  if (!Array.isArray(state.tiles) || !Array.isArray(state.units) || !Array.isArray(state.spawns)) return null;
  return findStateIssues(state).length === 0 ? state : null;
}
