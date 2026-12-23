import { buildElectronEntries } from '@game-kit/desktop-host/build';

const channel = process.argv.includes('--standalone') || process.env.GAME_KIT_CHANNEL === 'standalone'
  ? 'standalone'
  : 'steam';

console.log(`[starter-game] building electron entries (channel=${channel})`);

await buildElectronEntries({
  outDir: process.env.GAME_KIT_ELECTRON_OUT,
  mainEntry: 'electron/main.ts',
  preloadEntry: 'electron/preload.ts',
  channel,
  external: channel === 'standalone' ? [] : ['steamworks-ffi-node', 'koffi'],
});
