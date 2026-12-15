import type { PreloadPluginExtension } from '@game-kit/desktop-host';
import { STEAM_PLUGIN_ID, type SteamBridge, type SteamStatus } from './types';

/**
 * Sandboxed preload extension exposing `window.__GAME_KIT_HOST__.plugins.steam`.
 */
export function createSteamPreloadExtension(): PreloadPluginExtension {
  return {
    id: STEAM_PLUGIN_ID,
    createApi({ ipcRenderer, ipcChannel }): SteamBridge {
      return {
        getStatus() {
          return ipcRenderer.sendSync(ipcChannel('status')) as SteamStatus;
        },
        async reconnect() {
          await ipcRenderer.invoke(ipcChannel('reconnect'));
        },
        async unlockAchievement(apiName: string) {
          return (await ipcRenderer.invoke(ipcChannel('unlockAchievement'), apiName)) === true;
        },
      };
    },
  };
}
