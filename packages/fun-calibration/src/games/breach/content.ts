/**
 * Into the Breach calibration mini: content tables and per-variant rule sets.
 * The variant flaw lives here as data; `combat.ts` / `rules.ts` read it. ZERO DOM / ZERO Node I/O.
 */
import type { CalibrationVariant } from '../../variants';
import type { EnemyType, MechId, WeaponId } from './types';

export const MECH_IDS: readonly MechId[] = ['alpha', 'bravo', 'charlie'];
export const WEAPON_IDS: readonly WeaponId[] = ['titan-fist', 'taurus-cannon', 'artemis'];
/** Weapons each mech may fire: a signature weapon plus the squad's shared cannon. */
export const MECH_LOADOUTS: Readonly<Record<MechId, readonly WeaponId[]>> = {
  alpha: ['titan-fist', 'taurus-cannon'],
  bravo: ['taurus-cannon'],
  charlie: ['artemis', 'taurus-cannon'],
};
export const MECH_HP = 3;
export const MECH_MOVE = 3;

export interface WeaponRule {
  /** melee: adjacent tile; projectile: first blocker in line; arc: tile at `range`, lobbed over everything. */
  readonly pattern: 'melee' | 'projectile' | 'arc';
  readonly damage: number;
  readonly minRange: number;
  /** Artillery reach; 1 for melee and projectile (projectiles fly until they hit). */
  readonly maxRange: number;
  /** Pushes the struck unit one tile along the firing direction. */
  readonly pushTarget: boolean;
  /** Pushes units on the four tiles around the impact outward. */
  readonly pushSides: boolean;
  /** Projectile flies over everything but enemies. */
  readonly pierces: boolean;
  readonly hurtsBuildings: boolean;
  readonly hurtsMechs: boolean;
}

export interface EnemyTemplate {
  readonly hp: number;
  readonly move: number;
  /** Damage to units; any hit destroys a building. */
  readonly damage: number;
  /** melee: adjacent tile; projectile: first blocker in line; arc: tile two steps away. */
  readonly pattern: 'melee' | 'projectile' | 'arc';
}

export const ENEMIES: Readonly<Record<EnemyType, EnemyTemplate>> = {
  crawler: { hp: 2, move: 3, damage: 2, pattern: 'melee' },
  spitter: { hp: 3, move: 2, damage: 1, pattern: 'projectile' },
  lobber: { hp: 2, move: 2, damage: 1, pattern: 'arc' },
};
export const ENEMY_POOL: readonly EnemyType[] = ['crawler', 'spitter', 'lobber'];

export interface VariantRules {
  readonly gridStart: number;
  readonly buildings: number;
  readonly mountains: number;
  readonly water: number;
  readonly maxTurns: number;
  readonly initialEnemies: number;
  /** Emergence markers placed for turn t (index t); resolved at the end of turn t. */
  readonly spawnsByTurn: readonly number[];
  readonly enemyHpBonus: number;
  /**
   * Push, collision, drowning, friendly fire, attack redirection (intent relative to the enemy),
   * projectile body-blocking and emergence blocking. False = every attack only deals fixed damage
   * to its own target and every enemy keeps its locked target.
   */
  readonly interactions: boolean;
  readonly weapons: Readonly<Record<WeaponId, WeaponRule>>;
  /** Luck rolls unrelated to decisions: building/mech hits resisted at `resistPct`, 0..tremorMax tremors per enemy phase. */
  readonly luck: { readonly resistPct: number; readonly tremorMax: number } | null;
}

/** A shot that pushes what it hits and hurts whatever it hits. */
const SHOVE = { minRange: 1, maxRange: 1, pushTarget: true, pushSides: false, pierces: false, hurtsBuildings: true, hurtsMechs: true };
/** A shot that only damages enemies: no push, no collateral, projectiles ignore everything else. */
const CLEAN = { pushTarget: false, pushSides: false, pierces: true, hurtsBuildings: false, hurtsMechs: false };

const ORIGINAL_WEAPONS: Readonly<Record<WeaponId, WeaponRule>> = {
  'titan-fist': { ...SHOVE, pattern: 'melee', damage: 2 },
  'taurus-cannon': { ...SHOVE, pattern: 'projectile', damage: 1 },
  artemis: { ...SHOVE, pattern: 'arc', damage: 1, minRange: 2, maxRange: 5, pushTarget: false, pushSides: true },
};

const ORIGINAL: VariantRules = {
  gridStart: 4,
  buildings: 7,
  mountains: 2,
  water: 2,
  maxTurns: 5,
  initialEnemies: 3,
  spawnsByTurn: [0, 2, 2, 2, 1, 0],
  enemyHpBonus: 0,
  interactions: true,
  weapons: ORIGINAL_WEAPONS,
  luck: null,
};

export const VARIANT_RULES: Readonly<Record<CalibrationVariant, VariantRules>> = {
  original: ORIGINAL,
  // Hidden resistance rolls shrug off 95% of building/mech hits (the player's protection barely
  // matters) while tremors topple 0-3 random buildings each enemy phase on a fixed schedule;
  // a bigger grid lets the tremor dice, not the play, decide whether it survives.
  luck: { ...ORIGINAL, gridStart: 9, buildings: 10, luck: { resistPct: 95, tremorMax: 3 } },
  // The cannon every mech carries fires a piercing shell: 3 damage (kills any enemy) to the first
  // enemy in line, never hurts buildings or mechs.
  dominant: {
    ...ORIGINAL,
    weapons: { ...ORIGINAL_WEAPONS, 'taurus-cannon': { ...SHOVE, ...CLEAN, pattern: 'projectile', damage: 3, pushTarget: true } },
  },
  trivial: { ...ORIGINAL, gridStart: 9, buildings: 10, maxTurns: 3, initialEnemies: 1, spawnsByTurn: [0, 0, 0, 0, 0, 0] },
  hopeless: { ...ORIGINAL, gridStart: 3, initialEnemies: 5, spawnsByTurn: [0, 3, 3, 3, 2, 0], enemyHpBonus: 2 },
  // No push/collision/redirection: each weapon deals fixed damage to the enemy it targets, nothing else.
  flat: {
    ...ORIGINAL,
    interactions: false,
    weapons: {
      'titan-fist': { ...SHOVE, ...CLEAN, pattern: 'melee', damage: 3 },
      'taurus-cannon': { ...SHOVE, ...CLEAN, pattern: 'projectile', damage: 2, pierces: false },
      artemis: { ...SHOVE, ...CLEAN, pattern: 'arc', damage: 3, minRange: 2, maxRange: 5 },
    },
  },
};

export const KILL_SCORE = 10;
export const GRID_SCORE_PER_TURN = 5;
export const WIN_SCORE = 50;
