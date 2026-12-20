/**
 * Spire calibration mini: card pool, enemy roster and per-variant tuning.
 * Pure data plus lookups; the rules read everything through `cardEffect` / `enemyDef` / `TUNING`.
 * ZERO DOM / ZERO Node I/O.
 */
import type { CalibrationVariant } from '../../variants';
import { isBlessedRun } from './fate';
import type { CardEffect, CardId, EnemyDef, EnemyId, Intent } from './types';

export const PLAYER_MAX_HP = 80;
export const ENERGY_PER_TURN = 3;
export const HAND_SIZE = 5;
export const MAX_HAND = 10;
export const HEAL_AFTER_FIGHT = 8;
export const OFFER_SIZE = 3;
/** Hard run cap so every policy finishes within the bench's action budget. */
export const MAX_STEPS = 200;

export const STARTER_DECK: readonly CardId[] = [
  'slash', 'slash', 'slash', 'slash', 'slash',
  'guard', 'guard', 'guard', 'guard',
  'crush',
];

/** Cards offered after fights (starter cards are never offered). */
export const REWARD_POOL: readonly CardId[] = [
  'cleaver', 'rage', 'fury', 'feint', 'twinCut', 'shieldBash',
  'ironWall', 'brace', 'hamstring', 'bloodPact', 'fortress', 'pommel',
];

export const ACT: readonly EnemyId[] = ['zealot', 'maw', 'brute', 'warden'];

const BLANK: CardEffect = {
  type: 'attack', cost: 1, damage: 0, hits: 1, strengthMult: 1, damageFromBlock: false, block: 0,
  draw: 0, energyGain: 0, hpCost: 0, strength: 0, strengthIfEnemyAttacks: 0, strengthPerTurn: 0,
  vulnerable: 0, weak: 0, exhaust: false,
};

function card(fields: Partial<CardEffect>): CardEffect {
  return { ...BLANK, ...fields };
}

/** Faithful card text: statuses, strength scaling, conditionals, draw / energy and exhaust. */
const ORIGINAL_CARDS: Readonly<Record<CardId, CardEffect>> = {
  slash: card({ damage: 6 }),
  guard: card({ type: 'skill', block: 5 }),
  crush: card({ cost: 2, damage: 8, vulnerable: 2 }),
  cleaver: card({ cost: 2, damage: 14, strengthMult: 3 }),
  rage: card({ type: 'power', strength: 2, exhaust: true }),
  fury: card({ type: 'power', cost: 3, strengthPerTurn: 2, exhaust: true }),
  feint: card({ type: 'skill', strengthIfEnemyAttacks: 3 }),
  twinCut: card({ damage: 5, hits: 2 }),
  shieldBash: card({ damageFromBlock: true }),
  ironWall: card({ damage: 5, block: 5 }),
  brace: card({ type: 'skill', block: 8, draw: 1 }),
  hamstring: card({ cost: 2, damage: 12, weak: 2 }),
  bloodPact: card({ type: 'skill', cost: 0, hpCost: 5, energyGain: 2, draw: 2, exhaust: true }),
  fortress: card({ type: 'skill', cost: 2, block: 25, exhaust: true }),
  pommel: card({ damage: 9, draw: 1 }),
};

/**
 * `flat`: every card deals / blocks a fixed amount, independent of other cards and state.
 * No statuses, strength, scaling, conditionals, draw, energy or exhaust; numbers retuned to the
 * original card's typical worth.
 */
const FLAT_CARDS: Readonly<Record<CardId, CardEffect>> = {
  slash: card({ damage: 6 }),
  guard: card({ type: 'skill', block: 5 }),
  crush: card({ cost: 2, damage: 13 }),
  cleaver: card({ cost: 2, damage: 18 }),
  rage: card({ type: 'power', damage: 8 }),
  fury: card({ type: 'power', cost: 3, damage: 26 }),
  feint: card({ type: 'skill', block: 7 }),
  twinCut: card({ damage: 10 }),
  shieldBash: card({ damage: 7 }),
  ironWall: card({ damage: 5, block: 5 }),
  brace: card({ type: 'skill', block: 10 }),
  hamstring: card({ cost: 2, damage: 12, block: 4 }),
  bloodPact: card({ type: 'skill', cost: 0, damage: 7, hpCost: 3 }),
  fortress: card({ type: 'skill', cost: 2, block: 22 }),
  pommel: card({ damage: 10 }),
};

/** `dominant`: the starter attack outclasses every other card in every situation. */
const DOMINANT_SLASH: CardEffect = card({ damage: 13, strengthMult: 3, block: 8, strength: 1, draw: 1 });

export function cardEffect(variant: CalibrationVariant, id: CardId): CardEffect {
  if (variant === 'flat') return FLAT_CARDS[id];
  if (variant === 'dominant' && id === 'slash') return DOMINANT_SLASH;
  return ORIGINAL_CARDS[id];
}

function move(fields: Partial<Intent>): Intent {
  return { damage: 0, hits: 1, block: 0, strength: 0, weak: 0, vulnerable: 0, enrage: 0, ...fields };
}

const ORIGINAL_ENEMIES: Readonly<Record<EnemyId, EnemyDef>> = {
  zealot: {
    id: 'zealot', maxHp: 48,
    opening: [move({ strength: 3 })],
    cycle: [move({ damage: 6, strength: 2 })],
  },
  maw: {
    id: 'maw', maxHp: 52,
    opening: [],
    cycle: [move({ damage: 12 }), move({ damage: 7, block: 6 }), move({ strength: 3, block: 6 })],
  },
  brute: {
    id: 'brute', maxHp: 80,
    opening: [move({ enrage: 2 })],
    cycle: [move({ damage: 12 }), move({ damage: 12 }), move({ damage: 6, vulnerable: 2 })],
  },
  warden: {
    id: 'warden', maxHp: 98,
    opening: [],
    cycle: [
      move({ damage: 7, hits: 2 }),
      move({ block: 12, strength: 3 }),
      move({ damage: 16 }),
      move({ damage: 6, weak: 2, vulnerable: 2 }),
    ],
  },
};

