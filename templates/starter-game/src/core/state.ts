/**
 * Pure deterministic gameplay state (ZERO DOM, Electron, or rendering imports).
 * Enforced at compile time by `tsconfig.core.json`.
 */
export interface StarterGameState {
  readonly seed: number;
  readonly turn: number;
  readonly score: number;
  readonly gold: number;
  readonly lastRoll: number | null;
}

export function createInitialState(seed = 42): StarterGameState {
  return {
    seed: seed >>> 0,
    turn: 1,
    score: 0,
    gold: 10,
    lastRoll: null,
  };
}
