import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { bundle, here, launch, root } from '../../build.mjs';

const out=join(root,'test-results/moon-sun-third/woods');
mkdirSync(out,{recursive:true});
const api=await build({...bundle,globalName:'woods',metafile:true,stdin:{resolveDir:import.meta.dirname,
  contents:`export * from './scene';export * from './probes.mjs'`}});
const sources={};
for(const file of Object.keys(api.metafile.inputs)) {
  if (!/\.(ts|mjs)$/.test(file) || file.includes('node_modules')) continue;
  sources[file]=createHash('sha256').update(readFileSync(file)).digest('hex');
}
const browser=await chromium.launch(launch);
const errors=[];
const page=await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'||/INVALID_|Shader Error/.test(m.text())) errors.push(m.text());});
const png=url=>Buffer.from(url.slice(url.indexOf(',')+1),'base64');

async function singleView(run) {
  const host=document.querySelector('main');
  const {draw,dispose,world}=woods.openWoods(host);
  const gl=world.canvas.getContext('webgl2');
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER);
  const next=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())));
  const shot={...run,frame:0,turn:0,zoom:1};
  const warmup=24, intervals=[];
  try {
    for(let i=0;i<warmup;i++) {
      await next();
      shot.frame=(i*6)%woods.frames;
      draw(shot);
    }
    let last=await next();
    for(shot.frame=0;shot.frame<woods.frames;shot.frame++) {
      draw(shot);
      const now=await next();
      intervals.push(Number((now-last).toFixed(3)));
      last=now;
    }
    const ranked=[...intervals].sort((a,b)=>a-b);
    const overBudget=ranked.filter(t=>t>1000/woods.fps).length;
    return {renderer,error:gl.getError(),timing:{warmup,intervals,overBudget,
      median:ranked[Math.ceil(.5*ranked.length)-1],p95:ranked[Math.ceil(.95*ranked.length)-1]}};
  } finally {dispose();}
}

async function film(stem,run,report) {
  const encoder=spawn('python',[join(here,'encode.py'),stem+'.webm',String(report.fps),String(report.frames)],
    {stdio:['pipe','inherit','inherit']});
  const done=once(encoder,'close');
  const hash=createHash('sha256');
  const length=Buffer.allocUnsafe(4);
  const cues=new Set(report.cues.map(c=>c.frame));
  const samples=[];
  try {
    for(let frame=0; frame<report.frames; frame++) {
      const {image,input}=await page.evaluate(shot=>{
        const {draw,world,ranger}=active;
        draw(shot);
        const actor=ranger.root;
        return {image:world.canvas.toDataURL(),input:[world.view,actor.position,actor.rotation.y,
          world.lighting,actor.children.filter(m=>m.isSkinnedMesh).map(m=>Array.from(m.skeleton.boneMatrices))]};
      },{frame,night:run.night,clear:run.clear,turn:0,zoom:1});
      const bytes=png(image);
      samples.push(createHash('sha256').update(JSON.stringify(input)).digest('hex'));
      hash.update(bytes);
      if(cues.has(frame)) writeFileSync(`${stem}-${frame}.png`,bytes);
      length.writeUInt32BE(bytes.length);
      encoder.stdin.write(length);
      if (!encoder.stdin.write(bytes)) await once(encoder.stdin,'drain');
    }
  } finally {encoder.stdin.end();}
  assert.equal((await done)[0],0,'VP9 encoding failed');
  run.framesPngSha256=hash.digest('hex');
  run.motionSha256=createHash('sha256').update(samples.join('')).digest('hex');
}

async function close() {
  const result=await page.evaluate(()=>{
    const {world,dispose}=active;
    const gl=world.canvas.getContext('webgl2'),error=gl.getError();
    const residual=new Set();
    function watch(resource) {
      if (residual.has(resource)) return;
      residual.add(resource);
      resource.addEventListener('dispose',()=>residual.delete(resource));
    }
    world.scene.traverse(o=>{
      if (!o.isMesh) return;
      watch(o.geometry); watch(o.material);
      if (o.isInstancedMesh) watch(o);
      if (o.isSkinnedMesh) watch(o.skeleton.boneTexture);
    });
    const tracked=residual.size;
    dispose();window.active=undefined;
    return {tracked,remaining:residual.size,canvases:document.querySelectorAll('canvas').length,
      children:world.scene.children.length,error};
  });
  assert.equal(result.error+result.remaining+result.canvases+result.children,0,'Cleanup or GL error');
  assert.deepEqual(errors,[]);
  return result;
}

try {
  await page.setContent('<body style="margin:0"><main style="width:960px;height:540px"></main>');
  await page.addScriptTag({content:api.outputFiles[0].text});
  const {fps,frames,cues}=await page.evaluate(()=>({fps:woods.fps,frames:woods.frames,cues:woods.cues}));
  const report={browser:browser.version(),sources,fps,frames,cues,logical:[480,270],viewport:[960,540],
    timing:'ms between rAF callbacks, standalone view, no readback or encoder; overBudget >1000/24 ms',
    controls:'changed, actorFootprint and solid use full-display RGBA differences with indicated geometry hidden from camera only. Shadows compare raw solar depth texels; sun rays sample static geometry 8 cm above feet.',
    fineLines:'frame 143 frozen slow orbit. Arrays: 8-connected logical pre-light pixel counts isolated by camera-only subtraction. Ring tube .028 m vs .037 m trial only. Sword unchanged.',
    runs:[],checks:[]};
  for(const night of [false,true]) {
    for(const clear of [false,true]) {
      const {renderer,timing,error}=await page.evaluate(singleView,{night,clear});
      report.renderer??=renderer;
      assert.equal(renderer,report.renderer);
      assert.equal(error,0);
      assert.equal(await page.locator('canvas').count(),0);
      report.runs.push({night,clear,timing});
      console.log(night?'Night':'Day',clear?'clear':'base',renderer,timing.median,timing.p95,timing.overBudget);
    }
  }
  for(const run of report.runs) {
    await page.evaluate(()=>{window.active=woods.openWoods(document.querySelector('main'));});
    const phase=run.night?'night':'day', variant=run.clear?'clear':'base';
    await film(join(out,`${phase}-${variant}`),run,report);
    if (run.clear) {
      assert.equal(run.motionSha256,report.runs.find(r=>r.night===run.night && !r.clear).motionSha256);
      const {stills,...evidence}=await page.evaluate(night=>woods.examine(active,night),run.night);
      for(const [id,url] of Object.entries(stills)) {
        writeFileSync(join(out,`${run.night?'night-':''}${id}.png`),png(url));
      }
      report.checks.push(evidence);
    }
    run.cleanup=await close();
    console.log(phase,variant,run.framesPngSha256,run.cleanup);
  }
  writeFileSync(join(out,'measurements.json'),JSON.stringify(report,null,2)+'\n');
} finally { await browser.close(); }
