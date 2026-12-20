/**
 * Spire calibration mini: state, action, event and content types.
 * ZERO DOM / ZERO Node I/O.
 */
import type { CalibrationVariant } from '../../variants';

export const CARD_IDS = [
  'slash',
  'guard',
  'crush',
  'cleaver',
  'rage',
  'fury',
  'feint',
  'twinCut',
  'shieldBash',
  'ironWall',
  'brace',
  'hamstring',
  'bloodPact',
  'fortress',
  'pommel',
] as const;
export type CardId = (typeof CARD_IDS)[number];

export type CardType = 'attack' | 'skill' | 'power';

/** Effective card effect under one variant, exactly as the player reads it. */
export interface CardEffect {
  readonly type: CardType;
  readonly cost: number;
  /** Base damage per hit before strength / weak / vulnerable. */
  readonly damage: number;
  readonly hits: number;
  /** Strength multiplier on each hit (1 normally, 3 for a heavy blade). */
  readonly strengthMult: number;
  /** Damage equals the player's current block instead of `damage`. */
  readonly damageFromBlock: boolean;
  readonly block: number;
  readonly draw: number;
  readonly energyGain: number;
  readonly hpCost: number;
  readonly strength: number;
  /** Strength gained only when the enemy currently intends to attack. */
  readonly strengthIfEnemyAttacks: number;
  /** Strength gained at the start of every later player turn this combat. */
  readonly strengthPerTurn: number;
  readonly vulnerable: number;
  readonly weak: number;
  readonly exhaust: boolean;
}

/** One telegraphed enemy move. Damage is the base per hit before strength / weak / vulnerable. */
export interface Intent {
  readonly damage: number;
  readonly hits: number;
  readonly block: number;
  readonly strength: number;
  readonly weak: number;
  readonly vulnerable: number;
  /** From now on the enemy gains this much strength whenever the player plays a skill. */
  readonly enrage: number;
}

export type EnemyId = 'zealot' | 'maw' | 'brute' | 'warden';

export interface EnemyDef {
  readonly id: EnemyId;
  readonly maxHp: number;
  /** Moves used once, in order, at the start of the fight. */
  readonly opening: readonly Intent[];
  /** Moves cycled afterwards, starting at a seeded offset. */
  readonly cycle: readonly Intent[];
}

export interface EnemyState {
  readonly id: EnemyId;
  readonly hp: number;
  readonly maxHp: number;
  readonly block: number;
  readonly strength: number;
  readonly weak: number;
  readonly vulnerable: number;
  readonly enrage: number;
  /** Moves already taken this fight. */
  readonly moveCount: number;
  readonly cycleOffset: number;
  readonly intent: Intent;
}

export interface PlayerCombat {
  readonly draw: readonly CardId[];
  readonly hand: readonly CardId[];
  readonly discard: readonly CardId[];
  readonly exhausted: readonly CardId[];
  readonly energy: number;
  readonly block: number;
  readonly strength: number;
  readonly strengthPerTurn: number;
  readonly weak: number;
  readonly vulnerable: number;
}

export type SpirePhase = 'combat' | 'reward' | 'won' | 'lost';

/** What the most recent action did; feeds pacing diagnostics. */
export interface StepReport {
  readonly damage: number;
  readonly block: number;
  readonly hpLost: number;
  /** A status, scaling or conditional interaction changed this step's numbers. */
  readonly synergy: boolean;
  /** A fresh hand or reward offer held nothing useful. */
  readonly drought: boolean;
}

export interface SpireState {
  readonly variant: CalibrationVariant;
  readonly seed: number;
  readonly rng: number;
  readonly phase: SpirePhase;
  /** Index into the act's fight list (0-based). */
  readonly fight: number;
  readonly fightsWon: number;
  readonly turn: number;
  readonly steps: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly deck: readonly CardId[];
  readonly picked: readonly CardId[];
  readonly offer: readonly CardId[];
  readonly combat: PlayerCombat;
  readonly enemy: EnemyState;
  readonly score: number;
  readonly last: StepReport;
}

export type SpireAction =
  | { readonly kind: 'play'; readonly itemId: CardId }
  | { readonly kind: 'end_turn' }
  | { readonly kind: 'pick'; readonly itemId: CardId }
  | { readonly kind: 'skip' };

export interface SpireEvent {
  readonly type: 'play' | 'enemy' | 'fight_won' | 'run_won' | 'run_lost' | 'reward';
  readonly detail: string;
}
