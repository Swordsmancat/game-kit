/**
 * Pure deterministic gameplay state (ZERO DOM, Electron, or rendering imports).
 * Enforced at compile time by `tsconfig.core.json`.
 */
import type { HostStorageBridge } from '@game-kit/core';
import { createVersionedSaveStore, type VersionedSaveStore } from '@game-kit/plugin-runtime/pure';

export const STARTER_GAME_VERSION = '0.1.0';
export const STARTER_CONTENT_VERSION = 'starter-c1';
export const STARTER_SAVE_FORMAT_VERSION = 1;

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

export function validateStarterGameState(candidate: unknown): StarterGameState | null {
  if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) return null;
  const rec = candidate as Record<string, unknown>;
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
}

export function parseStarterGameState(raw: string): StarterGameState | null {
  try {
    return validateStarterGameState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function createStarterSaveStore(options: {
  readonly key: string;
  readonly getStorage?: () => HostStorageBridge | null;
}): VersionedSaveStore<StarterGameState> {
  return createVersionedSaveStore<StarterGameState>({
    key: options.key,
    formatVersion: STARTER_SAVE_FORMAT_VERSION,
    gameVersion: STARTER_GAME_VERSION,
    contentVersion: STARTER_CONTENT_VERSION,
    validate: validateStarterGameState,
    getStorage: options.getStorage,
  });
}
