// Build the same editable source a new external game receives. No source aliases or linked packages.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { packLocalSdk } from './pack-local-sdk.mjs';
import { initExternalGame } from './game-kit-sdk.mjs';
import { runNpm, seedRegistryLock, tsc } from './sdk-consumer.mjs';
import { externalDirectory, jsonText } from './sdkProject.mjs';
import { millFrameDifference } from './millFrameDifference.mjs';

const repoRoot = resolve(import.meta.dirname, '..');
const out = join(repoRoot,'test-results/pixel-landscape');
const readJson = file => JSON.parse(readFileSync(file,'utf8'));
mkdirSync(out,{recursive:true});
const scratch = externalDirectory(repoRoot,mkdtempSync(join(tmpdir(),'gk-mill-')));
const game = join(scratch,'watermill');
const report = { errors: [] };
async function buildExternal() {
  const version = '0.1.0-landscape';
  const sdk = await packLocalSdk({ repoRoot, version, outRoot:join(scratch,'sdk'),
    only:['plugin-runtime','plugin-pixel-world','plugin-dev-console','sim-tools'] });
  assert.equal(sdk.candidate,true);
  const result = await initExternalGame({repoRoot,targetDir:game,plugins:['pixel-world'],version,releaseRoot:dirname(sdk.releaseDir)});
  const manifest = join(game,'package.json');
  seedRegistryLock(repoRoot,game,readJson(manifest));
  await runNpm(game,['install','--no-audit','--no-fund','--strict-peer-deps','--include=dev','--include=optional']);
  const lock = readJson(join(game,'package-lock.json'));
  const local = createRequire(manifest);
  for (const name of result.packages) {
    assert.equal(lock.packages[`node_modules/${name}`].integrity,sdk.packages[name].integrity);
  }
  const entry = realpathSync(local.resolve('@game-kit/plugin-pixel-world'));
  assert(entry.startsWith(realpathSync(game)+sep));
  const {createPixelWeather,createPixelWheelSpray} = await import(pathToFileURL(entry));
  assert.equal(typeof createPixelWheelSpray,'function');
  const {lighting,pond} = createPixelWeather('night');
  report.sdk = {version, packages:result.packages, skills:result.skills, sha256:sdk.packages['@game-kit/plugin-pixel-world'].sha256};
  const npm = args => execFileSync(process.platform==='win32' ? 'npm.cmd' : 'npm', args,
    {cwd:game,shell:process.platform==='win32',encoding:'utf8',stdio:'pipe',env:{...process.env,NODE_PATH:'',npm_config_offline:'true'}});
  const init = ['run','gk:pixel-landscape','--','--init','mill'];
  npm(init);
  const source = join(game,'mill/mill.ts'), original = readFileSync(source);
  assert.throws(()=>npm(init),/EEXIST/);
  assert.deepEqual(readFileSync(source),original);
  await tsc(game,['--ignoreConfig','--strict','--noEmit','--target','es2022','--module','esnext','--moduleResolution','bundler','mill/preview.ts']);
  npm(['run','build','--','mill','--base','./']);
  cpSync(join(game,'mill/dist'),join(out,'dist'),{recursive:true});
  return {kind:'pixel-world/pond-v1',art:'eighth',brassHighlight:1,lighting,pond};
}

