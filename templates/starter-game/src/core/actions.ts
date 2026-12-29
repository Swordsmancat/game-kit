import { mixSeed, Rng } from '@game-kit/core';
import { createInitialState, type StarterGameState } from './state';
import content from './rewards.json' with { type: 'json' };

const reward = content.tables.rewards.find(row => row.id === 'roll');

export type GameAction =
  | { readonly kind: 'roll' }
  | { readonly kind: 'reset'; readonly seed?: number };

export type GameEvent =
  | { readonly kind: 'rolled'; readonly turn: number; readonly roll: number; readonly goldGain: number }
  | { readonly kind: 'reset'; readonly seed: number };

export interface ActionOutcome {
  readonly state: StarterGameState;
  readonly events: readonly GameEvent[];
}

/**
 * Pure deterministic reducer: identical `(state, action)` always produces identical `(state, events)`.
 * UI renders `state` and reacts to `events` (SFX, VFX, telemetry) without ever mutating core state directly.
 */
export function applyAction(state: StarterGameState, action: GameAction): ActionOutcome {
  switch (action.kind) {
    case 'roll': {
      const rng = new Rng(mixSeed(state.seed, state.turn, 0x524f4c4c));
      const roll = rng.range(1, 6);
      if (!reward) throw new Error('Missing rewards/roll');
      const goldGain = roll * reward.goldPerPoint;
      const next: StarterGameState = {
        ...state,
        turn: state.turn + 1,
        score: state.score + roll * reward.scorePerPoint,
        gold: state.gold + goldGain,
        lastRoll: roll,
      };
      return {
        state: next,
        events: [{ kind: 'rolled', turn: state.turn, roll, goldGain }],
      };
    }
    case 'reset': {
      const seed = action.seed ?? state.seed;
      return {
        state: createInitialState(seed),
        events: [{ kind: 'reset', seed }],
      };
    }
  }
}
