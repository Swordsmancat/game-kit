import { build } from 'esbuild';

/**
 * Bundles Electron main & preload TypeScript entries cleanly to CJS with compile-time channel macros.
 * Authored as native ESM `.mjs` with a sibling `.d.ts` so `node scripts/build-electron.mjs` runs directly
 * even when consumed via `node_modules/@game-kit/desktop-host/build`.
 */
export async function buildElectronEntries(options) {
  const outDir = options.outDir ?? 'dist-electron';
  const target = options.target ?? 'node22';
  const externalMain = Array.from(new Set(['electron', ...(options.external ?? [])]));

  await Promise.all([
    build({
      entryPoints: [options.mainEntry],
      outfile: `${outDir}/main.cjs`,
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target,
      sourcemap: true,
      define: {
        __GAME_KIT_CHANNEL__: JSON.stringify(options.channel),
        ...(options.define ?? {}),
      },
      external: externalMain,
    }),
    build({
      entryPoints: [options.preloadEntry],
      outfile: `${outDir}/preload.cjs`,
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target,
      sourcemap: true,
      define: {
        __GAME_KIT_CHANNEL__: JSON.stringify(options.channel),
        ...(options.define ?? {}),
      },
      external: ['electron'],
    }),
  ]);
}
