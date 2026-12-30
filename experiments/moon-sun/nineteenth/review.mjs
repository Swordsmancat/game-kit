import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from '@playwright/test';
import {launch} from '../build.mjs';
import {shaderHash} from './build.mjs';
import {out} from './hook.mjs';

// Locked after the pond pilot, before the second scene was opened.
assert.equal(shaderHash,'6bcf0ab9cccb24a0889f13ae9b1fbb4fdbcda6f77c686280042ec2f11e920a8c');
const file=name=>pathToFileURL(join(out,name)).href;
const url=process.argv.find(arg=>arg.startsWith('http'))??file('index.html');
const path=name=>join(out,name+'.png');
const desktop={width:1472,height:1160};
const modes=['stock','combine','joint','full'];
const stages=['base','depth','normal','light','separate','breaks','bands','edges'];
const report={url,shaderHash,viewport:desktop,frame:72,dimensions:[1440,810],errors:[],samples:{},controls:{}};
const browser=await chromium.launch(launch);
try {await review();} finally {await browser.close();}

async function review() {
  const page=await browser.newPage({viewport:desktop,deviceScaleFactor:1});
  page.setDefaultTimeout(8000);
  function error(e) {report.errors.push(String(e)); console.error(e);}
  page.on('pageerror',error);
  page.on('console',m=>{if(m.type()==='error'||/INVALID_|Shader Error|GL_ERROR|CONTEXT_LOST|OUT_OF_MEMORY|WebGL.*context lost/i.test(m.text())) error(m.text());});
  const check=()=>assert.deepEqual(report.errors,[]);
  const tick=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  const id=name=>page.locator('#'+name);
  const click=name=>id(name==='full'?'combined':name).click();
  const sky=name=>page.locator(`[data-sky=${name}]`).click();
  const press=key=>page.keyboard.press(key);
  const same=(a,b,label)=>assert(a.equals(b),'Frame mismatch: '+label);
  const different=(a,b,label)=>assert(!a.equals(b),'Unchanged frame: '+label);
  const width=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),page.url()+' overflow');
  const screen=name=>page.screenshot({path:path(name),fullPage:true});
  async function phones(name) {
    for(const w of [320,390]) {
      await page.setViewportSize({width:w,height:844});await tick();await width();await screen(name+'-'+w);
    }
    await page.setViewportSize(desktop);await tick();
  }
  let clip,x,y;
  async function ready() {
    await tick();check();await width();
    assert.equal(await id('clock').textContent(),'F72');
    const box=await id('pool').boundingBox();assert.deepEqual([box.width,box.height],[1440,810]);
    clip={...box,x:Math.round(box.x),y:Math.round(box.y)};x=clip.x+720;y=clip.y+405;
  }
  async function snap(name) {
    const image=await page.screenshot({clip,path:name?path(name):undefined});check();return image;
  }
  async function bench(scene) {
    report.samples[scene]=await page.evaluate(async modes=>{
      const canvas=document.querySelector('#pool canvas:not([hidden])');
      const gl=canvas.getContext('webgl2'),gpu=gl.getExtension('EXT_disjoint_timer_query_webgl2');
      const debug=gl.getExtension('WEBGL_debug_renderer_info');
      const redraw=m=>document.getElementById(m==='full'?'combined':m).click();
      const frame=()=>new Promise(done=>requestAnimationFrame(done));
      const series=Object.fromEntries(modes.map(k=>[k,[]]));
      const pixel=new Uint8Array(4);
      function sync(){gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);}
      for(const m of modes) {redraw(m);sync();}
      if(gpu) gl.getParameter(gpu.GPU_DISJOINT_EXT);
      for(let repeat=0;repeat<6;repeat++) {
        for(const mode of repeat%2?[...modes].reverse():modes) {
          await frame();
          if(!gpu) {
            const start=performance.now();redraw(mode);sync();series[mode].push(performance.now()-start);continue;
          }
          const q=gl.createQuery();gl.beginQuery(gpu.TIME_ELAPSED_EXT,q);redraw(mode);gl.endQuery(gpu.TIME_ELAPSED_EXT);
          for(let i=0;i<60 && !gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE);i++) await frame();
          if(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)||gl.getParameter(gpu.GPU_DISJOINT_EXT)) throw Error('Invalid GPU sample');
          series[mode].push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);gl.deleteQuery(q);
        }
      }
      return {renderer:gl.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER),bytes:Number(canvas.dataset.bytes),
        method:gpu?'EXT_disjoint_timer_query_webgl2':'CPU + GPU + single pixel sync',ms:series};
    },modes);
    const data=report.samples[scene];
    for(const samples of Object.values(data.ms)) assert(samples.every(x=>x>0 && Number.isFinite(x)));
    console.log(scene,data.method,data.bytes,'auxiliary bytes');
  }
  async function sweep(scene,mode,origin) {
    await click(mode==='untimed'?'full':mode);
    if(mode==='untimed') await click('temporal');
    same(await snap(),origin,mode+' stationary');
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(x-3,y);await page.mouse.move(x,y);
    let last=origin;
    for(let i=1;i<=8;i++) {
      await page.mouse.move(x-i,y);
      const current=await snap(`${scene}-sun-${mode}-turn-${i}`);
      different(last,current,`${mode} step ${i}`);last=current;
    }
    await page.mouse.move(x-127,y+48);different(await snap(scene+'-'+mode+'-wide'),origin,'orbit');
    await page.mouse.move(x,y);await page.mouse.up();
    const back=await snap(scene+'-'+mode+'-back');
    same(back,origin,'geometric reversal '+scene+' '+mode);
    await click(mode==='stock'?'stock':'full');same(await snap(),origin,'independent redraw on return');
    return last;
  }
  await page.goto(file('../twelfth/index.html'));await click('high');await ready();
  for(const light of ['sun','night']) {await sky(light);await snap('pond-'+light+'-ref');}
  await click('original');const rawNight=await snap();await sky('sun');const rawDay=await snap();
  await page.goto(url);
  for(const scene of ['pond','mill']) {
    if(scene==='mill') await click('change');
    await ready();await screen(scene+'-live');
    const pond=scene==='pond';const frames={};
    for(const weather of ['sun','night']) {
      await sky(weather);const images=frames[weather]={};
      for(const m of modes) {
        await click(m);images[m]=await snap(`${scene}-${weather}-${m}`);
        if(m==='stock'&&pond) same(images[m],weather==='sun'?rawDay:rawNight,'stock and independent eighth '+weather);
        if(m!=='stock') different(images[m],images.stock,scene+' '+m);
      }
      different(images.joint,images.combine,scene+' joint vs independent');
      for(const layer of stages) {
        await id('stage').selectOption(layer);const capture=await snap(`${scene}-${weather}-${layer}`);
        different(capture,images.full,layer);
      }
      await id('stage').selectOption('final');same(await snap(),images.full,scene+' final after probe');
      await press('c');same(await snap(),images.stock,scene+' C');await press('c');same(await snap(),images.full,'restore');
    }
    await click('reset');const {stock,full}=frames.sun;same(await snap(),full,scene+' reset');
    for(const effect of ['filter','groups','chroma','contours']) {
      await click(effect);different(await snap(scene+'-without-'+effect),full,scene+' '+effect);
      await click(effect);same(await snap(),full,scene+' restore '+effect);
    }
    await bench(scene);
    await sweep(scene,'stock',stock);
    const withHistory=await sweep(scene,'full',full),without=await sweep(scene,'untimed',full);
    different(withHistory,without,scene+' reprojection at step 8');
    await page.mouse.move(x,y);await page.mouse.wheel(0,-120);await tick();different(await snap(scene+'-zoom'),full,'wheel zoom');
    await click('reset');
    if(pond) {
      for(const weather of ['rain','after']) {await sky(weather);different(await snap(weather),full,weather);}
      await sky('night');await click('dark');different(await snap('dark'),frames.night.full,'blackout');
      await click('dark');same(await snap(),frames.night.full,'restore lighting');
      await id('local').selectOption('pond-west');await click('power');different(await snap('west-off'),frames.night.full,'single lamp');await click('power');
      await id('tint').fill('#51bcca');different(await snap('filtered'),frames.night.full,'lamp colour');
      await id('gain').focus();await press('ArrowRight');assert.equal(await id('amount').textContent(),'101%');
      await click('reset');
      // Centre of the lit glass, measured from F72 west on/off frames.
      await page.mouse.click(clip.x+357,clip.y+550);
      assert.equal(await id('local').inputValue(),'pond-west');
      for(const m of ['low','medium','high']) {await click(m);await tick();const frame=await snap(m);if(m==='high') same(frame,full,'density');else different(frame,full,m);}
      await click('free');await page.keyboard.down('w');await tick();await tick();await page.keyboard.up('w');await click('strike');await tick();await tick();
      different(await snap('walk-strike'),full,'walk');await click('free');await click('reset');
    }
    await id('stops').getByRole('button',{name:'挥剑'}).click();different(await snap(scene+'-action'),full,'action');
    const before=await id('clock').textContent();await click('play');await page.waitForFunction(t=>document.getElementById('clock').textContent!==t,before);
    await click('play');await click('reset');same(await snap(),full,'reset after playback');
    await phones(scene+'-phone');check();report.controls[scene]='ok';
    console.log(scene,'stages, camera, playback and controls passed');
  }
  await click('gallery');
  const loaded=()=>page.locator('#images[data-state=ready]').waitFor();
  await loaded();await screen('comparison');
  for(const scene of ['pond','mill']) {
    await click(scene);
    for(const weather of ['sun','night']) {
      await click(weather);
      for(const name of [...modes,...stages,...(scene==='pond'?['ref']:[])]) {
        await id('modeB').selectOption(name);await loaded();
        assert.equal(await id('imgB').getAttribute('src'),`${scene}-${weather}-${name}.png`);
      }
    }
    await click('baseline');await click('motion');await loaded();
    await id('slider').focus();await press('Home');await loaded();
    assert.equal(await id('imgB').getAttribute('src'),`${scene}-sun-full.png`);
    for(let i=1;i<=8;i++) {await click('next');await loaded();assert.equal(await id('imgB').getAttribute('src'),`${scene}-sun-full-turn-${i}.png`);}
    await click('night');await loaded();await click('split');await id('divider').focus();await press('ArrowRight');
    assert(Number(await id('divider').getAttribute('aria-valuenow'))>50);
    await click('double');await id('scene').focus();await press('ArrowRight');
    assert(await page.evaluate(()=>document.querySelector('#imgA').style.transform===document.querySelector('#imgB').style.transform));
    await press('Escape');await click('flip');await click('native');await click('fit');
  }
  await click('pond');await click('reference');await loaded();await phones('comparison');
  await click('live');await ready();check();
  writeFileSync(join(out,'verification.json'),JSON.stringify(report,null,2)+'\n');
  console.log('Reference, gallery, narrow layouts and return passed.');
}
