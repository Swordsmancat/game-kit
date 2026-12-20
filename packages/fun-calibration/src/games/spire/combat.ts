/**
 * Spire calibration mini: combat resolution (card plays, enemy turn, start of player turn).
 * Fight / run transitions live in `rules.ts`; this module only moves numbers inside one fight.
 * ZERO DOM / ZERO Node I/O.
 */
import { cardEffect, ENERGY_PER_TURN, enemyDef, HAND_SIZE, intentAt, TUNING } from './content';
import { drawCards, removeFirst, withRng } from './deck';
import { fate } from './fate';
import type { CardId, EnemyState, Intent, PlayerCombat, SpireEvent, SpireState, StepReport } from './types';

export interface CombatStep {
  readonly state: SpireState;
  readonly events: readonly SpireEvent[];
}

/** Attack damage per hit: base + strength, ×0.75 if the attacker is weak, ×1.5 if the target is vulnerable. */
export function attackDamage(base: number, strengthBonus: number, attackerWeak: boolean, targetVulnerable: boolean): number {
  let damage = base + strengthBonus;
  if (attackerWeak) damage = Math.floor(damage * 0.75);
  if (targetVulnerable) damage = Math.floor(damage * 1.5);
  return Math.max(0, damage);
}

export function intendsAttack(intent: Intent): boolean {
  return intent.damage > 0;
}

/** Damage the telegraphed intent would deal to the player right now, before block. */
export function incomingDamage(state: SpireState): number {
  const { enemy, combat } = state;
  const intent = enemy.intent;
  if (!intendsAttack(intent)) return 0;
  return attackDamage(intent.damage, enemy.strength, enemy.weak > 0, combat.vulnerable > 0) * intent.hits;
}

function absorb(hp: number, block: number, damage: number): { hp: number; block: number } {
  const absorbed = Math.min(block, damage);
  return { hp: hp - (damage - absorbed), block: block - absorbed };
}

/** A fresh hand missed the build: the deck holds reward cards but none was drawn. */
function missedBuild(state: SpireState, hand: readonly CardId[]): boolean {
  return state.picked.length > 0 && !hand.some((id) => state.picked.includes(id));
}

/** Plays one card from hand; the caller guarantees legality. */
export function playCard(state: SpireState, id: CardId): CombatStep {
  const effect = cardEffect(state.variant, id);
  let combat: PlayerCombat = {
    ...state.combat,
    hand: removeFirst(state.combat.hand, id),
    energy: state.combat.energy - effect.cost + effect.energyGain,
  };
  let enemy: EnemyState = state.enemy;
  let synergy = false;
  const hp = state.hp - effect.hpCost;

  combat = { ...combat, block: combat.block + effect.block };

  let dealt = 0;
  if (effect.type === 'attack') {
    const base = effect.damageFromBlock ? combat.block : effect.damage;
    const perHit = attackDamage(base, combat.strength * effect.strengthMult, combat.weak > 0, enemy.vulnerable > 0);
    if (perHit !== effect.damage) synergy = true;
    let enemyHp = enemy.hp;
    let enemyBlock = enemy.block;
    for (let h = 0; h < effect.hits && enemyHp > 0; h += 1) {
      const after = absorb(enemyHp, enemyBlock, perHit);
      dealt += enemyHp - after.hp;
      enemyHp = after.hp;
      enemyBlock = after.block;
    }
    enemy = { ...enemy, hp: Math.max(0, enemyHp), block: enemyBlock };
  }

  let strength = combat.strength + effect.strength;
  if (effect.strengthIfEnemyAttacks > 0 && intendsAttack(enemy.intent)) {
    strength += effect.strengthIfEnemyAttacks;
    synergy = true;
  }
  combat = { ...combat, strength, strengthPerTurn: combat.strengthPerTurn + effect.strengthPerTurn };
  enemy = { ...enemy, vulnerable: enemy.vulnerable + effect.vulnerable, weak: enemy.weak + effect.weak };
  if (effect.type === 'skill' && enemy.enrage > 0) enemy = { ...enemy, strength: enemy.strength + enemy.enrage };

  combat = effect.exhaust
    ? { ...combat, exhausted: [...combat.exhausted, id] }
    : { ...combat, discard: [...combat.discard, id] };
  let rng = state.rng;
  if (effect.draw > 0) [combat, rng] = withRng(rng, (r) => drawCards(combat, effect.draw, r));

  const last: StepReport = { damage: dealt, block: effect.block, hpLost: effect.hpCost, synergy, drought: false };
  return {
    state: { ...state, rng, hp, combat, enemy, last },
    events: [{ type: 'play', detail: `${id}: dealt ${dealt}, block +${effect.block}` }],
  };
}

