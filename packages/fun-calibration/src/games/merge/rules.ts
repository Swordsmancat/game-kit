/**
 * Merge (合成大西瓜 mini) run rules: initial state, one drop per action, end conditions.
 * Randomness (piece draws, luck-variant fate rolls) is drawn a fixed number of times per drop so
 * the RNG stream never depends on the player's choice. ZERO DOM / ZERO Node I/O.
 */
import { Rng, mixSeed } from '@game-kit/core';
import type { CalibrationVariant } from '../../variants';
import { jarMass, placePiece } from './board';
import { COLUMNS, DROP_TIERS, OPENING, VARIANT_RULES, WIN_BONUS, type MergeRules } from './content';
import type { DropRecord, MergeAction, MergeEvent, MergeState, Placement } from './types';

function draw(rngState: number, n: number): { readonly value: number; readonly next: number } {
  return { value: new Rng(rngState).int(n), next: mixSeed(rngState, 0x9e3779b9) };
}

export function createInitialState(seed: number, variant: CalibrationVariant): MergeState {
  return {
    variant,
    seed,
    rngState: mixSeed(seed, 0x6d657267),
    jar: Array.from({ length: COLUMNS }, () => []),
    current: OPENING[0]!,
    next: OPENING[1]!,
    dropsUsed: 0,
    score: 0,
    phase: 'play',
    endReason: null,
    maxTier: 0,
    createdMask: 0,
    totalMerges: 0,
    maxChain: 0,
    last: null,
  };
}

/**
 * Redraws the hidden future: `rngState` drives every piece after the shown `next` preview and
 * every luck-variant fate roll. Replace the original seed too, since it reproduces the stream.
 */
export function resampleHidden(state: MergeState, seed: number): MergeState {
  return { ...state, seed, rngState: mixSeed(seed, 0x72657361) };
}

export function rulesOf(state: MergeState): MergeRules {
  return VARIANT_RULES[state.variant];
}

/** Deterministic, gust-free result of dropping the piece in hand into `column`. */
export function previewDrop(state: MergeState, column: number): Placement {
  return placePiece(state.jar, state.current, column, rulesOf(state));
}

/** Fraction of the way to the win condition, in [0, 1]. */
export function progressOf(state: MergeState): number {
  const rules = rulesOf(state);
  if (rules.flat) return Math.min(1, state.score / rules.flatTargetScore);
  if (state.phase === 'won') return 1;
  return Math.min(1, jarMass(state.jar) / 2 ** (rules.targetTier - 1));
}

export function listDropActions(state: MergeState): readonly MergeAction[] {
  if (state.phase !== 'play') return [];
  return Array.from({ length: COLUMNS }, (_, decision) => ({ kind: 'drop', decision }));
}

export function applyDrop(state: MergeState, action: MergeAction): { state: MergeState; events: MergeEvent[] } {
  if (state.phase !== 'play') return { state, events: [{ type: 'ignored', reason: `run is ${state.phase}` }] };
  const chosen = action.decision;
  if (!Number.isInteger(chosen) || chosen < 0 || chosen >= COLUMNS) {
    return { state, events: [{ type: 'ignored', reason: `column ${String(chosen)} out of range` }] };
  }
  const rules = rulesOf(state);
  const drawn = draw(state.rngState, DROP_TIERS);
  let rngState = drawn.next;
  const nextPiece = OPENING[state.dropsUsed + 2] ?? drawn.value + 1;
  let fate = 1000;
  if (rules.fatePerMille > 0) {
    const roll = draw(rngState, 1000);
    rngState = roll.next;
    fate = roll.value;
  }

  const placed = placePiece(state.jar, state.current, chosen, rules);
  const dropsUsed = state.dropsUsed + 1;
  let score = state.score + placed.points;
  const events: MergeEvent[] = [{ type: 'drop', chosen, landed: placed.landed, tier: state.current }];
  if (placed.merges > 0) {
    events.push({ type: 'merge', merges: placed.merges, points: placed.points, topTier: placed.topCreated });
  }

  let phase: MergeState['phase'] = 'play';
  let endReason: MergeState['endReason'] = null;
  const reachedTarget = rules.flat ? score >= rules.flatTargetScore : placed.topCreated >= rules.targetTier;
  if (reachedTarget) {
    phase = 'won';
    endReason = 'target';
    score += WIN_BONUS;
  } else if (placed.overflow) {
    phase = 'lost';
    endReason = 'overflow';
  } else if (fate < rules.fatePerMille) {
    phase = 'won';
    endReason = 'sky-melon';
    score += WIN_BONUS;
  } else if (fate < 2 * rules.fatePerMille) {
    phase = 'lost';
    endReason = 'quake';
  } else if (dropsUsed >= rules.dropBudget) {
    phase = 'lost';
    endReason = 'budget';
  }
  if (phase !== 'play') events.push({ type: 'end', phase, reason: endReason! });

  const maxTier = Math.max(state.maxTier, state.current, placed.topCreated);
  const last: DropRecord = {
    chosen,
    landed: placed.landed,
    tier: state.current,
    merges: placed.merges,
    gain: score - state.score,
  };
  return {
    state: {
      ...state,
      rngState,
      jar: placed.jar,
      current: state.next,
      next: nextPiece,
      dropsUsed,
      score,
      phase,
      endReason,
      maxTier,
      createdMask: state.createdMask | placed.createdMask,
      totalMerges: state.totalMerges + placed.merges,
      maxChain: Math.max(state.maxChain, placed.merges),
      last,
    },
    events,
  };
}
