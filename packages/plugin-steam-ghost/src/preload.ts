import type { PreloadPluginExtension } from '@game-kit/desktop-host';
import {
  STEAM_GHOST_PLUGIN_ID,
  type GhostOwner,
  type GhostQuery,
  type HostGhostBridge,
  type HostGhostDto,
  type HostGhostSubmitMeta,
} from './types';

/**
 * Sandboxed preload extension exposing `window.__GAME_KIT_HOST__.plugins['steam-ghost']`.
 */
export function createSteamGhostPreloadExtension(): PreloadPluginExtension {
  return {
    id: STEAM_GHOST_PLUGIN_ID,
    createApi({ ipcRenderer, ipcChannel }): HostGhostBridge {
      return {
        async submit(bytes: Uint8Array, meta: HostGhostSubmitMeta): Promise<boolean> {
          return (await ipcRenderer.invoke(ipcChannel('submit'), bytes, meta)) === true;
        },
        async fetchOpponent(query: GhostQuery, owner?: GhostOwner): Promise<HostGhostDto | null> {
          const raw = (await ipcRenderer.invoke(ipcChannel('fetch'), query, owner)) as {
            ownerId: string;
            ownerName: string;
            source: HostGhostDto['source'];
            bytes: Uint8Array | ArrayLike<number>;
          } | null;
          if (!raw) return null;
          const bytes = raw.bytes instanceof Uint8Array ? raw.bytes : new Uint8Array(raw.bytes);
          return {
            ownerId: raw.ownerId,
            ownerName: raw.ownerName,
            source: raw.source,
            bytes,
          };
        },
      };
    },
  };
}
