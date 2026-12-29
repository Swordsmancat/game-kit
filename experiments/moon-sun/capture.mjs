import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { alias, bundle, here, root, out, launch } from './build.mjs';

// --reference uses a copy of the unmodified example. A normal rebuild uses W0 from the workspace.
const reference = process.argv.includes('--reference');
const timing = process.argv.includes('--timing');
const dir = join(out, reference ? 'reference' : 'grove');
const prefix = reference ? '../../test-results/moon-sun/reference' : '../../packages/plugin-pixel-world';
mkdirSync(dir,{recursive:true});
const api = await build({...bundle, globalName:'study', metafile:true,
  alias:reference ? {...alias, '@game-kit/plugin-pixel-world':join(dir,'src/index.ts')} : alias,
  stdin:{resolveDir:here, loader:'ts', contents:`
    ${reference ? `import { createPixelWorld } from '@game-kit/plugin-pixel-world';
    import { groveView, createGrove } from '${prefix}/example/grove';
    function openStudy(host: HTMLElement) {
      const world = createPixelWorld({host,view:groveView});
      return {world,grove:createGrove(world)};
    }` : "import { openStudy } from './paint';"}
    import { frames, fps, stage, draw, setLight } from './route';
    export {frames, fps};
    export function open(variant: number) {
      const {world,grove} = openStudy(document.querySelector('main')!,variant);
      const gl = world.canvas.getContext('webgl2')!;
      function render(frame:number,night:boolean) {
        setLight(world,night);
        draw(grove,stage(world,grove,frame));
      }
      function motionProof() {
        const {canvas, view} = world;
        const w = canvas.width, h = canvas.height;
        const baseline = new Uint8Array(w*h*4), test = new Uint8Array(baseline.length);
        const read = bytes=>gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
        setLight(world,false);
        const fixedPose = stage(world,grove,0);
        draw(grove,fixedPose);
        read(baseline);
        const {x,z,yaw,pixelsPerMetre} = view;
        const compare = shift=>{
          read(test);
          let pixels=0,large=0;
          for(let y=0;y<h;y++)for(let col=0;col<w-shift;col++){
            const i=(y*w+col)*4,j=i+shift*4;
            const delta=Math.max(Math.abs(test[i]-baseline[j]),Math.abs(test[i+1]-baseline[j+1]),Math.abs(test[i+2]-baseline[j+2]));
            if(delta) pixels++;
            if(delta>24) large++;
          }
          return {shift,pixels,large,area:(w-shift)*h};
        };
        const pan=[];
        for(let shift=1;shift<=6;shift++){
          const delta=shift/(pixelsPerMetre*2);
          view.x=x+Math.cos(yaw)*delta;
          view.z=z-Math.sin(yaw)*delta;
          draw(grove,fixedPose);
          pan.push(compare(shift));
        }
        view.x=x;view.z=z;
        draw(grove,fixedPose);
        const restored=compare(0);
        draw(grove,{time:.25,moving:false,attack:.25});
        return {pan,restored,animation:compare(0)};
      }
      return {gl,world,render,motionProof,dispose:world.dispose};
    }`}});
