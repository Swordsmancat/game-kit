import { exposeDesktopHostPreload } from '@game-kit/desktop-host/preload';
import { createSteamPreloadExtension } from '@game-kit/plugin-steam/preload';

declare const __GAME_KIT_CHANNEL__: string | undefined;

exposeDesktopHostPreload({
  channel: typeof __GAME_KIT_CHANNEL__ !== 'undefined' ? __GAME_KIT_CHANNEL__ : 'dev',
  plugins: __GAME_KIT_CHANNEL__ === 'standalone' ? [] : [createSteamPreloadExtension()],
});
