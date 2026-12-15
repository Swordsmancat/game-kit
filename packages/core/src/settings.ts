import { activeStorage } from './hostBridge';
import type { HostStorageBridge } from './storage';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export interface SettingsStoreOptions<T> {
  readonly key: string;
  readonly defaults: () => T;
  /** Sanitizes an arbitrary JSON-parsed object into a valid settings object. */
  readonly sanitize: (raw: Record<string, unknown>, base: T) => T;
  /** Optional fallback migration when `key` has never been written yet. */
  readonly migrateLegacy?: (storage: HostStorageBridge, base: T) => T;
  /** Optional custom storage resolver; defaults to `activeStorage()`. */
  readonly getStorage?: () => HostStorageBridge | null;
}

export interface SettingsStore<T> {
  load(): T;
  save(next: T): T;
  update(patch: Partial<T>): T;
  parse(rawText: string | null): T | null;
}

/**
 * Validated JSON settings store with safe corruption fallback and optional legacy-key migration.
 */
export function createSettingsStore<T extends object>(options: SettingsStoreOptions<T>): SettingsStore<T> {
  const resolveStorage = options.getStorage ?? (() => activeStorage());

  const parse = (rawText: string | null): T | null => {
    if (rawText === null) return null;
    try {
      const parsed: unknown = JSON.parse(rawText);
      if (!isRecord(parsed)) return null;
      return options.sanitize(parsed, options.defaults());
    } catch {
      return null;
    }
  };

  const load = (): T => {
    const base = options.defaults();
    try {
      const storage = resolveStorage();
      if (!storage) return base;
      const parsed = parse(storage.getItem(options.key));
      if (parsed) return parsed;
      return options.migrateLegacy ? options.migrateLegacy(storage, base) : base;
    } catch {
      return base;
    }
  };

  const save = (next: T): T => {
    const clean = options.sanitize(next as Record<string, unknown>, options.defaults());
    try {
      const storage = resolveStorage();
      storage?.setItem(options.key, JSON.stringify(clean));
    } catch {
      // Ignore storage unavailability (e.g. private browsing / read-only environment).
    }
    return clean;
  };

  const update = (patch: Partial<T>): T => {
    return save({ ...load(), ...patch });
  };

  return { load, save, update, parse };
}
