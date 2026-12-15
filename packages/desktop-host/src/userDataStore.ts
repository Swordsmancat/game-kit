import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isRecord, type HostStorageBridge } from '@game-kit/core';

export interface UserDataStoreOptions {
  /** Root directory where save/settings JSON files live (e.g. `app.getPath('userData')`). */
  readonly baseDir: string;
  /**
   * Maps logical storage keys to dedicated filenames inside `baseDir`.
   * Example: `{ 'mygame.save.v1': 'save.json', 'mygame.settings.v1': 'settings.json' }`
   */
  readonly dedicatedFiles?: Readonly<Record<string, string>>;
  /** Fallback file name for keys not listed in `dedicatedFiles`. Default: `'kv-extra.json'`. */
  readonly extraFileName?: string;
  /**
   * When true, `isAllowedKey(key)` only accepts keys declared in `dedicatedFiles`.
   * The IPC storage bridge uses this to prevent arbitrary keys from being written from the renderer.
   * Default: `true` when `dedicatedFiles` has at least one entry, `false` otherwise.
   */
  readonly strictAllowlist?: boolean;
}

export interface UserDataStore extends HostStorageBridge {
  isDedicatedKey(key: string): boolean;
  isAllowedKey(key: string): boolean;
  loadAll(): Record<string, string>;
  filePathFor(key: string): string;
}

function isNotFound(error: unknown): boolean {
  return isRecord(error) && error.code === 'ENOENT';
}

/**
 * Crash-safe local file store for desktop games:
 * - Dedicated JSON files per save/profile/settings slot
 * - Atomic `writeFile(tmp) + rename` updates (no half-written files on crash)
 * - Preserves raw malformed dedicated files so game parsers can distinguish corruption from empty slots
 * - Auto-quarantines corrupt extra-KV files (`*.corrupt.<timestamp>`)
 */
export function createUserDataStore(options: UserDataStoreOptions): UserDataStore {
  const baseDir = options.baseDir;
  const dedicatedFiles: Readonly<Record<string, string>> = options.dedicatedFiles ? { ...options.dedicatedFiles } : {};
  const extraFileName = options.extraFileName ?? 'kv-extra.json';
  const strictAllowlist = options.strictAllowlist ?? Object.keys(dedicatedFiles).length > 0;

  let tmpSeq = 0;

  const isDedicatedKey = (key: string): boolean => Object.hasOwn(dedicatedFiles, key);
  const isAllowedKey = (key: string): boolean => (strictAllowlist ? isDedicatedKey(key) : typeof key === 'string' && key.length > 0);

  const filePathFor = (key: string): string => {
    return join(baseDir, isDedicatedKey(key) ? dedicatedFiles[key]! : extraFileName);
  };

  const writeAtomic = (target: string, content: string): void => {
    mkdirSync(baseDir, { recursive: true });
    tmpSeq += 1;
    const tmp = `${target}.tmp.${process.pid}.${tmpSeq}`;
    writeFileSync(tmp, content, 'utf8');
    renameSync(tmp, target);
  };

  const quarantineCorrupt = (target: string): void => {
    try {
      renameSync(target, `${target}.corrupt.${Date.now()}`);
    } catch {
      // Best-effort backup; ignore errors if the file vanished or cannot be moved.
    }
  };

  const readDedicatedRaw = (target: string): string | null => {
    try {
      return readFileSync(target, 'utf8');
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  };

  const readExtraMap = (): Record<string, string> => {
    const target = join(baseDir, extraFileName);
    let text: string;
    try {
      text = readFileSync(target, 'utf8');
    } catch (error) {
      if (isNotFound(error)) return {};
      throw error;
    }
    try {
      const parsed: unknown = JSON.parse(text);
      if (!isRecord(parsed)) {
        quarantineCorrupt(target);
        return {};
      }
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') out[k] = v;
      }
      return out;
    } catch {
      quarantineCorrupt(target);
      return {};
    }
  };

  return {
    isDedicatedKey,
    isAllowedKey,
    filePathFor,

    getItem(key) {
      if (isDedicatedKey(key)) {
        return readDedicatedRaw(filePathFor(key));
      }
      const extra = readExtraMap();
      return Object.prototype.hasOwnProperty.call(extra, key) ? extra[key]! : null;
    },

    setItem(key, value) {
      if (isDedicatedKey(key)) {
        writeAtomic(filePathFor(key), value);
        return;
      }
      const extra = readExtraMap();
      extra[key] = value;
      writeAtomic(join(baseDir, extraFileName), JSON.stringify(extra));
    },

    removeItem(key) {
      if (isDedicatedKey(key)) {
        try {
          unlinkSync(filePathFor(key));
        } catch (error) {
          if (!isNotFound(error)) throw error;
        }
        return;
      }
      const extra = readExtraMap();
      if (!Object.prototype.hasOwnProperty.call(extra, key)) return;
      delete extra[key];
      writeAtomic(join(baseDir, extraFileName), JSON.stringify(extra));
    },

    loadAll() {
      const out: Record<string, string> = { ...readExtraMap() };
      for (const key of Object.keys(dedicatedFiles)) {
        const value = readDedicatedRaw(filePathFor(key));
        if (value !== null) out[key] = value;
      }
      return out;
    },
  };
}
