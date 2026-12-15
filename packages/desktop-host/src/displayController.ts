import type { BrowserWindow } from 'electron';
import {
  DEFAULT_RESOLUTION,
  DEFAULT_WINDOW_MODE,
  normalizeResolution,
  normalizeWindowMode,
  type DisplayPrefs,
  type Resolution,
  type ResolutionBounds,
  type WindowMode,
} from '@game-kit/core';
import type { UserDataStore } from './userDataStore';

export function readDisplayPrefs(
  store: UserDataStore | null,
  settingsKey: string,
  fallback: DisplayPrefs = { windowMode: DEFAULT_WINDOW_MODE, resolution: { ...DEFAULT_RESOLUTION } },
  bounds?: ResolutionBounds,
): DisplayPrefs {
  const raw = store?.getItem(settingsKey);
  if (!raw) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return fallback;
    const record = parsed as Record<string, unknown>;
    return {
      windowMode: normalizeWindowMode(record.windowMode) ?? fallback.windowMode,
      resolution: normalizeResolution(record.resolution, bounds) ?? { ...fallback.resolution },
    };
  } catch {
    return fallback;
  }
}

export function persistDisplayPrefs(
  store: UserDataStore | null,
  settingsKey: string,
  patch: Partial<DisplayPrefs>,
): void {
  if (!store) return;
  let record: Record<string, unknown> = {};
  const raw = store.getItem(settingsKey);
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        record = parsed as Record<string, unknown>;
      }
    } catch {
      // Merge into an empty object; corrupted JSON cannot be recovered safely.
    }
  }
  if (patch.windowMode !== undefined) record.windowMode = patch.windowMode;
  if (patch.resolution !== undefined) record.resolution = patch.resolution;
  store.setItem(settingsKey, JSON.stringify(record));
}

function afterLeaveFullScreen(win: BrowserWindow, timeoutMs: number, fn: () => void): void {
  let done = false;
  const run = (): void => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    fn();
  };
  const timer = setTimeout(run, timeoutMs);
  win.once('leave-full-screen', run);
}

/** Applies windowed / borderless / fullscreen geometry safely to an Electron BrowserWindow. */
export function applyWindowDisplayState(win: BrowserWindow, prefs: DisplayPrefs): void {
  if (prefs.windowMode === 'fullscreen') {
    if (!win.isFullScreen()) win.setFullScreen(true);
    return;
  }
  if (prefs.windowMode === 'borderless') {
    if (win.isFullScreen()) win.setFullScreen(false);
    if (!win.isMaximized()) win.maximize();
    return;
  }
  const sizeWindowed = (): void => {
    if (win.isDestroyed()) return;
    win.setContentSize(prefs.resolution.width, prefs.resolution.height);
    win.center();
  };
  if (win.isFullScreen()) {
    win.setFullScreen(false);
    afterLeaveFullScreen(win, 700, sizeWindowed);
  } else {
    if (win.isMaximized()) win.unmaximize();
    sizeWindowed();
  }
}

export function needsWindowRecreate(nextMode: WindowMode, currentFrameless: boolean): boolean {
  return (nextMode !== 'windowed') !== currentFrameless;
}

export function normalizeDisplayPatch(
  patch: Partial<DisplayPrefs>,
  bounds?: ResolutionBounds,
): { readonly windowMode?: WindowMode; readonly resolution?: Resolution } {
  const out: { windowMode?: WindowMode; resolution?: Resolution } = {};
  if (patch.windowMode !== undefined) {
    const mode = normalizeWindowMode(patch.windowMode);
    if (mode) out.windowMode = mode;
  }
  if (patch.resolution !== undefined) {
    const res = normalizeResolution(patch.resolution, bounds);
    if (res) out.resolution = res;
  }
  return out;
}
