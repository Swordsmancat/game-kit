import { contextBridge, ipcRenderer } from 'electron';
import { DEFAULT_HOST_GLOBAL_KEY, type GameHostBridge } from '@game-kit/core';
import type { PreloadPluginExtension } from './desktopPlugin';
import { createHostPreloadBridge } from './preloadCore';

export type { PreloadIpcRendererLike, PreloadPluginContext, PreloadPluginExtension } from './desktopPlugin';
export { createHostPreloadBridge, type CreateHostPreloadOptions } from './preloadCore';

export interface ExposeDesktopHostPreloadOptions {
  readonly globalKey?: string;
  readonly ipcPrefix?: string;
  readonly channel?: string;
  readonly plugins?: readonly PreloadPluginExtension[];
}

/** Exposes the sandboxed desktop host bridge onto `window[globalKey]`. */
export function exposeDesktopHostPreload(options: ExposeDesktopHostPreloadOptions = {}): GameHostBridge {
  const bridge = createHostPreloadBridge({
    ipcRenderer,
    ipcPrefix: options.ipcPrefix,
    channel: options.channel,
    plugins: options.plugins,
  });
  contextBridge.exposeInMainWorld(options.globalKey ?? DEFAULT_HOST_GLOBAL_KEY, bridge);
  return bridge;
}
