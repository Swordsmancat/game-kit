import { activeStorage, type HostStorageBridge } from '@game-kit/core';

export type SaveEnvelopeStatus = 'ok' | 'empty' | 'migrated' | 'corrupt' | 'incompatible_future';

export interface SaveEnvelope<TState> {
  readonly formatVersion: number;
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly state: TState;
}

export interface SaveLoadResult<TState> {
  readonly status: SaveEnvelopeStatus;
  readonly state: TState | null;
  readonly formatVersion?: number;
  readonly reason?: string;
}

export type SaveMigrationFn = (rawState: unknown, fromVersion: number) => unknown;

export interface VersionedSaveStoreOptions<TState> {
  readonly key: string;
  readonly formatVersion: number;
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly validate: (candidate: unknown) => TState | null;
  /** Optional step-by-step migrators keyed by source formatVersion (e.g. `1` migrates v1 -> v2). */
  readonly migrations?: Readonly<Record<number, SaveMigrationFn>>;
  readonly getStorage?: () => HostStorageBridge | null;
}

export interface VersionedSaveStore<TState> {
  load(): SaveLoadResult<TState>;
  /**
   * Persists `state` wrapped in a versioned envelope.
   * Refuses to overwrite an existing corrupt or future-version slot (`returns false`) unless
   * `clear()` is called explicitly by the user.
   */
  save(state: TState): boolean;
  clear(): boolean;
}

function parseEnvelope(rawText: string): { readonly formatVersion: number; readonly state: unknown } | null {
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    const rec = parsed as Record<string, unknown>;
    if (typeof rec.formatVersion !== 'number' || !Number.isInteger(rec.formatVersion) || rec.formatVersion < 1) {
      return null;
    }
    if (!('state' in rec)) return null;
    return { formatVersion: rec.formatVersion, state: rec.state };
  } catch {
    return null;
  }
}

/**
 * Corrupt-safe, versioned in-run save store.
 * Distinct from settings and meta-profile slots; preserves unreadable or future-version blobs
 * instead of silently overwriting player progress.
 */
export function createVersionedSaveStore<TState>(options: VersionedSaveStoreOptions<TState>): VersionedSaveStore<TState> {
  const resolveStorage = options.getStorage ?? (() => activeStorage());

  const inspectRaw = (rawText: string): SaveLoadResult<TState> => {
    const env = parseEnvelope(rawText);
    if (!env) {
      return { status: 'corrupt', state: null, reason: 'Invalid JSON or missing formatVersion/state envelope' };
    }
    if (env.formatVersion > options.formatVersion) {
      return {
        status: 'incompatible_future',
        state: null,
        formatVersion: env.formatVersion,
        reason: `Save format v${env.formatVersion} is newer than supported v${options.formatVersion}`,
      };
    }

    let version = env.formatVersion;
    let currentState: unknown = env.state;
    const migrated = version < options.formatVersion;

    while (version < options.formatVersion) {
      const migrator = options.migrations?.[version];
      if (!migrator) {
        return {
          status: 'corrupt',
          state: null,
          formatVersion: version,
          reason: `Missing migration from format v${version} to v${version + 1}`,
        };
      }
      try {
        currentState = migrator(currentState, version);
      } catch (err) {
        return {
          status: 'corrupt',
          state: null,
          formatVersion: version,
          reason: err instanceof Error ? err.message : String(err),
        };
      }
      version += 1;
    }

    const validated = options.validate(currentState);
    if (!validated) {
      return {
        status: 'corrupt',
        state: null,
        formatVersion: env.formatVersion,
        reason: 'State failed schema validation',
      };
    }
    return {
      status: migrated ? 'migrated' : 'ok',
      state: validated,
      formatVersion: options.formatVersion,
    };
  };

  return {
    load() {
      try {
        const storage = resolveStorage();
        if (!storage) return { status: 'corrupt', state: null, reason: 'Storage bridge unavailable' };
        const raw = storage.getItem(options.key);
        if (raw === null) return { status: 'empty', state: null };
        return inspectRaw(raw);
      } catch (err) {
        return {
          status: 'corrupt',
          state: null,
          reason: err instanceof Error ? err.message : String(err),
        };
      }
    },

    save(state) {
      try {
        const storage = resolveStorage();
        if (!storage) return false;
        const existing = storage.getItem(options.key);
        if (existing !== null) {
          const check = inspectRaw(existing);
          if (check.status === 'corrupt' || check.status === 'incompatible_future') {
            return false;
          }
        }
        const envelope: SaveEnvelope<TState> = {
          formatVersion: options.formatVersion,
          gameVersion: options.gameVersion,
          contentVersion: options.contentVersion,
          state,
        };
        storage.setItem(options.key, JSON.stringify(envelope));
        return true;
      } catch {
        return false;
      }
    },

    clear() {
      try {
        const storage = resolveStorage();
        if (!storage) return false;
        storage.removeItem(options.key);
        return true;
      } catch {
        return false;
      }
    },
  };
}
