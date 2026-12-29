import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { bundle, here, launch, root } from '../../build.mjs';

const pond=process.argv.includes('--pond');
const regression=process.argv.includes('--bridge-check');
const study=process.argv.includes('--study');
assert(!(pond && regression),'Record each scene on its own');
const archive=join(root,'test-results/moon-sun-ripples/river');
const transfer=join(root,'test-results/moon-sun-waters');
const out=pond?join(transfer,'pond'):regression?join(transfer,'proof/river'):archive;
const variant=pond?'low':'first';
mkdirSync(out,{recursive:true});
const api=await build({...bundle,globalName:'stage',metafile:true,stdin:{
  resolveDir:pond?join(here,'waters/pond'):import.meta.dirname,
  contents:`export {${pond?'openPond':'openRiver'} as open,cues,frames,fps} from './scene';export {examine} from './probes.mjs'`}});
const sources={};
for(const file of Object.keys(api.metafile.inputs)) {
  if(!/\.(ts|mjs)$/.test(file) || file.includes('node_modules')) continue;
  sources[file]=createHash('sha256').update(readFileSync(file)).digest('hex');
}
const browser=await chromium.launch(launch), errors=[];
const page=await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'||/INVALID_|Shader Error/.test(m.text()))errors.push(m.text());});
const png=url=>Buffer.from(url.slice(url.indexOf(',')+1),'base64');

async function time(weather) {
  const {world,draw,dispose}=stage.open(document.querySelector('main'));
  const gl=world.canvas.getContext('webgl2'), ext=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER);
  const next=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())));
  const input={weather,frame:0,turn:0,zoom:1,lamps:true,reflections:true,wet:true};
  const warmup=24,intervals=[];
  try {
    for(let i=0;i<warmup;i++) {
      await next();
      input.frame=i*6;
      draw(input);
    }
    let last=await next();
    for(input.frame=0;input.frame<stage.frames;input.frame++) {
      draw(input);
      const now=await next();
      intervals.push(Number((now-last).toFixed(3)));
      last=now;
    }
    const ranked=[...intervals].sort((a,b)=>a-b);
    return {renderer,error:gl.getError(),timing:{warmup,intervals,overBudget:ranked.filter(n=>n>1000/stage.fps).length,
      median:ranked[Math.ceil(.5*ranked.length)-1],p95:ranked[Math.ceil(.95*ranked.length)-1]}};
  } finally {dispose();}
}

function recorder(file, report) {
  const encoder=spawn('python',[join(here,'encode.py'),file,String(report.fps),String(report.frames)],
    {stdio:['pipe','inherit','inherit']});
  const done=once(encoder,'close');
  return {
    async write(bytes) {
      const length=Buffer.allocUnsafe(4);
      length.writeUInt32BE(bytes.length);
      encoder.stdin.write(length);
      if(!encoder.stdin.write(bytes)) await once(encoder.stdin,'drain');
    },
    async finish() {
      encoder.stdin.end();
      assert.equal((await done)[0],0,'VP9 encoding failed');
    },
  };
}

async function film(report,run) {
  const {weather}=run, stem=join(out,weather);
  const full=recorder(stem+'.webm',report), pair=recorder(stem+'-pair.webm',report);
  const cues=new Set(report.cues.map(c=>c.frame));
  const frames=createHash('sha256'), motion=createHash('sha256');
  await page.evaluate(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=960;canvas.height=270;
    active.pair=canvas.getContext('2d');
    active.pair.imageSmoothingEnabled=false;
  });
  try {
    for(let frame=0;frame<report.frames;frame++) {
      const result=await page.evaluate(({shot,cue,variant})=>{
        const {draw,world,ranger,pair}=active;
        const actor=ranger.root;
        const pose=()=>JSON.stringify([world.view,actor.position,actor.rotation.y,ranger.lantern,
          actor.children.filter(m=>m.isSkinnedMesh).map(m=>Array.from(m.skeleton.boneMatrices))]);
        draw({...shot,[variant]:true});
        const input=pose();
        pair.drawImage(world.canvas,0,0,480,270);
        const original=cue?world.canvas.toDataURL():null;
        draw(shot);
        if(pose()!==input) throw new Error('Paired views disagree at frame '+shot.frame);
        pair.drawImage(world.canvas,480,0,480,270);
        return {image:world.canvas.toDataURL(),input,original,pair:pair.canvas.toDataURL()};
      },{shot:{frame,weather,turn:0,zoom:1,lamps:true,reflections:true,wet:true},cue:cues.has(frame),variant});
      const bytes=png(result.image);
      frames.update(bytes); motion.update(result.input);
      if(result.original) {
        writeFileSync(`${stem}-${frame}.png`,bytes);
        writeFileSync(join(out,`${variant}-${weather}-${frame}.png`),png(result.original));
      }
      await Promise.all([full.write(bytes),pair.write(png(result.pair))]);
    }
  } finally {await Promise.all([full.finish(),pair.finish()]);}
  run.framesPngSha256=frames.digest('hex');
  run.motionSha256=motion.digest('hex');
  assert.equal(run.motionSha256,report.runs[0].motionSha256,'Weather changed pose or view');
}

