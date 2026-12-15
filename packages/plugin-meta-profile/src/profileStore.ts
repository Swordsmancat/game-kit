import { activeStorage, type HostStorageBridge } from '@game-kit/core';

export interface ProfileStoreOptions<TProfile> {
  readonly key: string;
  /** Optional older storage key migrated automatically on first load with read-back verification. */
  readonly legacyKey?: string;
  readonly defaults: () => TProfile;
  readonly parse: (rawText: string) => TProfile | null;
  readonly serialize: (profile: TProfile) => string;
  readonly getStorage?: () => HostStorageBridge | null;
}

export interface ProfileLoadResult<TProfile> {
  readonly profile: TProfile;
  readonly status: 'ok' | 'default' | 'migrated' | 'corrupt';
}

export interface ProfileStore<TProfile> {
  load(onError?: (reason: Error) => void): TProfile;
  loadDetailed(): ProfileLoadResult<TProfile>;
  /**
   * Saves `profile`. Refuses to overwrite an existing unreadable/corrupt save slot (`returns false`)
   * so transient corruption or version skew never destroys player progress.
   */
  save(profile: TProfile): boolean;
  /** Explicitly overwrites the slot with a clean default profile (for player-triggered reset). */
  reset(): TProfile;
}

/**
 * Corrupt-safe meta-profile store with verified legacy key migration.
 */
export function createProfileStore<TProfile>(options: ProfileStoreOptions<TProfile>): ProfileStore<TProfile> {
  const resolveStorage = options.getStorage ?? (() => activeStorage());

  const loadDetailed = (): ProfileLoadResult<TProfile> => {
    let parsed: TProfile | null = null;
    try {
      const store = resolveStorage();
      if (!store) return { profile: options.defaults(), status: 'corrupt' };

      const current = store.getItem(options.key);
      const raw = current ?? (options.legacyKey ? store.getItem(options.legacyKey) : null);
      if (raw === null) return { profile: options.defaults(), status: 'default' };

      parsed = options.parse(raw);
      if (!parsed) return { profile: options.defaults(), status: 'corrupt' };

      if (current === null) {
        const migrated = options.serialize(parsed);
        store.setItem(options.key, migrated);
        if (store.getItem(options.key) !== migrated) {
          return { profile: parsed, status: 'corrupt' };
        }
        return { profile: parsed, status: 'migrated' };
      }

      return { profile: parsed, status: 'ok' };
    } catch {
      return { profile: parsed ?? options.defaults(), status: 'corrupt' };
    }
  };

  return {
    loadDetailed,

    load(onError) {
      const result = loadDetailed();
      if (result.status === 'corrupt') {
        onError?.(new Error(`Unreadable profile in slot "${options.key}"`));
      }
      return result.profile;
    },

    save(profile) {
      try {
        const storage = resolveStorage();
        if (!storage) return false;
        const previous =
          storage.getItem(options.key) ?? (options.legacyKey ? storage.getItem(options.legacyKey) : null);
        if (previous !== null && !options.parse(previous)) {
          return false;
        }
        storage.setItem(options.key, options.serialize(profile));
        return true;
      } catch {
        return false;
      }
    },

    reset() {
      const fresh = options.defaults();
      resolveStorage()?.setItem(options.key, options.serialize(fresh));
      return fresh;
    },
  };
}
