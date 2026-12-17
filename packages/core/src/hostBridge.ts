import type { DisplayPrefs, Resolution, WindowMode } from './display';
import type { HostStorageBridge } from './storage';

export const DEFAULT_HOST_GLOBAL_KEY = '__GAME_KIT_HOST__';

export interface HostDisplayBridge {
  /** Applies a display patch; the desktop host persists it into the settings slot itself. */
  apply(patch: { readonly windowMode?: WindowMode; readonly resolution?: Resolution }): Promise<void>;
  /** Fires when the window state changes outside the settings UI (F11, Alt+Enter, manual resize). */
  onChanged(listener: (state: DisplayPrefs) => void): () => void;
}

/**
 * Runtime contract injected into the renderer by a native host (e.g. `@game-kit/desktop-host`).
 * Optional host plugins expose their renderer APIs under `plugins[pluginId]`.
 */
export interface GameHostBridge {
  readonly channel?: string;
  readonly storage: HostStorageBridge;
  readonly display?: HostDisplayBridge;
  readonly plugins: Readonly<Record<string, unknown>>;
}

interface HostGlobalScope {
  readonly [key: string]: unknown;
  readonly localStorage?: HostStorageBridge;
}

export function getHostBridge(globalKey = DEFAULT_HOST_GLOBAL_KEY): GameHostBridge | null {
  const value = (globalThis as HostGlobalScope)[globalKey];
  if (typeof value !== 'object' || value === null) return null;
  const candidate = value as Partial<GameHostBridge>;
  if (!candidate.storage || typeof candidate.storage.getItem !== 'function') return null;
  return candidate as GameHostBridge;
}

/** Returns the desktop host storage when available, falling back to browser `localStorage` on web builds. */
export function activeStorage(globalKey = DEFAULT_HOST_GLOBAL_KEY): HostStorageBridge | null {
  const host = getHostBridge(globalKey);
  if (host) return host.storage;
  try {
    const local = (globalThis as HostGlobalScope).localStorage;
    return local && typeof local.getItem === 'function' ? local : null;
  } catch {
    return null;
  }
}

/** Reads an optional plugin API exposed by the native preload layer under `bridge.plugins[pluginId]`. */
export function getHostPluginApi<T>(pluginId: string, globalKey = DEFAULT_HOST_GLOBAL_KEY): T | null {
  const bridge = getHostBridge(globalKey);
  if (!bridge || !bridge.plugins || typeof bridge.plugins !== 'object') return null;
  if (!Object.prototype.hasOwnProperty.call(bridge.plugins, pluginId)) return null;
  const api = bridge.plugins[pluginId];
  return api === undefined || api === null ? null : (api as T);
}
