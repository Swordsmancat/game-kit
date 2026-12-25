import { contextBridge, ipcRenderer } from 'electron';
import { DEFAULT_HOST_GLOBAL_KEY, type GameHostBridge } from '@game-kit/core';
import { createCompanionPreloadExtension } from './companion';
import type { PreloadPluginExtension } from './desktopPlugin';
import { createHostPreloadBridge } from './preloadCore';

export {
  createCompanionPreloadExtension,
  type CompanionLayoutGeo,
  type CompanionLayoutPatch,
  type CompanionPlacementPreset,
  type CompanionPreloadApi,
} from './companion';
export type { PreloadIpcRendererLike, PreloadPluginContext, PreloadPluginExtension } from './desktopPlugin';
export { createHostPreloadBridge, type CreateHostPreloadOptions } from './preloadCore';

export interface ExposeDesktopHostPreloadOptions {
  readonly globalKey?: string;
  readonly ipcPrefix?: string;
  readonly channel?: string;
  readonly plugins?: readonly PreloadPluginExtension[];
  /** Automatically attach the `companion` click-through / dock / tray preload API. */
  readonly enableCompanion?: boolean;
}

/** Exposes the sandboxed desktop host bridge onto `window[globalKey]`. */
export function exposeDesktopHostPreload(options: ExposeDesktopHostPreloadOptions = {}): GameHostBridge {
  const plugins = [...(options.plugins ?? [])];
  if (options.enableCompanion && !plugins.some((p) => p.id === 'companion')) {
    plugins.push(createCompanionPreloadExtension());
  }
  const bridge = createHostPreloadBridge({
    ipcRenderer,
    ipcPrefix: options.ipcPrefix,
    channel: options.channel,
    plugins,
  });
  contextBridge.exposeInMainWorld(options.globalKey ?? DEFAULT_HOST_GLOBAL_KEY, bridge);
  return bridge;
}
