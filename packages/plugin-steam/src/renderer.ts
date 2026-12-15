import {
  createServiceToken,
  DEFAULT_HOST_GLOBAL_KEY,
  getHostPluginApi,
  type GameHostBridge,
  type GamePlugin,
} from '@game-kit/core';
import { STEAM_PLUGIN_ID, type SteamBridge, type SteamStatus } from './types';

export { STEAM_PLUGIN_ID, type SteamBridge, type SteamStatus } from './types';

export interface SteamRendererService {
  /** Normalized Steam status, or `null` when running on web / standalone with Steam disabled. */
  getStatus(): SteamStatus | null;
  isAvailable(): boolean;
  reconnect(): Promise<void>;
  unlockAchievement(apiName: string): Promise<boolean>;
}

export const STEAM_SERVICE = createServiceToken<SteamRendererService>('steam');

export function getSteamBridge(
  bridgeOrGlobalKey?: GameHostBridge | string | null,
): SteamBridge | null {
  if (typeof bridgeOrGlobalKey === 'object' && bridgeOrGlobalKey !== null) {
    const api = bridgeOrGlobalKey.plugins?.[STEAM_PLUGIN_ID];
    return api && typeof (api as Partial<SteamBridge>).getStatus === 'function' ? (api as SteamBridge) : null;
  }
  const key = typeof bridgeOrGlobalKey === 'string' ? bridgeOrGlobalKey : DEFAULT_HOST_GLOBAL_KEY;
  return getHostPluginApi<SteamBridge>(STEAM_PLUGIN_ID, key);
}

/** Normalizes raw Steam status: returns `null` when Steam is disabled (e.g. standalone), and rejects `'0'` IDs. */
export function effectiveSteamStatus(bridge: SteamBridge | null): SteamStatus | null {
  if (!bridge) return null;
  const status = bridge.getStatus();
  if (status.enabled === false) return null;
  if (status.available && (!status.steamId || status.steamId === '0')) {
    return { ...status, available: false, steamId: null };
  }
  return status;
}

export interface SteamRendererPluginOptions {
  /** Override bridge for tests or custom environments. */
  readonly bridge?: SteamBridge | null;
}

/**
 * Renderer-side plugin for `@game-kit/core`'s `GameHost`.
 * Safe to register in both desktop and web builds: when no Steam preload bridge exists,
 * `getStatus()` returns `null` and `reconnect()` is a no-op.
 */
export function createSteamRendererPlugin(options: SteamRendererPluginOptions = {}): GamePlugin {
  return {
    id: STEAM_PLUGIN_ID,
    setup(ctx) {
      const bridge =
        options.bridge !== undefined
          ? options.bridge
          : getSteamBridge(ctx.hostBridge);

      const service: SteamRendererService = {
        getStatus() {
          return effectiveSteamStatus(bridge);
        },
        isAvailable() {
          return effectiveSteamStatus(bridge)?.available === true;
        },
        async reconnect() {
          await bridge?.reconnect();
        },
        async unlockAchievement(apiName) {
          if (!bridge?.unlockAchievement || !apiName.trim()) return false;
          return bridge.unlockAchievement(apiName);
        },
      };

      ctx.provide(STEAM_SERVICE, service);
    },
  };
}
