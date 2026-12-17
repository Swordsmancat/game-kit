import { join } from 'node:path';
import { resolveBuildChannel, startDesktopHost } from '@game-kit/desktop-host/main';
import { createSteamDesktopPlugin, STEAM_DEV_APP_ID } from '@game-kit/plugin-steam';
import { DESKTOP_STORAGE_SLOTS, GAME_APP_ID, GAME_TITLE, SETTINGS_STORAGE_KEY } from '../src/gameConfig';

declare const __GAME_KIT_CHANNEL__: string | undefined;

const channel = resolveBuildChannel({
  injectedChannel: typeof __GAME_KIT_CHANNEL__ !== 'undefined' ? __GAME_KIT_CHANNEL__ : undefined,
  envChannel: process.env.GAME_KIT_CHANNEL,
  defaultChannel: 'steam',
});

startDesktopHost({
  appId: GAME_APP_ID,
  channel,
  settingsStorageKey: SETTINGS_STORAGE_KEY,
  storageSlots: DESKTOP_STORAGE_SLOTS,
  window: {
    title: GAME_TITLE,
    preloadPath: join(__dirname, 'preload.cjs'),
    distIndexPath: join(__dirname, '..', 'dist', 'index.html'),
  },
  // Compile-time channel gate: standalone builds omit the optional Steam plugin completely.
  plugins:
    __GAME_KIT_CHANNEL__ === 'standalone'
      ? []
      : [
          createSteamDesktopPlugin({
            appId: STEAM_DEV_APP_ID,
          }),
        ],
});
