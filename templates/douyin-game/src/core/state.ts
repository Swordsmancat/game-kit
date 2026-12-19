/**
 * Pure deterministic gameplay state (ZERO DOM, PixiJS, or Douyin `tt` imports).
 * Enforced at compile time by `tsconfig.core.json` and `npm run check:boundaries`.
 */
import type { HostStorageBridge } from '@game-kit/core';
import { createVersionedSaveStore, type VersionedSaveStore } from '@game-kit/plugin-runtime/pure';

export const DOUYIN_TEMPLATE_VERSION = '0.1.0';
export const DOUYIN_TEMPLATE_CONTENT_VERSION = 'douyin-c1';
export const DOUYIN_TEMPLATE_SAVE_FORMAT_VERSION = 1;

export interface DouyinGameState {
  readonly seed: number;
  readonly round: number;
  readonly score: number;
  readonly bestScore: number;
  readonly energy: number;
  readonly lastRoll: number | null;
  readonly sidebarRewardClaimed: boolean;
}

export function createInitialDouyinState(seed = 101): DouyinGameState {
  return {
    seed: seed >>> 0,
    round: 1,
    score: 0,
    bestScore: 0,
    energy: 5,
    lastRoll: null,
    sidebarRewardClaimed: false,
  };
}

export function validateDouyinGameState(candidate: unknown): DouyinGameState | null {
  if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) return null;
  const rec = candidate as Record<string, unknown>;
  if (
    typeof rec['seed'] !== 'number' ||
    !Number.isFinite(rec['seed']) ||
    typeof rec['round'] !== 'number' ||
    !Number.isInteger(rec['round']) ||
    rec['round'] < 1 ||
    typeof rec['score'] !== 'number' ||
    !Number.isFinite(rec['score']) ||
    typeof rec['bestScore'] !== 'number' ||
    !Number.isFinite(rec['bestScore']) ||
    typeof rec['energy'] !== 'number' ||
    !Number.isInteger(rec['energy']) ||
    rec['energy'] < 0 ||
    typeof rec['sidebarRewardClaimed'] !== 'boolean'
  ) {
    return null;
  }
  const lastRoll =
    rec['lastRoll'] === null
      ? null
      : typeof rec['lastRoll'] === 'number' && Number.isInteger(rec['lastRoll'])
        ? rec['lastRoll']
        : undefined;
  if (lastRoll === undefined) return null;
  return {
    seed: rec['seed'] >>> 0,
    round: rec['round'],
    score: rec['score'],
    bestScore: rec['bestScore'],
    energy: rec['energy'],
    lastRoll,
    sidebarRewardClaimed: rec['sidebarRewardClaimed'],
  };
}

export function createDouyinSaveStore(options: {
  readonly key: string;
  readonly getStorage?: () => HostStorageBridge | null;
}): VersionedSaveStore<DouyinGameState> {
  return createVersionedSaveStore<DouyinGameState>({
    key: options.key,
    formatVersion: DOUYIN_TEMPLATE_SAVE_FORMAT_VERSION,
    gameVersion: DOUYIN_TEMPLATE_VERSION,
    contentVersion: DOUYIN_TEMPLATE_CONTENT_VERSION,
    validate: validateDouyinGameState,
    getStorage: options.getStorage,
  });
}
