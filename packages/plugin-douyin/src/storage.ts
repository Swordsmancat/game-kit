import { createMemoryStorage, createNamespacedStorage, type HostStorageBridge } from '@game-kit/core';
import { getDouyinGlobal, type DouyinGlobal } from './ttTypes';

export interface DouyinStorageOptions {
  /** Optional key prefix (e.g. `'mygame_'`). */
  readonly prefix?: string;
  /** Optional fallback storage when neither Douyin `tt` nor browser `localStorage` is available. */
  readonly fallback?: HostStorageBridge;
  /** Explicit `tt` global for testing/DI. */
  readonly tt?: DouyinGlobal;
}

function hasDouyinStorage(tt: DouyinGlobal | undefined): tt is DouyinGlobal {
  return (
    Boolean(tt) &&
    typeof tt?.createCanvas === 'function' &&
    typeof tt.getStorageSync === 'function' &&
    typeof tt.setStorageSync === 'function'
  );
}

function resolveBrowserStorage(): HostStorageBridge | null {
  try {
    const root: Record<string, unknown> = globalThis;
    const ls = root['localStorage'];
    if (
      ls &&
      typeof ls === 'object' &&
      'getItem' in ls &&
      'setItem' in ls &&
      'removeItem' in ls &&
      typeof ls.getItem === 'function' &&
      typeof ls.setItem === 'function' &&
      typeof ls.removeItem === 'function'
    ) {
      const storage = ls as Storage;
      return {
        getItem(key) {
          try {
            return storage.getItem(key);
          } catch {
            return null;
          }
        },
        setItem(key, value) {
          try {
            storage.setItem(key, value);
          } catch {
            // ignore quota / private mode errors
          }
        },
        removeItem(key) {
          try {
            storage.removeItem(key);
          } catch {
            // ignore
          }
        },
      };
    }
  } catch {
    // ignore inaccessible localStorage
  }
  return null;
}

/**
 * Creates a `@game-kit/core` `HostStorageBridge` backed by Douyin's synchronous
 * storage API (`tt.getStorageSync` / `tt.setStorageSync` / `tt.removeStorageSync`),
 * transparently falling back to browser `localStorage` or in-memory storage.
 */
export function createDouyinStorage(options: DouyinStorageOptions = {}): HostStorageBridge {
  const base: HostStorageBridge = (() => {
    const tt = getDouyinGlobal(options.tt);
    if (hasDouyinStorage(tt)) {
      return {
        getItem(key) {
          try {
            const raw = tt.getStorageSync?.(key);
            if (raw === '' || raw === null || raw === undefined) return null;
            return typeof raw === 'string' ? raw : JSON.stringify(raw);
          } catch {
            return null;
          }
        },
        setItem(key, value) {
          try {
            tt.setStorageSync?.(key, value);
          } catch {
            // ignore
          }
        },
        removeItem(key) {
          try {
            if (typeof tt.removeStorageSync === 'function') {
              tt.removeStorageSync(key);
            } else {
              tt.setStorageSync?.(key, '');
            }
          } catch {
            // ignore
          }
        },
      };
    }
    return resolveBrowserStorage() ?? options.fallback ?? createMemoryStorage();
  })();

  return options.prefix ? createNamespacedStorage(base, options.prefix) : base;
}
