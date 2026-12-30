import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { launch } from '../build.mjs';
import { emitGallery } from '../galleryBuild.mjs';
import { adapterHash, drawingHash } from './freeze.mjs';
import { hooks, out } from './build.mjs';

const file=name=>pathToFileURL(join(out,name)).href;
const png=name=>join(out,name+'.png');
const desktop={width:1472,height:1120};
const viewer=process.argv.find(x=>x.startsWith('http'))??file('index.html');
const cases=['home','move','pair','autumn','five','import','ridge','control'];
const report={drawingHash,adapterHash,viewer,dimensions:[1440,810],frame:72,errors:[],scenes:{},occlusion:{},mapping:{},timing:{}};
const here=import.meta.dirname;
// Keep the independently built historical gallery intact.
await emitGallery(join(here,'../eighth'),join(out,'baseline'),join(here,'../seventeenth/viewer.ts'),hooks);
const browser=await chromium.launch(launch);
try {await review();} finally {await browser.close();}

async function review() {
  const page=await browser.newPage({viewport:desktop,deviceScaleFactor:1});
  page.setDefaultTimeout(10000);
  const errors=report.errors;
  page.on('pageerror',e=>{errors.push(e.stack??e.message);console.error(errors.at(-1));});
  page.on('console',m=>{
    if(m.type()==='error'||/INVALID_|Shader Error|GL_ERROR|CONTEXT_LOST|OUT_OF_MEMORY|WebGL.*context lost/i.test(m.text())) {
      errors.push(m.text());console.error(m.text());
    }
  });
  const btn=id=>page.locator('#'+id);
  const click=id=>btn(id).click();
  const key=k=>page.keyboard.press(k);
  const sky=name=>page.locator(`[data-sky=${name}]`).click();
  const pressed=async id=>assert.equal(await btn(id).getAttribute('aria-pressed'),'true',id);
  const pause=()=>page.evaluate(()=>new Promise(end=>requestAnimationFrame(()=>requestAnimationFrame(end))));
  const shot=name=>page.screenshot({path:png(name),fullPage:true});
  const same=(a,b,label)=>assert(a.equals(b),`Mismatch at ${label}`);
  const changed=(a,b,label)=>assert(!a.equals(b),`No change at ${label}`);
  const width=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Overflow at ${page.url()}`);
  let clip,x,y;
  async function ready() {
    assert.deepEqual(errors,[]);
    assert.equal(await btn('clock').textContent(),'F72');
    const box=await btn('pool').boundingBox();
    assert.deepEqual([box.width,box.height],[1440,810]);
    clip={...box,x:Math.round(box.x),y:Math.round(box.y)};
    x=clip.x+720;y=clip.y+410;
    await width();
  }
  async function open(url) {await page.goto(url);await ready();}
  async function capture(name) {
    const image=await page.screenshot({clip,path:name?png(name):undefined});
    assert.deepEqual(errors,[]);return image;
  }
  async function model() {
    const data=await page.locator('#pool canvas:not([hidden])').evaluate(c=>({...c.dataset}));
    const trees=JSON.parse(data.trees);
    if(data.brushCount!==undefined) assert.equal(+data.brushCount,trees.reduce((n,t)=>n+t.dabs,0),'Drawn brush count');
    return {trees,joints:Number(data.joints??0),slots:data.slots?JSON.parse(data.slots):undefined};
  }
  // Decode the visible probe from the captured PNG, without touching the WebGL canvas.
  async function probe(buffer,reference=false) {
    const data=await page.evaluate(async ([url,matte])=>{
      const image=await createImageBitmap(await (await fetch(url)).blob());
      const canvas=new OffscreenCanvas(image.width,image.height),ctx=canvas.getContext('2d');
      ctx.drawImage(image,0,0); image.close();
      const rgba=ctx.getImageData(0,0,canvas.width,canvas.height), p=rgba.data;
      let east=0,leaves=0;
      for(let j=0;j<p.length;j+=4) {
        if(p[j]===255 && j/4%1440>=1000) east++;
        const leaf=p[j]===70;
        if(leaf) leaves++;
        if(matte) p[j]=p[j+1]=p[j+2]=leaf?255:0;
      }
      if(!matte) return {east,leaves};
      ctx.putImageData(rgba,0,0);
      return {east,leaves,bytes:[...new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer())]};
    },['data:image/png;base64,'+buffer.toString('base64'),reference]);
    if(reference) writeFileSync(png('reference-mask'),Buffer.from(data.bytes));
    return {east:data.east,leaves:data.leaves};
  }
  await open(file('../seventeenth/index.html')); await pressed('c');
  const original=await capture('reference');await click('parts');
  const parts=await capture('reference-parts');report.reference=await probe(parts,true);
  await click('lit');await sky('night');const night=await capture('reference-night');
  await open(file('baseline/index.html'));same(await capture(),original,'Historical C daylight');
  await click('parts');same(await capture(),parts,'Historical C probe');await click('lit');await sky('night');
  same(await capture(),night,'Historical C night');
  console.log('Independent #17 C and rebuilt C match in daylight, probe and rain at night.');
  const start=async()=>{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-3,y);await page.mouse.move(x,y);};
  const end=async()=>{await page.mouse.move(x,y);await page.mouse.up();};
  async function orbit(name,frames) {
    for(const suffix of ['', '-mask']) {
      if(suffix) await click('mask');
      const first=suffix?frames.mask:frames.sun;
      await start();same(await capture(),first,'Origin '+name+suffix);
      let last=first,mid;
      for(let i=1;i<=8;i++) {
        await page.mouse.move(x-i,y);
        const next=await capture(`${name}-turn-${i}${suffix}`);
        changed(next,last,`${name} step ${i}${suffix}`);last=next;
        if(i===4) mid=next;
      }
      await page.mouse.move(x-4,y);same(await capture(),mid,`Reverse ${name}${suffix}`);
      await page.mouse.move(x-127,y+42);changed(await capture(name+'-orbit'+suffix),first,'Wide orbit');
      await end();same(await capture(),first,'Return '+name+suffix);
    }
    // The pond camera holds its target, heading, zoom and elevation over F72–F75.
    for(let f=73;f<=75;f++) {
      await btn('time').press('ArrowRight');assert.equal(await btn('clock').textContent(),'F'+f);
      await capture(`${name}-wind-${f}-mask`);await click('lit');await capture(`${name}-wind-${f}`);await click('mask');
    }
    for(let f=74;f>=72;f--) await btn('time').press('ArrowLeft');
    same(await capture(),frames.mask,'Wind rewind '+name);await click('lit');same(await capture(),frames.sun,'Lighting rewind '+name);
  }
  async function sample(name) {
    report.renderer=await page.evaluate(()=>{
      const stage=document.querySelector('#pool'),gl=stage.querySelector('canvas:not([hidden])').getContext('webgl2');
      const pixel=new Uint8Array(4);let begin;
      stage.addEventListener('pointermove',()=>{begin=performance.now();},true);
      stage.addEventListener('pointermove',e=>{
        if(!e.buttons) return;
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        performance.measure('draw-and-read',{start:begin,end:performance.now()});
      });
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      return gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
    });
    const ms={base:[],brush:[]};
    for(const id of ['base','brush','brush','base']) {
      await click(id);await start();await page.evaluate(()=>performance.clearMeasures('draw-and-read'));
      for(let i=1;i<=6;i++) await page.mouse.move(x-i,y);
      const samples=await page.evaluate(()=>performance.getEntriesByName('draw-and-read').map(e=>e.duration));
      assert.equal(samples.length,6);ms[id].push(...samples);await end();
    }
    report.timing[name]=ms;await click('reset');
  }
  async function pick(id,a,b) {
    await page.mouse.click(clip.x+a+.5,clip.y+b+.5);
    assert.equal(await btn('local').inputValue(),id,`Pick at ${a},${b}`);
  }
  async function replay(frames) {
    await click('parts');const before=await capture('home-parts');
    report.occlusion.visible=await probe(before);assert(report.occlusion.visible.east>0);
    await start();await page.mouse.move(x-42,y-70);await page.mouse.up();
    report.occlusion.covered=await probe(await capture('home-covered-parts'));
    await click('lit');await capture('home-covered');
    assert.equal(report.occlusion.covered.east,0,'The eastern light must be hidden');
    await pick('ranger',1178,284);await click('route');same(await capture(),frames.sun,'After occlusion');
    await pick('pond-east',1091,168);await sky('night');await click('power');changed(await capture(),frames.night,'Lamp off');
    await click('power');same(await capture(),frames.night,'Lamp on');
    await btn('tint').fill('#37afff');changed(await capture(),frames.night,'Lamp colour');
    await click('reset');
    for(const weather of ['rain','after']) {await sky(weather);changed(await capture(weather),frames.sun,weather);}
    await click('reset');
    for(const size of ['low','medium','high']) {
      await key('r');await pressed(size);const snap=await capture(size);
      if(size==='high') same(snap,frames.sun,'Density roundtrip');else changed(snap,frames.sun,size);
    }
    for(const [name,delta] of [['far',120],['near',-120]]) {
      await click('reset');await page.mouse.move(x,y);
      for(let i=0;i<6;i++) {await page.mouse.wheel(0,delta);await pause();}
      changed(await capture(name),frames.sun,name);
    }
    await click('reset');await sky('night');
    await btn('stops').getByRole('button',{name:'举灯挥剑',exact:true}).click();
    changed(await capture('strike'),frames.night,'Sword pose');
    await playback();await click('free');await pressed('free');
    await page.keyboard.down('w');await pause();await key('Space');await pause();await page.keyboard.up('w');
    await click('play');const walk=await capture('walk');
    await click('base');changed(await capture(),walk,'Walking toggle');await click('brush');same(await capture(),walk,'Restore walk');
    await click('reset');same(await capture(),frames.sun,'Walking reset');
  }
  async function playback() {
    const at=Number(await btn('time').inputValue());
    await click('play');await page.waitForFunction(n=>Number(document.querySelector('#time').value)>n+3,at);
    if(await btn('play').textContent()==='暂停') await click('play');
  }
  async function mapping(name,frames) {
    const slot=Object.keys(report.scenes[name].slots).find(s=>report.scenes[name].slots[s].leaf);
    async function select(value) {
      await Promise.all([page.waitForEvent('load'),btn('map').selectOption(value)]);await ready();
      assert.equal(await btn('map').inputValue(),value);
    }
    await click('seams');await ready();const raw=await model();
    assert.equal(raw.trees[0].dabs,0,'Raw joint interface must expose the original unsupported shape');
    const unpainted=await capture(name+'-raw');await click('base');same(await capture(),unpainted,'Raw mesh fallback');
    await click('seams');await ready();same(await capture(),frames.sun,'Restored joint closure');
    await click('season');await ready();changed(await capture(name+'-autumn'),frames.sun,'External autumn');
    await click('mask');same(await capture(),frames.mask,'External autumn silhouette');await click('season');await ready();
    await select('off');const empty=await model();assert.equal(empty.trees[0].dabs,0);
    const fallback=await capture(name+'-off');await click('base');same(await capture(),fallback,'No paint without tags');
    await select(slot);same(await capture(name+'-mapped'),frames.sun,'Single slot equals recognition');
    await select('auto');await click('order');await ready();
    assert.deepEqual(await model(),report.scenes[name]);
    const id=name==='import'?'order':'ridge-order';const reordered=await capture(id);
    await click('mask');same(await capture(id+'-mask'),frames.mask,'Export order silhouette');
    await click('lit');await sky('night');const reorderedNight=await capture(id+'-night');
    report.mapping[name]={slot,raw:raw.trees[0],unassigned:empty.trees[0],orderSunExact:reordered.equals(frames.sun),orderNightExact:reorderedNight.equals(frames.night)};
    await click('order');await ready();same(await capture(),frames.sun,'Original order');
    await Promise.all([page.waitForEvent('load'),btn('model').selectOption('default')]);await ready();
    const holdout=await model(),key=name==='import'?'holdout':'holdout-ridge';
    console.log(key,holdout.trees[0]);report.scenes[key]=holdout;
    const other=await capture(key);await click('mask');const otherMask=await capture(key+'-mask');
    await click('base');const plainMask=await capture(key+'-base-mask');await click('lit');const plain=await capture(key+'-base');
    if(holdout.trees[0].dabs) {changed(other,plain,key);changed(otherMask,plainMask,key+' silhouette');}
    else same(other,plain,key+' unsupported');
    assert.equal(holdout.trees[0].trails,0);
    await sky('night');await capture(key+'-base-night');await click('brush');await capture(key+'-night');
    await click('seams');await ready();report.mapping[name].holdoutRaw=(await model()).trees[0];
    await capture(key+'-raw');await click('seams');await ready();await click('order');await ready();
    await click('mask');same(await capture(),otherMask,'Holdout order');
    await click(name);await ready();
  }
  async function narrow(name) {
    for(const w of [390,320]) {
      await page.setViewportSize({width:w,height:844});await width();await shot(name+'-'+w);
    }
    await page.setViewportSize(desktop);
  }
  const shots={};
  for(const name of cases) {
    if(name==='home') await open(viewer);
    else {await click(name);await ready();}
    await pressed('brush');await pressed('lit');await pressed('route');
    const data=report.scenes[name]=await model(),tree=data.trees[0];
    console.log(name,tree.solids,'solids',tree.trails,'trails',tree.dabs,'dabs');
    assert(tree.solids>0 && tree.dabs>0 && tree.selected>0,`${name} must paint foliage`);
    if(['ridge','control','import'].includes(name)) assert.equal(tree.trails,0,'No invented pendants');
    else assert(tree.trails>0,'Expected leaf trails');
    if(name==='home') {await pressed('high');await shot('viewer');}
    if(name==='ridge') await shot('mountain');
    const sun=await capture(name);await key('m');await pressed('mask');const mask=await capture(name+'-mask');
    await key('c');await pressed('base');const baseMask=await capture(name+'-base-mask');changed(baseMask,mask,name+' canopy');
    await key('m');const base=await capture(name+'-base');changed(base,sun,name+' colour');
    await sky('night');const baseNight=await capture(name+'-base-night');await key('c');const night=await capture(name+'-night');
    changed(night,sun,name+' night');changed(night,baseNight,name+' night transfer');
    await click('reset');same(await capture(),sun,name+' reset');
    const frames=shots[name]={sun,mask,night,base};
    if(name==='autumn') {
      same(mask,shots.home.mask,'Autumn silhouette');changed(sun,shots.home.sun,'Autumn tint');
      await click('grade');await ready();changed(await capture('autumn-classic'),sun,'Material tint treatment');
      await click('mask');same(await capture(),mask,'Original grade silhouette');await click('grade');await ready();
    }
    if(name==='pair') {assert.equal(data.trees.length,2);assert.equal(data.trees[1].dabs,tree.dabs);changed(mask,shots.home.mask,'Second tree');}
    if(name==='move') changed(mask,shots.home.mask,'West shore');
    if(name==='home') assert.equal(tree.solids,9);
    if(name==='five') assert.equal(tree.solids,5);
    if(name==='control') {
      const board=data.trees[1];assert.equal(board.selected,0);assert.equal(board.dabs,0);
      assert.equal(data.slots.enamel.color,Object.values(data.slots).find(s=>s.leaf).color);
      same(mask,shots.import.mask,'No false positives');changed(sun,shots.import.sun,'Visible sign');
    }
    if(name==='home'||name==='import') await orbit(name,frames);
    if(['home','import','ridge'].includes(name)) {
      await key('v');await pressed('iso');changed(await capture(name+'-iso'),sun,name+' isometric');
      await key('v');same(await capture(),sun,name+' projection restore');await sample(name);
      if(name==='home') await replay(frames);
      if(name==='ridge') {
        await start();await page.mouse.move(x-83,y+47);changed(await capture('ridge-orbit'),sun,'Ridge drag');
        await end();same(await capture(),sun,'Ridge drag return');await page.mouse.wheel(0,-120);await pause();changed(await capture(),sun,'Ridge zoom');
        await btn('stops').getByRole('button',{name:'挥剑'}).click();await playback();await click('reset');same(await capture(),sun,'Ridge replay');
      }
      if(name!=='home') await mapping(name,frames);
      await narrow(name+'-phone');
    }
  }
  await click('compare');
  async function gallery() {
    await page.waitForFunction(()=>[...document.querySelectorAll('figure img')].every(i=>i.complete&&i.naturalWidth===1440&&i.naturalHeight===810));
    assert(await page.locator('figure').evaluateAll(fs=>fs.length===2&&fs.every(f=>f.querySelector('a').href===f.querySelector('img').src)));
  }
  await gallery();await width();await shot('comparison');
  await pressed('native');await click('double');await pressed('double');
  const position=()=>page.locator('figure img').evaluateAll(images=>images.map(img=>[img.getBoundingClientRect().width,img.style.transform]));
  const before=await position();await btn('right').press('ArrowLeft');const after=await position();
  assert.notDeepEqual(before,after);assert.deepEqual(after[0],after[1]);assert.equal(after[0][0],2880);
  await key('Escape');await pressed('fit');await click('left');await pressed('native');assert.equal((await position())[0][0],1440);
  for(const name of [...cases,'order','holdout','holdout-ridge']) {
    await click(name);await pressed(name);await gallery();
    for(const id of ['matte','night']) {await click(id);await gallery();}
    if(name==='home'||name==='import') {
      await click('motion');await btn('slider').press('Home');
      for(let i=1;i<=8;i++) {await btn('slider').press('ArrowRight');await gallery();assert.equal(await btn('slider').inputValue(),String(i));}
    }
  }
  await click('import');await gallery();await narrow('comparison');
  await click('live');await ready();same(await capture(),shots.import.sun,'Return to correct live tree');
  assert.deepEqual(errors,[]);
  writeFileSync(join(out,'verification.json'),JSON.stringify(report,null,2)+'\n');
  console.log('Eight scenes, mapping and re-export controls, playback, wind, picks, orbit, zoom, widths and gallery passed.');
}
