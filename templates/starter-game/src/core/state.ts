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

export function parseStarterGameState(raw: string): StarterGameState | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    const rec = parsed as Record<string, unknown>;
    if (
      typeof rec.seed !== 'number' ||
      !Number.isFinite(rec.seed) ||
      typeof rec.turn !== 'number' ||
      !Number.isInteger(rec.turn) ||
      rec.turn < 1 ||
      typeof rec.score !== 'number' ||
      !Number.isFinite(rec.score) ||
      typeof rec.gold !== 'number' ||
      !Number.isFinite(rec.gold)
    ) {
      return null;
    }
    const lastRoll =
      rec.lastRoll === null
        ? null
        : typeof rec.lastRoll === 'number' && Number.isInteger(rec.lastRoll)
          ? rec.lastRoll
          : undefined;
    if (lastRoll === undefined) return null;
    return {
      seed: rec.seed >>> 0,
      turn: rec.turn,
      score: rec.score,
      gold: rec.gold,
      lastRoll,
    };
  } catch {
    return null;
  }
}