// Compare the exact same motion and every rendered frame against the frozen take.
// Also save the six landmarks of both prints for independent decoded RGB checks.
async function replay(report) {
  const approved=JSON.parse(readFileSync(join(archive,'measurements.json'),'utf8'));
  assert.deepEqual(report.cues,approved.cues);
  const cues=new Set(report.cues.map(c=>c.frame));
  for(const run of approved.runs) {
    const frames=createHash('sha256'), motion=createHash('sha256');
    await page.evaluate(()=>{window.active=stage.open(document.querySelector('main'));});
    for(let frame=0;frame<report.frames;frame++) {
      const {image,input,prior}=await page.evaluate(({shot,cue})=>{
        const {draw,world,ranger}=active, actor=ranger.root;
        let prior;
        if(cue) {
          draw({...shot,first:true});
          prior=world.canvas.toDataURL();
        }
        draw(shot);
        const input=JSON.stringify([world.view,actor.position,actor.rotation.y,ranger.lantern,
          actor.children.filter(m=>m.isSkinnedMesh).map(m=>Array.from(m.skeleton.boneMatrices))]);
        return {image:world.canvas.toDataURL(),input,prior};
      },{shot:{frame,weather:run.weather,turn:0,zoom:1,lamps:true,reflections:true,wet:true},cue:cues.has(frame)});
      const bytes=png(image);
      frames.update(bytes);motion.update(input);
      if(prior) {
        const name=`${run.weather}-${frame}.png`;
        writeFileSync(join(out,name),bytes);
        writeFileSync(join(out,`first-${name}`),png(prior));
      }
    }
    const framesPngSha256=frames.digest('hex'), motionSha256=motion.digest('hex');
    const same=framesPngSha256===run.framesPngSha256;
    report.runs.push({weather:run.weather,framesPngSha256,motionSha256,same,cleanup:await close()});
    assert.equal(motionSha256,run.motionSha256,'Bridge action or camera changed');
    console.log(run.weather,'full bridge PNG stream matches:',same);
  }
}

async function close() {
  const result=await page.evaluate(()=>{
    const {world,dispose}=active;
    const gl=world.canvas.getContext('webgl2'), error=gl.getError();
    const live=new Set();
    function watch(resource) {
      if(live.has(resource)) return;
      live.add(resource);
      resource.addEventListener('dispose',()=>live.delete(resource));
    }
    world.scene.traverse(o=>{
      if (!o.isMesh) return;
      watch(o.geometry);watch(o.material);
      if(o.isInstancedMesh)watch(o);
      if(o.isSkinnedMesh)watch(o.skeleton.boneTexture);
    });
    const tracked=live.size;
    dispose();window.active=undefined;
    return {tracked,remaining:live.size,canvases:document.querySelectorAll('canvas').length,
      children:world.scene.children.length,error};
  });
  assert.equal(result.error+result.remaining+result.canvases+result.children,0,'Cleanup or GL error');
  assert.deepEqual(errors,[]);
  return result;
}

try {
  await page.setContent('<body style="margin:0"><main style="width:960px;height:540px"></main>');
  await page.addScriptTag({content:api.outputFiles[0].text});
  const {fps,frames,cues}=await page.evaluate(()=>({fps:stage.fps,frames:stage.frames,cues:stage.cues}));
  const report={browser:browser.version(),sources,fps,frames,cues,logical:[480,270],viewport:[960,540],
    timing:'ms between requestAnimationFrame callbacks, one warmed view per weather; no readback or encoder. overBudget > 1000/24 ms. Not GPU timings.',
    display:'changed, display, sun, pause, held and restore count changed 960x540 display pixels. Motion hashes include camera, ranger transform, bones and held lamp.',
    ...(pond?{
    comparison:'Left: water level -0.78 m. Right: original -0.32 m. Both renders use the same camera, actors, animation, weather and lighting inputs.',
    }: {
    surfaces:'Other counts compare pre-light texels (480x270 plus one guard texel each side), material identified by ink weight. Wet: F0 after vs dry, west eaves inset 14 cm. Lamp switch, reflection switch: F72 night. Ripples: F72 rain vs no rings, covered = water inside bridge footprint inset 16 cm.',
    occlusion:'One source at a time, F72 night with dry stone: difference vs no source, with and without reflection-ray blocking. masked uses independent CPU intersection against both actual pier instance boxes. World centroid XZ, distance, frozen and strides in metres; turn in radians.',
    worldLock:'F72, sun, reflections disabled. Reproject visible water across a half-turn and compare matched samples within .01 texel. Large: any channel differs by >3/255.',
    waterMotion:'Original vs new pre-light F72, then same pose and camera without reflections at +0.5 s. Counts of moving water near banks, behind piers and in open water can overlap.',
    redError:'Distance in metres between isolated red-weighted glint center and the analytic flat-water reflection of the near arch lamp. Waves and clipping can bias the center.',
    }),
    runs:[]};
  await page.evaluate(()=>{window.active=stage.open(document.querySelector('main'));});
  const {stills,...checks}=await page.evaluate(()=>stage.examine(active));
  for(const [name,url] of Object.entries(stills))writeFileSync(join(out,`${name}.png`),png(url));
  report.checks=checks;
  console.log('Water study:',pond?checks:[checks.worldLock,checks.waterMotion,checks.angles.map(a=>a.redError)]);
  await close();
  if(regression) await replay(report);
  const recording=!(study || regression);
  for(const weather of recording?['sun','rain','after','night']:[]) {
    const {renderer,timing,error}=await page.evaluate(time,weather);
    report.renderer??=renderer;
    assert.equal(renderer,report.renderer);assert.equal(error,0);
    assert.equal(await page.locator('canvas').count(),0);
    report.runs.push({weather,timing});
    console.log(weather,renderer,timing.median,timing.p95,timing.overBudget);
  }
  for(const run of recording?report.runs:[]) {
    await page.evaluate(()=>{window.active=stage.open(document.querySelector('main'));});
    await film(report,run);
    run.cleanup=await close();
    console.log(run.weather,run.framesPngSha256,run.cleanup);
  }
  if(!study) writeFileSync(join(out,'measurements.json'),JSON.stringify(report,null,2)+'\n');
} finally {await browser.close();}
