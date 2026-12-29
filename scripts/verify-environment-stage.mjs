// Exercise the public layer and actual WebGL uploads, either from workspace sources or an installed SDK.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { build } from 'esbuild';
import { initExternalGame } from './game-kit-sdk.mjs';
import { runNpm } from './sdk-consumer.mjs';
import { discoverWorkspaceAliases } from './workspaceAliases.mjs';

const root = resolve(import.meta.dirname, '..');
const api = 'export { createPixelStage, loadPixelEnvironment, mountPixelEnvironment } from "@game-kit/plugin-pixel-stage";';

export async function environmentBundle(dir, sdkManifest) {
  const project = sdkManifest ? mkdtempSync(join(tmpdir(), 'gk-env-')) : root;
  try {
    if (sdkManifest) {
      const sdk = JSON.parse(readFileSync(sdkManifest, 'utf8'));
      await initExternalGame({ repoRoot:root, targetDir:project, version:sdk.version, slug:'garden',
        releaseRoot:dirname(dirname(resolve(sdkManifest))), plugins:['pixel-stage'] });
      await runNpm(project, ['install', '--no-audit', '--no-fund']);
      const windows = process.platform === 'win32';
      execFileSync(windows ? 'npm.cmd' : 'npm', ['run','gk:pixel-b','--','--environment','bridge','--out','garden'],
        {cwd:project, shell:windows, stdio:['ignore','pipe','inherit']});
      const scene = JSON.parse(readFileSync(join(project,'garden/scene.json'), 'utf8'));
      for (const name of ['scene.json', ...Object.values(scene.files)]) {
        assert(readFileSync(join(project,'garden',name)).equals(readFileSync(join(dir,'bridge',name))), `SDK export differs: ${name}`);
      }
      writeFileSync(join(project,'src/environment.ts'), api + `
        import { createPixelStage, loadPixelEnvironment, mountPixelEnvironment } from '@game-kit/plugin-pixel-stage';
        export async function garden(host: HTMLElement) {
          const player = await loadPixelEnvironment('./garden/scene.json');
          const stage = await createPixelStage({host, viewport:{artWidth:player.scene.width,artHeight:player.scene.height}});
          const layer = mountPixelEnvironment(stage, player);
          layer.draw(1.8, [{x:55,y:500,age:.4,radius:20}]);
          return () => stage.destroy();
        }`);
      await runNpm(project, ['run','typecheck']);
    }
    const result = await build({absWorkingDir:project, stdin:{contents:api, resolveDir:project},
      alias:sdkManifest ? {} : discoverWorkspaceAliases(root), bundle:true, write:false, platform:'browser',
      format:'iife', globalName:'stageApi', tsconfigRaw:{}, metafile:true});
    const inputs = Object.keys(result.metafile.inputs);
    if (sdkManifest) {
      assert(inputs.some(input => input.includes('node_modules/@game-kit/plugin-pixel-stage/dist/')));
      assert(!inputs.some(input => input.startsWith('..')));
    }
    return result.outputFiles[0].contents;
  } finally {
    if (sdkManifest) rmSync(project, {recursive:true, force:true});
  }
}

