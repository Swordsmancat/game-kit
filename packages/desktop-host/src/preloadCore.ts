import {
  type DisplayPrefs,
  type GameHostBridge,
  type HostDisplayBridge,
} from '@game-kit/core';
import {
  DEFAULT_IPC_PREFIX,
  type PreloadIpcRendererLike,
  type PreloadPluginExtension,
} from './desktopPlugin';

export interface CreateHostPreloadOptions {
  readonly ipcRenderer: PreloadIpcRendererLike;
  readonly ipcPrefix?: string;
  readonly channel?: string;
  readonly plugins?: readonly PreloadPluginExtension[];
}

/**
 * Pure preload bridge builder (zero Electron runtime imports).
 * Used by both `exposeDesktopHostPreload()` and unit tests.
 */
export function createHostPreloadBridge(options: CreateHostPreloadOptions): GameHostBridge {
  const ipcPrefix = options.ipcPrefix ?? DEFAULT_IPC_PREFIX;
  const { ipcRenderer: ipc } = options;

  const cache = new Map<string, string | null>();
  const writeEntry = (key: string, value: string | null): void => {
    if (!ipc.sendSync(`${ipcPrefix}:storage:set`, key, value)) {
      throw new Error(`Storage write failed for key "${key}"`);
    }
    // A subsequent read verifies the persisted value (critical for save migration & corruption checks).
    cache.delete(key);
  };

  const displayListeners = new Set<(state: DisplayPrefs) => void>();
  ipc.on(`${ipcPrefix}:display:changed`, (_event, state: unknown, settingsKey: unknown) => {
    if (typeof settingsKey === 'string') cache.delete(settingsKey);
    for (const listener of displayListeners) {
      listener(state as DisplayPrefs);
    }
  });

  const display: HostDisplayBridge = {
    async apply(patch) {
      await ipc.invoke(`${ipcPrefix}:display:apply`, patch);
    },
    onChanged(listener) {
      displayListeners.add(listener);
      return () => {
        displayListeners.delete(listener);
      };
    },
  };

  const pluginApis: Record<string, unknown> = {};
  for (const ext of options.plugins ?? []) {
    if (!ext.id.trim()) throw new Error('Preload plugin id must be non-empty');
    if (Object.hasOwn(pluginApis, ext.id)) throw new Error(`Duplicate preload plugin id "${ext.id}"`);
    pluginApis[ext.id] = ext.createApi({
      ipcPrefix,
      ipcRenderer: ipc,
      ipcChannel: (action: string) => `${ipcPrefix}:${ext.id}:${action}`,
    });
  }

  return {
    ...(options.channel !== undefined ? { channel: options.channel } : {}),
    storage: {
      getItem(key) {
        if (!cache.has(key)) {
          const entry = ipc.sendSync(`${ipcPrefix}:storage:get`, key) as { value: string | null } | null;
          if (!entry) throw new Error(`Storage read failed for key "${key}"`);
          cache.set(key, entry.value);
        }
        return cache.get(key) ?? null;
      },
      setItem: writeEntry,
      removeItem(key) {
        writeEntry(key, null);
      },
    },
    display,
    plugins: Object.freeze(pluginApis),
  };
}
