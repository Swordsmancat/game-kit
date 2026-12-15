import { join } from 'node:path';
import type { DesktopHostPlugin, DesktopPluginContext } from '@game-kit/desktop-host';
import { createSteamService, resolveSdkPath, type SteamService, type SteamServiceOptions } from './steamService';
import { STEAM_PLUGIN_ID } from './types';

export interface SteamDesktopPluginOptions
  extends Omit<SteamServiceOptions, 'standalone' | 'disableSteam' | 'sdkPath' | 'onLog'> {
  /** Override SDK path explicitly. When omitted, checks env var + `resourcesPath/steamworks_sdk` + `appRootDir/steamworks_sdk`. */
  readonly sdkPath?: string;
  /** Env var containing an explicit Steamworks SDK path. Default: `'STEAMWORKS_SDK_PATH'`. */
  readonly sdkPathEnvVar?: string;
  /** Env var that forces Steam disabled when set to `'1'`. Default: `'GAME_KIT_DISABLE_STEAM'`. */
  readonly disableEnvVar?: string;
  /** Build channels where Steam should be treated as standalone (never loaded). Default: `['standalone']`. */
  readonly standaloneChannels?: readonly string[];
  /** Optional callback invoked once the Steam service is ready so game-specific or downstream plugins can attach to it. */
  readonly onReady?: (service: SteamService, ctx: DesktopPluginContext) => void | Promise<void>;
}

/**
 * Opt-in Steam plugin for `@game-kit/desktop-host`.
 *
 * Exposes:
 * - `${ipcPrefix}:steam:status` (sync)
 * - `${ipcPrefix}:steam:reconnect` (async)
 *
 * Automatically stays inert in `standalone` builds without ever importing `steamworks-ffi-node`.
 */
export function createSteamDesktopPlugin(options: SteamDesktopPluginOptions = {}): DesktopHostPlugin {
  const sdkPathEnv = options.sdkPathEnvVar ?? 'STEAMWORKS_SDK_PATH';
  const disableEnv = options.disableEnvVar ?? 'GAME_KIT_DISABLE_STEAM';
  const standaloneChannels = new Set(options.standaloneChannels ?? ['standalone']);

  return {
    id: STEAM_PLUGIN_ID,

    async setup(ctx) {
      const standalone = standaloneChannels.has(ctx.channel);
      const disableSteam = process.env[disableEnv] === '1';
      const sdkPath = standalone
        ? undefined
        : options.sdkPath ??
          resolveSdkPath([
            process.env[sdkPathEnv],
            join(ctx.resourcesPath, 'steamworks_sdk'),
            join(ctx.appRootDir, 'steamworks_sdk'),
          ]);

      const service = await createSteamService({
        appId: options.appId,
        timeoutMs: options.timeoutMs,
        maxUgcBytes: options.maxUgcBytes,
        openSession: options.openSession,
        standalone,
        disableSteam,
        ...(sdkPath ? { sdkPath } : {}),
        onLog: ctx.log,
      });

      ctx.ipcMain.on(ctx.ipcChannel('status'), (event) => {
        event.returnValue = service.getStatus();
      });

      ctx.ipcMain.handle(ctx.ipcChannel('reconnect'), () => service.reconnect());

      ctx.ipcMain.handle(ctx.ipcChannel('unlockAchievement'), (_event, apiName: unknown) => {
        if (typeof apiName !== 'string' || !apiName.trim()) return false;
        return service.unlockAchievement(apiName);
      });

      if (options.onReady) {
        await options.onReady(service, ctx);
      }

      return () => {
        service.shutdown();
      };
    },
  };
}
