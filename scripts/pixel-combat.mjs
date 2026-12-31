import { copyFileSync, cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { digest } from './sdkProject.mjs';

const { values } = parseArgs({ options: { init: { type: 'string' }, 'font-dir': { type: 'string' } } });
if (!values.init) throw new Error('Expected --init <new directory> [--font-dir <Fusion Pixel 12px directory>]');
const root = resolve(import.meta.dirname, '..');
const source = join(root, 'tools/asset-pipelines');
const dir = resolve(values.init);
const font = resolve(values['font-dir'] ?? join(root, 'test-results/pixel-font'));
const face = readFileSync(join(font, 'fusion-pixel-12px-monospaced-zh_hans.otf.woff2'));
if (digest(face) !== '0e49529cca455fb1a2c3d7095a3e4f0478a9d43a52591d7d43c91658ae3ae5fd') {
  throw new Error('Expected Fusion Pixel 12px Monospaced zh_hans 2026.11.10. See tools/asset-pipelines/README.md');
}
const vendor = join(root, 'packages/plugin-pixelfx/vendor');
const licenses = join(font, 'LICENSES');
const notices = [join(vendor, 'LICENSE'), join(vendor, 'NOTICE.md'), join(font, 'OFL.txt'),
  ...readdirSync(licenses, {recursive:true}).filter(f => f.endsWith('.txt')).sort().map(f => join(licenses, f))];
const credits = notices.map(file => readFileSync(file, 'utf8')).join('\n');
mkdirSync(resolve(dir, '..'), {recursive:true});
mkdirSync(dir);
cpSync(join(source,'pixel-combat'), join(dir,'pixel-combat'), {recursive:true});
cpSync(join(source,'snow-kiln'), join(dir,'snow-kiln'), {recursive:true});
const tide = join(dir,'tide-bell');
mkdirSync(tide);
for (const name of ['hero.mjs','hero-parts.mjs','titan.mjs','titan-plates.mjs','titan-rig.mjs','quay.mjs','belfry.png','hud.mjs','tsconfig.core.json']) {
  copyFileSync(join(source,'tide-bell',name),join(tide,name));
}
cpSync(join(source,'tide-bell/src'), join(tide,'src'), {recursive:true});
mkdirSync(join(dir,'public'));
writeFileSync(join(dir,'public/bell.woff2'),face);
writeFileSync(join(dir,'public/credits.txt'),`Fusion Pixel 12px · PixelFX · Tide Bell background generated with GPT Image 2 and reduced with game-kit majority.\n${credits}`);
writeFileSync(join(dir,'index.html'),`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>雪窑裂瓷 · 潮钟断甲</title><link rel="license" href="./credits.txt">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='%23253154' d='M2 2h12v12H2z'/%3E%3Cpath fill='%23ff9146' d='M8 1l5 8-3 5H6L3 9z'/%3E%3Cpath fill='%23fff1a8' d='M8 7l2 4-2 2-2-2z'/%3E%3C/svg%3E">
<style>@font-face{font-family:bell;src:url('./bell.woff2') format('woff2')}
body{margin:0;background:#100e21;height:100dvh;display:grid;place-items:center}main{position:relative;width:min(100vw,150.94dvh,1280px);aspect-ratio:640/424;touch-action:none;user-select:none}
@media(max-width:639px) and (orientation:portrait){main{width:min(100vw,96.38dvh);aspect-ratio:640/664}}</style>
<main aria-label="双场景战斗。T 换锤，Y 切换同输入对照，Shift 加 Y 原速重放。M 切场，转场时空格暂停，Esc 跳过。R 挑战，回车演示，空格暂停，句点单步，N 到下一次交手。"></main>
<script type="module" src="./pixel-combat/main.mjs"></script></html>`);
console.log(JSON.stringify({directory:dir, entry:'index.html', runtime:['@game-kit/plugin-runtime','@game-kit/plugin-pixel-stage','@game-kit/plugin-pixelfx','pixi.js']}));
