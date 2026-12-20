/**
 * Spire calibration mini: GameAdapter wiring for headless / replay runs and audit.
 * ZERO DOM / ZERO Node I/O.
 */
import type { AvailableActionsReport, GameAdapter, PacingSample } from '@game-kit/plugin-dev-console/pure';
import { readVariant, VARIANT_PARAMETER } from '../../variants';
import { SPIRE_POLICIES } from './bots';
import { incomingDamage } from './combat';
import { cardEffect } from './content';
import { applyAction, createInitialState, isLegal, isTerminal, listLegalActions, resampleHidden, validateState } from './rules';
import type { SpireAction, SpireEvent, SpireState } from './types';

export interface SpireCheckpoint {
  readonly phase: SpireState['phase'];
  readonly fight: number;
  readonly turn: number;
  readonly hp: number;
  readonly enemyHp: number;
  readonly deckSize: number;
  readonly score: number;
}

function availableReport(state: SpireState): AvailableActionsReport {
  return {
    availableActions: listLegalActions(state).map((action) => ({ kind: action.kind, action })),
    blockedActions: [],
  };
}

function pacing(state: SpireState, stepIndex: number, history: readonly SpireState[]): PacingSample {
  const unblocked = state.phase === 'combat' ? Math.max(0, incomingDamage(state) - state.combat.block) : 0;
  const pressure = Math.min(1, Math.max(0, 1 - (state.hp - unblocked) / state.maxHp));
  const previous = stepIndex > 0 ? history[stepIndex - 1] : undefined;
  return {
    pressure,
    output: state.last.damage,
    synergyTriggered: state.last.synergy,
    burstValue: Math.max(0, state.score - (previous?.score ?? 0)),
    droughtMiss: state.last.drought,
  };
}

export function createCalibrationAdapter(): GameAdapter<SpireState, SpireAction, SpireEvent, SpireCheckpoint> {
  return {
    id: 'cal-spire',
    title: 'Calibration: Spire (deckbuilder act)',
    gameVersion: '0.1.0',
    contentVersion: '0.1.0',
    modes: ['headless', 'replay'],
    defaultScenario: 'standard',
    scenarios: [
      {
        id: 'standard',
        description: 'One act of four fights (two normals, an elite, a boss); HP carries over; 1-of-3 card reward or skip after each fight.',
        origin: 'gameplay',
        defaultSeed: 1,
        createInitialState: (seed, params) => createInitialState(seed, readVariant(params)),
      },
    ],
    actions: [
      { kind: 'play', description: 'Play a card from hand (itemId = card id)', example: { kind: 'play', itemId: 'slash' } },
      { kind: 'end_turn', description: 'End the turn; the enemy executes its telegraphed intent', example: { kind: 'end_turn' } },
      { kind: 'pick', description: 'Take an offered reward card into the deck', example: { kind: 'pick', itemId: 'cleaver' } },
      { kind: 'skip', description: 'Decline the reward to keep the deck lean', example: { kind: 'skip' } },
    ],
    parameters: { version: '0.1.0', parameters: [VARIANT_PARAMETER] },
    policies: SPIRE_POLICIES,
    metrics: [
      { id: 'score', description: '100 per fight won + current-fight progress + HP left on a win', unit: 'pts', higherIsBetter: true, requireCompleted: false, extract: (s) => s.score },
      { id: 'won', description: '1 if the boss fell', unit: 'ratio', higherIsBetter: true, requireCompleted: false, extract: (s) => (s.phase === 'won' ? 1 : 0) },
      { id: 'fightsWon', description: 'Fights cleared (0..4)', unit: 'fights', higherIsBetter: true, requireCompleted: false, extract: (s) => s.fightsWon },
      { id: 'hpLeft', description: 'Player HP at the end of the run', unit: 'hp', higherIsBetter: true, requireCompleted: false, extract: (s) => s.hp },
      { id: 'deckSize', description: 'Cards in the deck at the end of the run', unit: 'cards', requireCompleted: false, extract: (s) => s.deck.length },
    ],
    applyAction: (state, action) => applyAction(state, action),
    summarizeState: (s) => ({
      variant: s.variant,
      phase: s.phase,
      fight: s.fight,
      turn: s.turn,
      hp: s.hp,
      energy: s.combat.energy,
      block: s.combat.block,
      strength: s.combat.strength,
      hand: s.combat.hand.join(','),
      enemy: s.enemy.id,
      enemyHp: s.enemy.hp,
      enemyIntent: s.enemy.intent,
      offer: s.offer.join(','),
      score: s.score,
    }),
    extractCheckpoint: (s) => ({
      phase: s.phase,
      fight: s.fight,
      turn: s.turn,
      hp: s.hp,
      enemyHp: s.enemy.hp,
      deckSize: s.deck.length,
      score: s.score,
    }),
    isTerminal,
    isWin: (s) => s.phase === 'won',
    validateState,
    resampleHidden,
    listAvailableActions: availableReport,
    extractPacing: pacing,
    extractBuildTags: (s) => [...new Set(s.picked)],
    previewAction: (state, action) => {
      if (!isLegal(state, action)) return { legal: false, reason: 'illegal in this phase / hand / energy', deltas: [] };
      if (action.kind !== 'play') return { legal: true, deltas: [] };
      const next = applyAction(state, action).state;
      const effect = cardEffect(state.variant, action.itemId);
      return {
        legal: true,
        deltas: [
          { targetId: state.enemy.id, field: 'hp', before: state.enemy.hp, after: next.enemy.hp, lethal: next.phase !== 'combat' && next.hp > 0 },
          { targetId: 'player', field: 'block', before: state.combat.block, after: next.combat.block },
          { targetId: 'player', field: 'energy', before: state.combat.energy, after: next.combat.energy },
          ...(effect.hpCost > 0 ? [{ targetId: 'player', field: 'hp', before: state.hp, after: next.hp }] : []),
        ],
      };
    },
  };
}
