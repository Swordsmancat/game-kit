import {
  normalizeResolution,
  normalizeWindowMode,
  type Resolution,
  type ResolutionBounds,
  type WindowMode,
} from '@game-kit/core';
import {
  DEFAULT_IPC_PREFIX,
  type DesktopHostPlugin,
  type DesktopIpcMainLike,
  type DesktopPluginCleanup,
} from './desktopPlugin';
import type { UserDataStore } from './userDataStore';

export interface CoreIpcOptions {
  readonly ipcMain: DesktopIpcMainLike;
  readonly store: UserDataStore;
  readonly ipcPrefix?: string;
  readonly resolutionBounds?: ResolutionBounds;
  readonly onApplyDisplay?: (patch: { readonly windowMode?: WindowMode; readonly resolution?: Resolution }) => void | Promise<void>;
}

/** Registers the baseline storage & display IPC channels shared by every desktop game. */
export function registerCoreDesktopIpc(options: CoreIpcOptions): void {
  const prefix = options.ipcPrefix ?? DEFAULT_IPC_PREFIX;
  const { ipcMain, store } = options;

  ipcMain.on(`${prefix}:storage:get`, (event, key: unknown) => {
    try {
      if (typeof key !== 'string' || !store.isAllowedKey(key)) {
        event.returnValue = { value: null };
        return;
      }
      event.returnValue = { value: store.getItem(key) };
    } catch {
      event.returnValue = null;
    }
  });

  ipcMain.on(`${prefix}:storage:set`, (event, key: unknown, value: unknown) => {
    try {
      if (typeof key !== 'string' || !store.isAllowedKey(key)) {
        throw new Error(`Disallowed storage key: ${String(key)}`);
      }
      if (typeof value === 'string') {
        store.setItem(key, value);
      } else if (value === null) {
        store.removeItem(key);
      } else {
        throw new Error('Invalid storage value');
      }
      event.returnValue = true;
    } catch {
      event.returnValue = false;
    }
  });

  ipcMain.handle(`${prefix}:display:apply`, async (_event, patch: unknown) => {
    if (!options.onApplyDisplay || typeof patch !== 'object' || patch === null || Array.isArray(patch)) return;
    const raw = patch as Record<string, unknown>;
    const normalized: { windowMode?: WindowMode; resolution?: Resolution } = {};
    const mode = raw.windowMode === undefined ? null : normalizeWindowMode(raw.windowMode);
    const resolution = raw.resolution === undefined ? null : normalizeResolution(raw.resolution, options.resolutionBounds);
    if (mode) normalized.windowMode = mode;
    if (resolution) normalized.resolution = resolution;
    if (!normalized.windowMode && !normalized.resolution) return;
    await options.onApplyDisplay(normalized);
  });
}

export interface MountDesktopPluginsOptions {
  readonly appId: string;
  readonly channel: string;
  readonly ipcPrefix?: string;
  readonly ipcMain: DesktopIpcMainLike;
  readonly store: UserDataStore;
  readonly resourcesPath: string;
  readonly appRootDir: string;
  readonly getWindow: () => import('electron').BrowserWindow | null;
  readonly log?: (message: string) => void;
  readonly plugins: readonly DesktopHostPlugin[];
}

export interface MountedDesktopPlugins {
  readonly ids: readonly string[];
  shutdown(): Promise<void>;
}

/**
 * Mounts registered main-process plugins in order and rolls back cleanly on startup failure.
 * `shutdown()` disposes mounted plugins in reverse order.
 */
export async function mountDesktopPlugins(options: MountDesktopPluginsOptions): Promise<MountedDesktopPlugins> {
  const prefix = options.ipcPrefix ?? DEFAULT_IPC_PREFIX;
  const log = options.log ?? ((msg: string) => console.warn(msg));
  const seen = new Set<string>();
  const cleanups: DesktopPluginCleanup[] = [];
  const mountedIds: string[] = [];

  const runCleanups = async (): Promise<void> => {
    while (cleanups.length > 0) {
      const cleanup = cleanups.pop()!;
      try {
        await cleanup();
      } catch (error) {
        log(`[desktop-host] plugin cleanup error: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  };

  try {
    for (const plugin of options.plugins) {
      if (!plugin.id.trim()) throw new Error('Desktop host plugin id must be non-empty');
      if (seen.has(plugin.id)) throw new Error(`Duplicate desktop host plugin id "${plugin.id}"`);
      seen.add(plugin.id);

      const cleanup = await plugin.setup({
        appId: options.appId,
        channel: options.channel,
        ipcPrefix: prefix,
        ipcMain: options.ipcMain,
        store: options.store,
        resourcesPath: options.resourcesPath,
        appRootDir: options.appRootDir,
        getWindow: options.getWindow,
        log,
        ipcChannel: (action: string) => `${prefix}:${plugin.id}:${action}`,
      });
      mountedIds.push(plugin.id);
      if (typeof cleanup === 'function') cleanups.push(cleanup);
    }
  } catch (error) {
    await runCleanups();
    throw error;
  }

  let shutDown = false;
  return {
    ids: mountedIds,
    async shutdown() {
      if (shutDown) return;
      shutDown = true;
      await runCleanups();
    },
  };
}
