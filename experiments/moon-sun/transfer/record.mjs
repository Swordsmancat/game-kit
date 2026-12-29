import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { bundle, here, launch } from '../build.mjs';
import { src, ridge, buildFolio } from './build.mjs';
import { examine } from './probes.mjs';

await buildFolio();
mkdirSync(ridge,{recursive:true});
const api=await build({...bundle,globalName:'pass',metafile:true,stdin:{resolveDir:src,contents:`
  export * from './pass';
  import {openStudy} from '../paint';
  import {setLight,draw,stage} from '../route';
  export function grove(host,edition,night) {
    const old=openStudy(host,edition);
    setLight(old.world,night);
    draw(old.grove,stage(old.world,old.grove,0));
    const result=old.world.canvas.toDataURL();
    old.world.dispose();
    return result;
  }`}});
const digest=buffer=>createHash('sha256').update(buffer).digest('hex');
const sources=Object.fromEntries(Object.keys(api.metafile.inputs).filter(f=>f.endsWith('.ts')&&!f.includes('node_modules')).map(f=>[f,digest(readFileSync(f))]));
const browser=await chromium.launch(launch);
const errors=[];
const page=await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if (m.type()==='error' || /INVALID_|Shader Error/.test(m.text())) errors.push(m.text());});
const png=url=>Buffer.from(url.split(',')[1],'base64');
const stills=new Map([[0,''],[30,'-walk'],[60,'-turn'],[90,'-swing'],[143,'-wide']]);

async function film(stem,night,fps,frames) {
  const encoder=spawn('python',[join(here,'encode.py'),stem+'.webm',String(fps),String(frames)],{stdio:['pipe','inherit','inherit']});
  const done=once(encoder,'close');
  const hash=createHash('sha256');
  try {
    for (let frame=0;frame<frames;frame++) {
      const bytes=png(await page.evaluate(([night,frame])=>{
        active.draw({...pass.opening,night,frame});
        return active.world.canvas.toDataURL();
      },[night,frame]));
      hash.update(bytes);
      if (stills.has(frame)) writeFileSync(stem+stills.get(frame)+'.png',bytes);
      const length=Buffer.allocUnsafe(4);
      length.writeUInt32BE(bytes.length);encoder.stdin.write(length);
      if (!encoder.stdin.write(bytes)) await once(encoder.stdin,'drain');
    }
  } finally { encoder.stdin.end(); }
  assert.equal((await done)[0],0,'VP9 encoding failed');
  return hash.digest('hex');
}

function setup(edition) {
  const proto=WebGL2RenderingContext.prototype;
  const hooks=new Map();
  let calls=0, bytes=0, instances=0;
  function hook(key,count) {
    const original=proto[key]; hooks.set(key,original);
    proto[key]=function(...args){count(...args);return original.apply(this,args);};
  }
  for (const key of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']) hook(key,()=>calls++);
  hook('bufferData',(_,data)=>bytes+=data.byteLength??data);
  try {
    window.active=pass.openPass(document.querySelector('main'),edition);
    active.draw(pass.opening);
  } finally {for (const [key,original] of hooks) proto[key]=original;}
  const {world,meadow}=active;
  world.scene.traverse(o=>{if (o.isInstancedMesh) instances+=o.count;});
  const gl=world.canvas.getContext('webgl2');
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  return {edition,renderer:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),calls,bytes,instances,
    lights:world.lighting.lights.length,bounceBytes:meadow?.image.data.byteLength??0};
}
async function measure() {
  const next=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())));
  for (let i=0;i<24;i++) {await next();active.draw({...pass.opening,frame:i});}
  let start=await next();
  const intervals=[];
  for (let i=0;i<pass.frames;i++) {
    active.draw({...pass.opening,frame:i});
    const end=await next();intervals.push(Number((end-start).toFixed(2)));start=end;
  }
  const sorted=[...intervals].sort((a,b)=>a-b);
  const q=p=>sorted[Math.ceil(sorted.length*p)-1];
  return {warmup:24,median:q(.5),p95:q(.95),intervals};
}
async function close() {
  assert.deepEqual(await page.evaluate(()=>{
    const error=active.world.canvas.getContext('webgl2').getError();
    active.dispose();window.active=undefined;
    return [error,document.querySelectorAll('canvas').length];
  }),[0,0]);
  assert.deepEqual(errors,[]);
}
try {
  await page.setContent('<body style="margin:0"><main style="width:960px;height:540px"></main>');
  await page.addScriptTag({content:api.outputFiles[0].text});
  const {frames,fps,editSite}=await page.evaluate(()=>({frames:pass.frames,fps:pass.fps,editSite:pass.editSite}));
  const report={browser:browser.version(),sources,frames,fps,editSite,seed:734,logical:[480,270],viewport:[960,540],runs:[]};
  // The same planting function still serves the accepted grove. Check against
  // retained originals instead of regenerating the comparison reference.
  for (const night of [false,true]) {
    const bytes=png(await page.evaluate(night=>pass.grove(document.querySelector('main'),3,night),night));
    const file=`w3-${night?'night':'day'}.png`;
    assert.equal(digest(bytes),digest(readFileSync(join(here,'selected/grove',file))),file+' changed in the original grove');
  }
  for (const edition of [2,3]) {
    const run=await page.evaluate(setup,edition);
    run.edits=await page.evaluate(examine);
    for (const [label,values] of Object.entries({original:{},up:{height:1},down:{height:-1},side:{side:true},restored:{}})) {
      const image=png(await page.evaluate(values=>{
        active.draw({...pass.opening,close:true,frame:30,...values});
        return active.world.canvas.toDataURL();
      },values));
      const stem=join(ridge,`w${edition}-patch-`);
      if (label==='restored') assert.equal(digest(image),digest(readFileSync(stem+'original.png')));
      else writeFileSync(stem+label+'.png',image);
    }
    run.timing=await page.evaluate(measure);
    console.log(`W${edition}`,run.renderer,run.calls,run.bytes,run.instances,run.edits,run.timing.median,run.timing.p95);
    report.runs.push(run);
    await close();
  }
  const [w2,w3]=report.runs;
  for (const key of ['instances','lights','calls','renderer']) assert.equal(w2[key],w3[key],key);
  for (const run of report.runs) {
    const {edition}=run;
    await page.evaluate(setup,edition);
    for (const phase of ['day','night']) {
      run[phase]=await film(join(ridge,`w${edition}-${phase}`),phase==='night',fps,frames);
      console.log(`W${edition} ${phase} · ${frames} frames`,run[phase]);
    }
    await close();
  }
  writeFileSync(join(ridge,'measurements.json'),JSON.stringify(report,null,2)+'\n');
} finally {await browser.close();}