const hash = bytes=>createHash('sha256').update(bytes).digest('hex');
const sources = Object.fromEntries(Object.keys(api.metafile.inputs).filter(name=>name.endsWith('.ts')&&!name.includes('node_modules')).map(name=>[relative(root,name).replaceAll('\\','/'),hash(readFileSync(name))]));
const browser = await chromium.launch(launch);
const page = await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'||/INVALID_|Shader Error/.test(m.text()))errors.push(m.text());});
const report = {browser:browser.version(),sources,viewport:[960,540],logical:[480,270],seed:327,scale:2,daylight:[.83,0],runs:[]};
try {
  await page.setContent('<body style="margin:0"><main style="width:960px;height:540px"></main>');
  await page.addScriptTag({content:api.outputFiles[0].text});
  const {frames,fps} = await page.evaluate(()=>({frames:study.frames,fps:study.fps}));
  Object.assign(report,{frames,fps});
  for(const variant of reference ? [0] : timing ? [0,1,2,3,2] : [0,1,2,3]) {
    const stats = await page.evaluate(variant=>{
      const proto = WebGL2RenderingContext.prototype;
      const originals = new Map(), storage=[], bytes=[];
      let draws=0;
      function count(name, log){
        const original=proto[name]; originals.set(name,original);
        proto[name]=function(...args){log(...args);return original.apply(this,args);};
      }
      // Intercept only setup and the first frame, never the timed sequence.
      for(const key of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'])count(key,()=>draws++);
      count('texStorage2D',(_target,levels,format,w,h)=>storage.push({format,w,h,levels}));
      count('texImage2D',(_target,level,format,w,h)=>{if(!level && w>1) storage.push({format,w,h,levels:1});});
      count('bufferData',(_target,data)=>bytes.push(data.byteLength??data));
      const active = window.active = study.open(variant);
      active.render(0,false);
      for(const [name,method] of originals)proto[name]=method;
      const {gl,world} = active;
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      let instances=0;
      world.scene.traverse(o=>{if(o.isInstancedMesh)instances+=o.count;});
      return {variant, renderer:ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        draws, storage, uploadedBytes:bytes.reduce((a,b)=>a+b,0), instances, lights:world.lighting.lights.length, glError:gl.getError()};
    },variant);
    assert.equal(stats.glError,0);assert.deepEqual(errors,[]);
    if(timing){
      const times = await page.evaluate(async()=>{
        const next=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())));
        const ms=[];
        for(let i=0;i<24;i++){await next();active.render(i,false);}
        let start=await next();
        for(let i=0;i<study.frames;i++){
          active.render(i,false);
          const end=await next();ms.push(end-start);start=end;
        }
        return ms;
      });
      const sorted=[...times].sort((a,b)=>a-b);
      const q=p=>Number(sorted[Math.ceil(p*times.length)-1].toFixed(2));
      Object.assign(stats,{warmup:24,median:q(.5),p95:q(.95),intervals:times.map(ms=>Number(ms.toFixed(2)))});
      console.log(`W${variant} · rAF ms ${stats.median} / ${stats.p95} · ${stats.draws} draws · ${stats.renderer}`);
    }else{
      stats.motion=await page.evaluate(()=>active.motionProof());
      assert.equal(stats.motion.restored.pixels,0,'Camera return changed frozen picture');
      assert(stats.motion.animation.large>0,'No motion after restoring the clock');
      for(const phase of ['day','night']){
        const base=join(dir,`w${variant}-${phase}`);
        const encoder=spawn('python',[join(here,'encode.py'),`${base}.webm`,`${fps}`,`${frames}`],{stdio:['pipe','inherit','inherit']});
        const finished=once(encoder,'close');
        const digest=createHash('sha256');
        try{
          for(let n=0;n<frames;n++){
            const png = Buffer.from(await page.evaluate(([n,night])=>{
              active.render(n,night);
              return active.world.canvas.toDataURL('image/png').split(',')[1];
            },[n,phase==='night']),'base64');
            digest.update(png);
            if(n===0||n===90)writeFileSync(base+(n===0?'':'-swing')+'.png',png);
            const size=Buffer.allocUnsafe(4); size.writeUInt32BE(png.length);
            encoder.stdin.write(size);
            if(!encoder.stdin.write(png))await once(encoder.stdin,'drain');
          }
        }finally{encoder.stdin.end();}
        assert.equal((await finished)[0],0,'VP9 encoding failed');
        stats[phase]=digest.digest('hex');
        console.log(`W${variant} · ${phase} · ${frames} frames · ${stats[phase]}`);
      }
    }
    if(report.runs.length){
      assert.equal(stats.instances,report.runs[0].instances,'Different set dressing');
      assert.equal(stats.lights,report.runs[0].lights,'Different light counts');
      assert.equal(stats.draws,report.runs[0].draws,'Batches diverged');
    }
    assert.equal(await page.evaluate(()=>active.gl.getError()),0);
    assert.equal(await page.evaluate(()=>{active.dispose();return document.querySelectorAll('canvas').length;}),0);
    report.runs.push(stats);
    assert.deepEqual(errors,[]);
    writeFileSync(join(dir,timing?'timing.json':'frames.json'),JSON.stringify(report,null,2)+'\n');
  }
}finally{await browser.close();}