async function runCase(scenePath) {
  const {createPixelStage, loadPixelEnvironment, mountPixelEnvironment} = stageApi;
  const ensure = (ok, message) => { if (!ok) throw Error(message); };
  const host = document.querySelector('main');
  const player = await loadPixelEnvironment(scenePath);
  const {width, height, look, lamps, files, pool} = player.scene;
  host.style.width = width+'px'; host.style.height = height+'px';
  const stage = await createPixelStage({host, viewport:{artWidth:width,artHeight:height},
    reducedMotion:false, maxDevicePixelRatio:1, preserveDrawingBuffer:true});
  const wait = () => new Promise(resolve => requestAnimationFrame(resolve));
  const layer = mountPixelEnvironment(stage, player, {playing:false});
  const texture = layer.sprite.texture.source;
  await wait(); await wait();
  const snapshot = () => player.canvas.toDataURL();
  const display = () => {stage.app.render(); return stage.canvas.toDataURL();};
  layer.draw(1.8);
  const reference = snapshot(), screen = display();
  // Different canvas backing types may use different lossless PNG encodings.
  const readback = document.createElement('canvas'); readback.width = width; readback.height = height;
  const read = readback.getContext('2d'); read.drawImage(stage.canvas,0,0);
  const presented = new Uint32Array(read.getImageData(0,0,width,height).data.buffer);
  const native = new Uint32Array(player.canvas.getContext('2d').getImageData(0,0,width,height).data.buffer);
  ensure(native.every((p,i)=>p===presented[i]), 'WebGL canvas differs from native-size environment');
  layer.draw(3.4);
  ensure(snapshot() !== reference && display() !== screen, 'Texture did not update');
  layer.draw(1.8);
  ensure(snapshot() === reference, 'Seeking depends on previous frame');
  stage.setReducedMotion(true); await wait(); await wait();
  const still = snapshot();
  layer.draw(4.5); ensure(snapshot() === still && still !== reference, 'Reduced motion drift');
  stage.setReducedMotion(false); await wait(); await wait();
  layer.playing = true; await wait(); await wait(); layer.playing = false;
  ensure(layer.time > 4.5 && snapshot() !== still, 'Stage clock did not resume');
  const pausedAt = layer.time; await wait(); ensure(layer.time === pausedAt, 'Stage clock advanced while paused');
  for (const key of ['wave','speed','breakup','wind','direction','rain','reflection','water','plants','sway']) {
    if (!player.scene.plants && !player.scene.flag && (key === 'plants' || key === 'sway')) continue;
    player.draw(1.8,{...look,[key]:key === 'direction' ? -1 : typeof look[key] === 'boolean' ? false : 0});
    ensure(snapshot() !== reference, 'No visible change for '+key);
  }
  const shots = {};
  for (const sky of ['sun','rain','after','night']) {
    for (const [mode, letter] of [['original','A'],['water','B'],['full','C']]) {
      player.draw(1.8,{...look,sky},mode); shots[sky+'-'+letter] = snapshot();
    }
  }
  for (let off=1;off<(1<<lamps.length);off++) {
    player.draw(1.8,{...look,off}); shots['off-'+off] = snapshot();
    ensure(shots['off-'+off] !== reference,'Switching a lamp did not affect the scene');
  }
  player.draw(1.8); ensure(snapshot() === reference, 'Lamp restore mismatch');
  const mask = new Image(); mask.src = new URL(files.surface,new URL(scenePath,location.href)); await mask.decode();
  const scratch = document.createElement('canvas'); scratch.width = width; scratch.height = height;
  const ctx = scratch.getContext('2d'); ctx.drawImage(mask,0,0);
  const data = ctx.getImageData(0,0,width,height).data;
  const impulse = kind => {
    const i = data.findIndex((v,n) => n%4 === 1 && v === kind && (n>>2)%width > 25 && (n>>2)%width < width-25);
    if (i<0) return false;
    const x=(i>>2)%width, y=Math.floor((i>>2)/width);
    player.draw(1.8,look,'full',[{x,y,age:.5,radius:22}]);
    ensure((snapshot() !== reference) === (kind===1), 'Unexpected impulse response on surface '+kind);
    return true;
  };
  ensure(!pool || impulse(1), 'Missing open water');
  const protectedWater = impulse(7);
  const gl = stage.canvas.getContext('webgl2') ?? stage.canvas.getContext('webgl');
  const gpu = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = gl.getParameter(gpu?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  const timing = {};
  for (const mode of ['original','full']) {
    layer.mode=mode;
    const intervals=[], times=[], draws=[];
    let last=0;
    for (let n=0;n<36;n++) {
      await wait(); const now=performance.now();
      layer.draw(n/30); const prepared=performance.now();
      stage.app.render(); const submitted=performance.now();
      if (n>=6) { intervals.push(now-last); times.push(prepared-now); draws.push(submitted-prepared); }
      last=now;
    }
    const percentile = (a,q) => +a.sort((a,b)=>a-b)[Math.floor(q*a.length)].toFixed(2);
    timing[mode] = {frameMedianMs:percentile(intervals,.5), frameP95Ms:percentile(intervals,.95),
      paintMedianMs:percentile(times,.5), submitMedianMs:percentile(draws,.5),
      rgbaBytes:width*height*4, heapBytes:performance.memory?.usedJSHeapSize};
  }
  const second = await loadPixelEnvironment(scenePath);
  second.draw(2.6,{...look,sky:'sun'});
  const sun = second.canvas.toDataURL();
  layer.mode='full'; layer.draw(1.8);
  ensure(snapshot() === reference && second.canvas.toDataURL() === sun, 'Players shared mutable state');
  layer.destroy(); layer.destroy();
  ensure(texture.destroyed && player.canvas.width===0 && !stage.getLayer('backdrop').children.length, 'Layer not released');
  const again = mountPixelEnvironment(stage,second,{playing:false});
  again.draw(1.8); ensure(display() === screen, 'Reload differs');
  const source = again.sprite.texture.source;
  stage.destroy();
  ensure(source.destroyed && second.canvas.width===0 && !host.childElementCount, 'Stage did not release its environment');
  return {shots, report:{width,height,renderer,timing,protectedWater,released:true}};
}

export async function verifyStage(browser, url, dir, names, sdkManifest, scenes) {
  const bundle = await environmentBundle(scenes, sdkManifest);
  const page = await browser.newPage({ viewport:{width:1280,height:860}, deviceScaleFactor:1 });
  // Only the test fixture is supplied here. All scene and layer requests hit the production server.
  await page.route(url+'stage-fixture', r=>r.fulfill({contentType:'text/html',body:'<main></main><script src="fixture.js"></script>'}));
  await page.route(url+'fixture.js', r=>r.fulfill({contentType:'text/javascript',body:Buffer.from(bundle)}));
  await page.goto(url+'stage-fixture');
  const results={};
  for (const [i,name] of names.entries()) {
    const {shots,report}=await page.evaluate(runCase, `/environment/${i}/scene.json`);
    if (name==='bridge') assert(report.protectedWater, 'No protected bridge water samples');
    for (const [key,data] of Object.entries(shots)) writeFileSync(join(dir,`${name}-${key}.png`),Buffer.from(data.split(',')[1],'base64'));
    results[name]=report;
  }
  await page.close();
  return results;
}