function nextIntent(state: SpireState, enemy: EnemyState): EnemyState {
  const moveCount = enemy.moveCount + 1;
  return { ...enemy, moveCount, intent: intentAt(enemyDef(state.variant, enemy.id, state.seed), moveCount, enemy.cycleOffset) };
}

/** Ends the player turn: discard, enemy executes its intent, then the next player turn starts. */
export function endTurn(state: SpireState): CombatStep {
  let combat: PlayerCombat = {
    ...state.combat,
    hand: [],
    discard: [...state.combat.discard, ...state.combat.hand],
    weak: Math.max(0, state.combat.weak - 1),
    vulnerable: Math.max(0, state.combat.vulnerable - 1),
  };
  let enemy: EnemyState = { ...state.enemy, block: 0 };
  const intent = enemy.intent;
  let hp = state.hp;
  let block = combat.block;
  const events: SpireEvent[] = [];
  let synergy = false;

  if (intendsAttack(intent)) {
    const perHit = attackDamage(intent.damage, enemy.strength, enemy.weak > 0, combat.vulnerable > 0);
    if (perHit !== intent.damage) synergy = true;
    for (let h = 0; h < intent.hits; h += 1) ({ hp, block } = absorb(hp, block, perHit));
    events.push({ type: 'enemy', detail: `${enemy.id} attacks ${perHit}x${intent.hits}` });
  }
  enemy = {
    ...enemy,
    block: intent.block,
    strength: enemy.strength + intent.strength,
    enrage: enemy.enrage + intent.enrage,
    weak: Math.max(0, enemy.weak - 1),
    vulnerable: Math.max(0, enemy.vulnerable - 1),
  };
  combat = { ...combat, weak: combat.weak + intent.weak, vulnerable: combat.vulnerable + intent.vulnerable };

  const tuning = TUNING[state.variant];
  let rng = state.rng;
  if (tuning.chaosMax > 0) {
    const swing = fate(state.seed, state.fight, state.turn).range(-tuning.chaosMax, tuning.chaosMax);
    hp = Math.min(state.maxHp, hp - swing);
    if (swing !== 0) events.push({ type: 'enemy', detail: swing > 0 ? `rubble deals ${swing}` : `spring heals ${-swing}` });
  }
  enemy = nextIntent(state, enemy);

  combat = {
    ...combat,
    block: 0,
    energy: ENERGY_PER_TURN,
    strength: combat.strength + combat.strengthPerTurn,
  };
  [combat, rng] = withRng(rng, (r) => drawCards(combat, HAND_SIZE, r));
  const hpLost = Math.max(0, state.hp - hp);
  const next: SpireState = { ...state, rng, hp, combat, enemy, turn: state.turn + 1 };
  const last: StepReport = { damage: 0, block: 0, hpLost, synergy, drought: hp > 0 && missedBuild(next, combat.hand) };
  return { state: { ...next, last }, events };
}

/** Fresh combat piles for the start of a fight: shuffled deck, full energy, opening hand. */
export function openingCombat(state: SpireState, deck: readonly CardId[]): { combat: PlayerCombat; rng: number; drought: boolean } {
  const [combat, rng] = withRng(state.rng, (r) => {
    const empty: PlayerCombat = {
      draw: [], hand: [], discard: deck.slice(), exhausted: [],
      energy: ENERGY_PER_TURN, block: 0, strength: 0, strengthPerTurn: 0, weak: 0, vulnerable: 0,
    };
    return drawCards(empty, HAND_SIZE, r);
  });
  return { combat, rng, drought: missedBuild(state, combat.hand) };
}
