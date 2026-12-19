/**
 * Builds esbuild `BuildOptions` hardened for Douyin Mini Game runtimes:
 * - Single IIFE `game.js` targeting ES2019
 * - Safe `Intl` fallback for Android JS engines missing `Intl`
 * - Top-level `try/catch` wrapper surfacing boot errors via `tt.showModal`
 *   instead of hanging forever at 100% loading.
 */
export function createDouyinBundleOptions(config) {
  const intlVar = config.intlShimGlobal ?? '__douyinIntl';
  const errorTitle = JSON.stringify(config.bootErrorTitle ?? '游戏启动出错');

  return {
    entryPoints: [config.entryPoint],
    bundle: true,
    minify: config.minify ?? true,
    sourcemap: config.sourcemap ?? false,
    format: 'iife',
    target: [...(config.target ?? ['es2019'])],
    platform: 'browser',
    outfile: config.outfile,
    ...(config.alias ? { alias: { ...config.alias } } : {}),
    define: {
      'process.env.NODE_ENV': '"production"',
      Intl: intlVar,
      ...(config.define ?? {}),
    },
    banner: {
      js: `"use strict";var ${intlVar}=typeof Intl==="undefined"?{}:Intl;try{`,
    },
    footer: {
      js:
        '}catch(e){var m="";try{m=String((e&&(e.stack||e.message))||e)}catch(_){m="unknown"}' +
        'try{console.error("[game-error] boot:",m)}catch(_){}' +
        `try{if(typeof tt!=="undefined"&&tt.showModal){tt.showModal({title:${errorTitle},content:("boot: "+m).slice(0,420),showCancel:false})}}catch(_){}}`,
    },
  };
}
