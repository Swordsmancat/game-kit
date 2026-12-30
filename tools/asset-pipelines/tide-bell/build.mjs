import { build } from 'esbuild'
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../../..')
const out = resolve(root, 'test-results/sprite-forge/tide-bell')
const font = resolve(root, 'test-results/pixel-font')
const fx = resolve(root, 'packages/plugin-pixelfx/vendor')
const notices = (await readdir(`${font}/LICENSES`, {recursive:true}))
  .filter(file => file.endsWith('.txt')).sort().map(file => `${font}/LICENSES/${file}`)
const credits = (await Promise.all([`${fx}/LICENSE`,`${fx}/NOTICE.md`,`${font}/OFL.txt`,...notices].map(file => readFile(file,'utf8')))).join('\n')
const bundle = await build({entryPoints:[resolve(import.meta.dirname,'main.mjs')],bundle:true,format:'iife',
  write:false,loader:{'.png':'dataurl'}, minify:true, target:'es2022'})
const face = await readFile(`${font}/fusion-pixel-12px-monospaced-zh_hans.otf.woff2`, 'base64')
await mkdir(out,{recursive:true})
await writeFile(`${out}/index.html`, `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>潮钟断甲 · 暮潮遗钟</title>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<style>@font-face{font-family:bell;src:url(data:font/woff2;base64,${face}) format('woff2')}
body{margin:0;background:#100e21;display:grid;place-items:center;height:100dvh;overflow:hidden}
canvas{width:min(100vw,calc(100dvh * 640 / 424),1280px);height:auto;image-rendering:pixelated;touch-action:none;user-select:none}</style>
<canvas width="640" height="424" aria-label="潮钟断甲。A D 移动，J 攻击，K 后撤，L 换武，空格暂停，句点逐帧，R 重新挑战，回车看演示。"></canvas>
<script type="text/plain" id="credits">Fusion Pixel 12px · PixelFX · Bell tower plate generated with GPT Image 2 and reduced with game-kit majority.\n${credits}</script>
<script>${bundle.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script></html>`)
console.log(`${out}/index.html`)