/** `flat` enemies: buffs and debuffs replaced by fixed attacks / block of similar average worth. */
const FLAT_ENEMIES: Readonly<Record<EnemyId, EnemyDef>> = {
  zealot: {
    id: 'zealot', maxHp: 48,
    opening: [move({ block: 6 })],
    cycle: [move({ damage: 12 })],
  },
  maw: {
    id: 'maw', maxHp: 52,
    opening: [],
    cycle: [move({ damage: 14 }), move({ damage: 9, block: 6 }), move({ damage: 6, block: 6 })],
  },
  brute: {
    id: 'brute', maxHp: 80,
    opening: [move({ damage: 8 })],
    cycle: [move({ damage: 14 }), move({ damage: 14 }), move({ damage: 9 })],
  },
  warden: {
    id: 'warden', maxHp: 105,
    opening: [],
    cycle: [
      move({ damage: 8, hits: 2 }),
      move({ damage: 5, block: 12 }),
      move({ damage: 19 }),
      move({ damage: 10 }),
    ],
  },
};

export interface VariantTuning {
  readonly enemyHpScale: number;
  readonly enemyDamageScale: number;
  /** `luck`: HP swing rolled each enemy turn in [-chaosMax, chaosMax] (unblockable hit or heal), independent of play. */
  readonly chaosMax: number;
}

const NEUTRAL: VariantTuning = { enemyHpScale: 1, enemyDamageScale: 1, chaosMax: 0 };

export const TUNING: Readonly<Record<CalibrationVariant, VariantTuning>> = {
  original: NEUTRAL,
  dominant: NEUTRAL,
  flat: NEUTRAL,
  luck: { ...NEUTRAL, chaosMax: 6 },
  trivial: { ...NEUTRAL, enemyHpScale: 0.25, enemyDamageScale: 0.3 },
  hopeless: { ...NEUTRAL, enemyHpScale: 1.45, enemyDamageScale: 1.4 },
};

/** `luck`: a per-run fate coin (see `fate.ts`) picks feeble or overwhelming enemies for the whole act. */
const LUCK_BLESSED: VariantTuning = { enemyHpScale: 0.3, enemyDamageScale: 0.35, chaosMax: 6 };
const LUCK_CURSED: VariantTuning = { enemyHpScale: 1.5, enemyDamageScale: 1.45, chaosMax: 6 };

/** Scales a move's threat (damage, strength gain, enrage); zero stays zero, non-zero stays ≥ 1. */
function scaleIntent(intent: Intent, scale: number): Intent {
  if (scale === 1) return intent;
  const scaled = (value: number): number => (value === 0 ? 0 : Math.max(1, Math.round(value * scale)));
  return { ...intent, damage: scaled(intent.damage), strength: scaled(intent.strength), enrage: scaled(intent.enrage) };
}

function scaleEnemy(def: EnemyDef, tuning: VariantTuning): EnemyDef {
  return {
    id: def.id,
    maxHp: Math.max(1, Math.round(def.maxHp * tuning.enemyHpScale)),
    opening: def.opening.map((i) => scaleIntent(i, tuning.enemyDamageScale)),
    cycle: def.cycle.map((i) => scaleIntent(i, tuning.enemyDamageScale)),
  };
}

type EnemyTable = Readonly<Record<EnemyId, EnemyDef>>;

function buildEnemyTable(base: EnemyTable, tuning: VariantTuning): EnemyTable {
  return {
    zealot: scaleEnemy(base.zealot, tuning),
    maw: scaleEnemy(base.maw, tuning),
    brute: scaleEnemy(base.brute, tuning),
    warden: scaleEnemy(base.warden, tuning),
  };
}

const ENEMY_TABLES: Readonly<Record<Exclude<CalibrationVariant, 'luck'>, EnemyTable>> = {
  original: buildEnemyTable(ORIGINAL_ENEMIES, TUNING.original),
  dominant: buildEnemyTable(ORIGINAL_ENEMIES, TUNING.dominant),
  trivial: buildEnemyTable(ORIGINAL_ENEMIES, TUNING.trivial),
  hopeless: buildEnemyTable(ORIGINAL_ENEMIES, TUNING.hopeless),
  flat: buildEnemyTable(FLAT_ENEMIES, TUNING.flat),
};
const BLESSED_TABLE = buildEnemyTable(ORIGINAL_ENEMIES, LUCK_BLESSED);
const CURSED_TABLE = buildEnemyTable(ORIGINAL_ENEMIES, LUCK_CURSED);

/** Enemy stats for a run; `luck` runs get the table their seed's fate coin chose. */
export function enemyDef(variant: CalibrationVariant, id: EnemyId, seed: number): EnemyDef {
  if (variant === 'luck') return (isBlessedRun(seed) ? BLESSED_TABLE : CURSED_TABLE)[id];
  return ENEMY_TABLES[variant][id];
}

export function intentAt(def: EnemyDef, moveCount: number, cycleOffset: number): Intent {
  if (moveCount < def.opening.length) return def.opening[moveCount]!;
  return def.cycle[(cycleOffset + moveCount - def.opening.length) % def.cycle.length]!;
}