async function inspect(page, url, look) {
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', m => { if (m.type()==='error' || /GL_INVALID|Shader Error/.test(m.text())) report.errors.push(m.text()); });
  await page.goto(`${url}?paused`);
  const canvas = page.locator('canvas');
  const click = selector => page.locator(selector).click();
  const capture = async name => {
    // Wait for the GPU queue and one compositor frame before comparing the displayed canvas.
    await canvas.evaluate(async node => {
      const gl = node.getContext('webgl2');
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      gl.flush();
      try {
        for (let i=0;i<120;i++) {
          await new Promise(requestAnimationFrame);
          const result = gl.clientWaitSync(fence,0,0);
          if (result===gl.WAIT_FAILED) throw Error('Capture fence failed');
          if (result!==gl.TIMEOUT_EXPIRED) { await new Promise(requestAnimationFrame); return; }
        }
        throw Error('Capture fence timed out');
      } finally { gl.deleteSync(fence); }
    });
    const image = await canvas.screenshot(name ? {path:join(out,name+'.png')} : {});
    assert.deepEqual(report.errors,[]);
    return image;
  };
  report.comparisons = {};
  async function compare(label, a, b, changed = false) {
    report.comparisons[label] = await millFrameDifference(page,label,a,b,changed);
  }
  const weather = sky => click(`[data-sky=${sky}]`);
  const density = n => page.selectOption('#density',String(n));
  const upload = async data => {
    await page.setInputFiles('#file',{name:'pond.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  };
  const shots = [];
  for (const sky of ['after','sun','rain','night']) {
    await weather(sky);
    const image = await capture(sky);
    assert(!shots.some(other => other.equals(image)),`Unchanged ${sky}`);
    shots.push(image);
  }
  const night = shots[3];
  // A recipe can remove water while leaving painted trees and grass intact.
  await upload({...look,pond:{...look.pond,enabled:false}});
  await page.waitForFunction(()=>document.querySelector('output').textContent.includes('已应用'));
  const disabled = await capture('disabled');
  await compare('disabled-water',night,disabled,true);
  await canvas.click({position:{x:720,y:631}});
  assert.equal(await page.textContent('output'),'落点在岸上');
  await compare('disabled-no-contact',disabled,await capture());
  await weather('sun');
  await upload(look);
  await page.waitForFunction(()=>document.querySelector('output').textContent.includes('已应用'));
  await compare('import',night,await capture());
  await upload({...look, pond:{...look.pond,wetness:3}});
  await page.waitForFunction(()=>document.querySelector('output').textContent.includes('Invalid pond wetness'));
  await compare('invalid',night,await capture());
  for (const id of ['mill','wheel','crossing','bank','loft']) {
    await page.selectOption('#lamp',id);
    await click('#switch');
    await compare(`off-${id}`,night,await capture(`off-${id}`),true);
    await click('#switch');
    await compare(`restore-${id}`,night,await capture());
  }
  const box = await canvas.boundingBox();
  assert.equal(box.width,1440); assert.equal(box.height,810);
  await page.mouse.move(box.x+680,box.y+320);
  await page.mouse.down(); await page.mouse.move(box.x+585,box.y+356,{steps:8}); await page.mouse.up();
  assert(!(await capture('turned')).equals(night));
  await click('#home');
  await compare('camera',night,await capture('returned'));
  await weather('after');
  await canvas.click({position:{x:720,y:631}});
  assert.equal(await page.textContent('output'),'水纹已触发');
  await compare('splash',shots[0],await capture('splash'),true);
  await click('#home');
  await compare('clear',shots[0],await capture());
  await canvas.click({position:{x:720,y:760}});
  assert.equal(await page.textContent('output'),'落点在岸上');
  await compare('dry',shots[0],await capture());
  await click('#step');
  await compare('step',shots[0],await capture('step'),true);
  await click('#pause');
  const motion = await capture('moving');
  await page.evaluate(() => new Promise(resolve => {
    const start = performance.now();
    function next(now) { if (now-start >= 1000) resolve(); else requestAnimationFrame(next); }
    requestAnimationFrame(next);
  }));
  await click('#pause');
  await compare('motion',motion,await capture('moving-later'),true);
  await click('#home');
  await compare('rewind',shots[0],await capture());
  await weather('night');
  report.timing = {};
  for (const n of [1,2,3]) {
    await density(n);
    const pic = await capture(`density-${n}`);
    await compare(`density-${n}`,night,pic,n!==3);
    assert.deepEqual(await canvas.boundingBox(),box);
    await canvas.click({position:{x:668,y:474}});
    assert.equal(await page.inputValue('#lamp'),'wheel');
    assert.equal(await page.textContent('#switch'),'点灯');
    await click('#switch');
    await compare(`pick-${n}`,pic,await capture());
    report.timing[n] = await page.evaluate(async () => {
      const gl = document.querySelector('canvas').getContext('webgl2');
      const gpu = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      const pixel = new Uint8Array(4);
      const sync = () => gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      const step = document.querySelector('#step');
      const samples = [];
      for (let i=0;i<5;i++) step.click();
      sync();
      if (gpu) gl.getParameter(gpu.GPU_DISJOINT_EXT);
      for (let n=0;n<12;n++) {
        if (!gpu) {
          const start = performance.now(); step.click(); sync(); samples.push(performance.now()-start); continue;
        }
        const q = gl.createQuery();
        gl.beginQuery(gpu.TIME_ELAPSED_EXT,q); step.click(); gl.endQuery(gpu.TIME_ELAPSED_EXT);
        for (let i=0;i<60 && !gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE);i++) await new Promise(requestAnimationFrame);
        if (!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE) || gl.getParameter(gpu.GPU_DISJOINT_EXT)) throw Error('Invalid GPU sample');
        samples.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6); gl.deleteQuery(q);
      }
      const sorted = [...samples].sort((a,b)=>a-b);
      return {renderer:gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
        method:gpu ? 'EXT_disjoint_timer_query_webgl2' : 'CPU + GPU + single pixel sync', samples,
        median:(sorted[5]+sorted[6])/2};
    });
    assert(report.timing[n].samples.every(value => value>0 && Number.isFinite(value)));
    await click('#home');
  }
  // Compare through the shipped navigation and installed package only.
  await weather('after');
  await click('#home');
  const advance = n=>page.evaluate(count=>{
    const step = document.getElementById('step');
    for (let i=0;i<count;i++) step.click();
  },n);
  await advance(12);
  const push = await capture('push');
  await click('#try');
  await page.locator('[data-mode=crafted][aria-pressed=true]').waitFor();
  await compare('default-painted-scene',shots[0],await capture());
  await advance(12);
  await compare('default-wheel',push,await capture());
  await page.keyboard.press('5');
  await compare('legacy-impact',push,await capture('legacy-impact'),true);
  await page.keyboard.press('6');
  await compare('wheel-restored',push,await capture());
  await page.goto(`${url}?paused`);
  await page.setViewportSize({width:390,height:780});
  await weather('sun');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:join(out,'narrow.png')});
  assert.deepEqual(report.errors,[]);
}

try {
  const look = await buildExternal();
  const app = await preview({root:out,configFile:false,preview:{host:'127.0.0.1',port:0}});
  try {
    const channel = process.env.E2E_CHANNEL ?? 'msedge';
    const browser = await chromium.launch(channel==='bundled' ? {} : {channel});
    try {
      const page = await browser.newPage({viewport:{width:1440,height:990}});
      report.browser = browser.version();
      await inspect(page,app.resolvedUrls.local[0],look);
    } finally { await browser.close(); }
  } finally { await app.close(); }
  writeFileSync(join(out,'verification.json'),jsonText(report));
  console.log('External SDK mill passed',report.sdk, Object.values(report.timing).map(t=>[t.method,t.median]));
} finally { rmSync(scratch,{recursive:true,force:true}); }
