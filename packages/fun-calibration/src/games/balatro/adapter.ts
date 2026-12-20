/**
 * Mini-Balatro calibration adapter: wires the pure rules, policies, metrics and pacing hooks into
 * the dev-console `GameAdapter` contract. ZERO DOM / ZERO Node I/O.
 */
import type { AvailableActionsReport, GameAdapter, PacingSample } from '@game-kit/plugin-dev-console/pure';
import { createHumanizedPolicy } from '@game-kit/sim-tools';
import { VARIANT_PARAMETER, readVariant } from '../../variants';
import { HANDS_PER_BLIND, TOTAL_BLINDS } from './content';
import { heuristicPolicy, naivePolicy, randomPolicy, scoreBalatroActions } from './bots';
import { applyAction, createInitialState, listActions, resampleHidden, scoringContext } from './rules';
import { scorePlay } from './scoring';
import type { BalatroAction, BalatroEvent, BalatroState } from './types';
import { validateBalatroState } from './validate';

export interface BalatroCheckpoint {
  readonly phase: BalatroState['phase'];
  readonly blindIndex: number;
  readonly blindsCleared: number;
  readonly roundScore: number;
  readonly money: number;
  readonly totalChips: number;
  readonly jokers: readonly string[];
}

/** Run result: 100 per cleared blind plus the fraction of the blind that ended the run. */
export function runProgress(state: BalatroState): number {
  const partial = state.phase === 'lost' ? Math.floor((100 * Math.min(1, state.roundScore / state.target))) : 0;
  return state.blindsCleared * 100 + partial;
}

function actionLabel(action: BalatroAction): string {
  if (action.kind === 'play' || action.kind === 'discard') return `${action.kind} ${action.decision} [${action.cards.join(',')}]`;
  if (action.kind === 'buy') return `buy ${action.itemId}`;
  return action.kind;
}

function availableReport(state: BalatroState): AvailableActionsReport {
  return {
    availableActions: listActions(state).map((action) => ({ kind: action.kind, action, label: actionLabel(action) })),
    blockedActions: [],
  };
}

function pacing(state: BalatroState): PacingSample {
  let pressure = 0.2;
  if (state.phase === 'lost') pressure = 1;
  else if (state.phase === 'won') pressure = 0;
  else if (state.phase === 'blind') {
    const behind = Math.max(0, state.target - state.roundScore) / state.target;
    pressure = Math.max(0, Math.min(1, 0.5 + behind - state.handsLeft / HANDS_PER_BLIND));
  }
  return {
    pressure,
    output: state.lastGain / state.target,
    synergyTriggered: state.lastPlay?.synergy === true,
    burstValue: state.lastGain,
    droughtMiss: state.lastDrought,
  };
}

export function createCalibrationAdapter(): GameAdapter<BalatroState, BalatroAction, BalatroEvent, BalatroCheckpoint> {
  return {
    id: 'cal-balatro',
    title: 'Mini Balatro (fun calibration)',
    gameVersion: '0.1.0',
    contentVersion: '0.1.0',
    modes: ['headless', 'replay'],
    defaultScenario: 'standard',
    scenarios: [
      {
        id: 'standard',
        description: '32-card deck, 3 antes x (small, big, boss) blinds; poker hands score chips x mult, jokers rewrite the formula.',
        origin: 'gameplay',
        defaultSeed: 1,
        createInitialState: (seed, params) => createInitialState(seed, readVariant(params)),
      },
    ],
    actions: [
      { kind: 'play', description: 'Play 1-5 hand cards forming the named poker hand', example: { kind: 'play', decision: 'pair', cards: [3, 11] } },
      { kind: 'discard', description: 'Discard toward a plan and redraw', example: { kind: 'discard', decision: 'chase-flush', cards: [0, 9] } },
      { kind: 'buy', description: 'Buy an offered joker', example: { kind: 'buy', itemId: 'jolly' } },
      { kind: 'reroll', description: 'Pay to reroll the shop offers', example: { kind: 'reroll' } },
      { kind: 'leave', description: 'Leave the shop for the next blind', example: { kind: 'leave' } },
    ],
    parameters: { version: '0.1.0', parameters: [VARIANT_PARAMETER] },
    policies: [
      naivePolicy,
      randomPolicy,
      {
        ...createHumanizedPolicy(heuristicPolicy, {
          id: 'softmax-human',
          softmaxTemperature: 12,
          evalNoiseStdDev: 6,
          scoreActions: (state, _step, rng) => scoreBalatroActions(state, rng),
        }),
        description: 'Noisy human-like player sampling the heuristic action values through a softmax.',
      },
      heuristicPolicy,
    ],
    metrics: [
      { id: 'score', description: '100 per cleared blind plus partial progress on the losing blind', unit: 'pts', higherIsBetter: true, requireCompleted: false, extract: runProgress },
      { id: 'won', description: '1 if every blind was cleared', unit: 'ratio', higherIsBetter: true, requireCompleted: false, extract: (s) => (s.phase === 'won' ? 1 : 0) },
      { id: 'blindsCleared', description: `Blinds cleared (0..${TOTAL_BLINDS})`, unit: 'blinds', higherIsBetter: true, requireCompleted: false, extract: (s) => s.blindsCleared },
      { id: 'totalChips', description: 'Points scored over the whole run', unit: 'pts', higherIsBetter: true, requireCompleted: false, extract: (s) => s.totalChips },
      { id: 'jokers', description: 'Jokers owned at the end', unit: 'jokers', higherIsBetter: true, requireCompleted: false, extract: (s) => s.jokers.length },
    ],
    applyAction: (state, action) => applyAction(state, action),
    summarizeState: (s) => ({
      variant: s.variant,
      phase: s.phase,
      blindIndex: s.blindIndex,
      target: s.target,
      roundScore: s.roundScore,
      handsLeft: s.handsLeft,
      discardsLeft: s.discardsLeft,
      debuffedSuit: s.debuffedSuit,
      hand: s.hand,
      money: s.money,
      jokers: s.jokers.map((slot) => slot.id),
      shop: s.shop,
      score: runProgress(s),
    }),
    extractCheckpoint: (s) => ({
      phase: s.phase,
      blindIndex: s.blindIndex,
      blindsCleared: s.blindsCleared,
      roundScore: s.roundScore,
      money: s.money,
      totalChips: s.totalChips,
      jokers: s.jokers.map((slot) => slot.id),
    }),
    isTerminal: (s) => s.phase === 'won' || s.phase === 'lost',
    isWin: (s) => s.phase === 'won',
    validateState: validateBalatroState,
    resampleHidden,
    listAvailableActions: availableReport,
    extractPacing: pacing,
    extractBuildTags: (s) => s.jokers.map((slot) => slot.id),
    previewAction: (state, action) => {
      try {
        applyAction(state, action);
      } catch (error) {
        if (error instanceof RangeError) return { legal: false, reason: error.message, deltas: [] };
        throw error;
      }
      if (action.kind !== 'play') return { legal: true, deltas: [] };
      const scored = scorePlay(scoringContext(state), action.cards);
      return {
        legal: true,
        deltas: [
          {
            targetId: 'blind',
            field: 'roundScore',
            before: state.roundScore,
            after: state.roundScore + scored.score,
            tag: scored.synergy ? 'synergy' : 'positive',
          },
        ],
      };
    },
  };
}
