/**
 * Into the Breach calibration mini: shared value types. Pure data, no logic.
 * ZERO DOM / ZERO Node I/O.
 */
import type { CalibrationVariant } from '../../variants';

export const BOARD_SIZE = 6;
export const TILE_COUNT = BOARD_SIZE * BOARD_SIZE;

/** Terrain codes: 0 ground, 1 building (1 hp, feeds the grid), 2 mountain, 3 water. */
export const GROUND = 0;
export const BUILDING = 1;
export const MOUNTAIN = 2;
export const WATER = 3;
export type Terrain = typeof GROUND | typeof BUILDING | typeof MOUNTAIN | typeof WATER;

/** 0 up, 1 right, 2 down, 3 left. */
export type Dir = 0 | 1 | 2 | 3;
export const DIRS: readonly Dir[] = [0, 1, 2, 3];
export const DIR_NAMES = ['up', 'right', 'down', 'left'] as const;

export type MechId = 'alpha' | 'bravo' | 'charlie';
export type WeaponId = 'titan-fist' | 'taurus-cannon' | 'artemis';
export type EnemyType = 'crawler' | 'spitter' | 'lobber';

export interface Unit {
  /** Mech id or `e<n>` for enemies. */
  readonly id: string;
  readonly side: 'mech' | 'enemy';
  readonly type: MechId | EnemyType;
  readonly pos: number;
  readonly hp: number;
  /** Mechs: already moved + fired this turn. Enemies: always false. */
  readonly acted: boolean;
  /** Enemies: telegraphed attack direction, relative to the enemy (moves with it when pushed). Mechs: -1. */
  readonly dir: Dir | -1;
  /** Interaction-free rules only: absolute building tile locked at planning time, else -1. */
  readonly lockTile: number;
  /** Interaction-free rules only: mech id locked at planning time, else null. */
  readonly lockMech: string | null;
}

/** Cumulative run statistics (rule interactions that fired, content used). */
export interface BreachStats {
  readonly collisions: number;
  readonly drowned: number;
  readonly friendlyFire: number;
  readonly redirects: number;
  readonly spawnsBlocked: number;
  readonly buildingsLost: number;
  readonly weaponsUsed: Readonly<Record<WeaponId, number>>;
}

/** What the most recent action did (pacing hooks read this). */
export interface StepReport {
  readonly kind: 'start' | 'act' | 'end-turn';
  readonly scoreGain: number;
  /** Enemy hp removed this step. */
  readonly damage: number;
  /** Telegraphed building hits removed by this step (negative when it added threats). */
  readonly threatsRemoved: number;
  /** Rule interactions fired this step: collisions, drownings, friendly fire, redirects, blocked spawns. */
  readonly interactions: number;
}

export interface BreachState {
  readonly variant: CalibrationVariant;
  readonly seed: number;
  /** Counter mixed with `seed` for each random phase. */
  readonly rngStep: number;
  /** Separate stream for luck-variant rolls (building resistance, tremors). */
  readonly luckSeed: number;
  readonly turn: number;
  readonly maxTurns: number;
  readonly phase: 'play' | 'won' | 'lost';
  readonly tiles: readonly Terrain[];
  readonly units: readonly Unit[];
  /** Telegraphed emergence tiles resolved at the end of this turn. */
  readonly spawns: readonly number[];
  readonly nextEnemyId: number;
  readonly grid: number;
  readonly gridStart: number;
  readonly score: number;
  readonly kills: number;
  readonly stats: BreachStats;
  readonly last: StepReport;
}

export type BreachAction =
  | {
      readonly kind: 'act';
      readonly mechId: MechId;
      /** Tile the mech moves to before firing (its own tile = stay). */
      readonly to: number;
      readonly dir: Dir;
      /** Artillery distance; 1 for melee and projectile weapons. */
      readonly range: number;
      readonly itemId: WeaponId;
    }
  | {
      /** Move without firing (the mech is spent for the turn). */
      readonly kind: 'move';
      readonly mechId: MechId;
      readonly to: number;
    }
  | { readonly kind: 'end-turn' };

export type MechAction = Exclude<BreachAction, { kind: 'end-turn' }>;

export interface BreachEvent {
  readonly type:
    | 'rejected'
    | 'move'
    | 'fire'
    | 'push'
    | 'collision'
    | 'drown'
    | 'damage'
    | 'killed'
    | 'building-destroyed'
    | 'resisted'
    | 'enemy-attack'
    | 'spawn'
    | 'spawn-blocked'
    | 'tremor'
    | 'won'
    | 'lost';
  readonly unitId?: string;
  readonly tile?: number;
  readonly amount?: number;
  readonly reason?: string;
}
