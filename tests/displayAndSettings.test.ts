import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RESOLUTION,
  DEFAULT_WINDOW_MODE,
  clampInt,
  createMemoryStorage,
  createNamespacedStorage,
  createSettingsStore,
  normalizeResolution,
  normalizeWindowMode,
  parseResolutionKey,
  readBoolean,
  resolutionKey,
  type DisplayPrefs,
} from '@game-kit/core';

describe('@game-kit/core display & settings', () => {
  it('validates window modes and resolutions with default and custom bounds', () => {
    expect(normalizeWindowMode('windowed')).toBe('windowed');
    expect(normalizeWindowMode('borderless')).toBe('borderless');
    expect(normalizeWindowMode('fullscreen')).toBe('fullscreen');
    expect(normalizeWindowMode('maximized')).toBeNull();

    expect(normalizeResolution({ width: 1920, height: 1080 })).toEqual({ width: 1920, height: 1080 });
    expect(normalizeResolution({ width: 640, height: 360 })).toBeNull();
    expect(
      normalizeResolution({ width: 640, height: 360 }, { minWidth: 320, maxWidth: 1920, minHeight: 180, maxHeight: 1080 }),
    ).toEqual({ width: 640, height: 360 });
    expect(normalizeResolution({ width: 1280.5, height: 720 })).toBeNull();

    expect(resolutionKey({ width: 1600, height: 900 })).toBe('1600x900');
    expect(parseResolutionKey('2560x1440')).toEqual({ width: 2560, height: 1440 });
    expect(parseResolutionKey('bad')).toBeNull();
  });

  it('sanitizes, migrates legacy keys, and falls back safely on corrupt JSON', () => {
    interface DemoSettings extends DisplayPrefs {
      readonly volume: number;
      readonly muted: boolean;
    }

    const rawStorage = createMemoryStorage({
      'demo.legacyMuted': '1',
    });
    const scoped = createNamespacedStorage(rawStorage, 'demo.');

    const store = createSettingsStore<DemoSettings>({
      key: 'settings.v1',
      getStorage: () => scoped,
      defaults: () => ({
        volume: 80,
        muted: false,
        windowMode: DEFAULT_WINDOW_MODE,
        resolution: { ...DEFAULT_RESOLUTION },
      }),
      sanitize: (raw, base) => ({
        volume: clampInt(raw.volume, 0, 100, base.volume),
        muted: readBoolean(raw.muted, base.muted),
        windowMode: normalizeWindowMode(raw.windowMode) ?? base.windowMode,
        resolution: normalizeResolution(raw.resolution) ?? { ...base.resolution },
      }),
      migrateLegacy: (storage, base) => ({
        ...base,
        muted: storage.getItem('legacyMuted') === '1',
      }),
    });

    // Migrates when primary key does not exist yet
    expect(store.load().muted).toBe(true);

    // Clamps out-of-range values on save/update
    const updated = store.update({ volume: 999, windowMode: 'borderless' });
    expect(updated.volume).toBe(100);
    expect(updated.windowMode).toBe('borderless');
    expect(store.load()).toEqual(updated);

    // Recovers cleanly if persisted JSON is corrupted
    rawStorage.setItem('demo.settings.v1', '{corrupted');
    expect(store.parse('{corrupted')).toBeNull();
    expect(store.load().volume).toBe(80);
  });
});
