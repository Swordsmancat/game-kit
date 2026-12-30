import assert from 'node:assert/strict';
import { copyFileSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { launch } from '../build.mjs';
import { out } from './build.mjs';

const file=name=>pathToFileURL(join(out,name)).href;
const png=name=>join(out,name+'.png');
const save=(name,data)=>writeFileSync(join(out,name+'.json'),JSON.stringify(data,null,2)+'\n');
const desktop={width:1472,height:1050},sizes=['high','low','medium'];
const viewer=process.argv.find(arg=>arg.startsWith('http'))??file('index.html');
const browser=await chromium.launch(launch);
try { await review(); } finally { await browser.close(); }

async function review() {
  const page=await browser.newPage({viewport:desktop,deviceScaleFactor:1});
  const errors=[];
  page.setDefaultTimeout(15000);
  function fail(text) {
    if(errors.length) return;
    errors.push(text); console.error(text); void page.close({reason:text});
  }
  page.on('pageerror',e=>fail(e.stack??e.message));
  page.on('console',m=>{if(m.type()==='error'||/INVALID_|Shader Error|GL_ERROR|CONTEXT_LOST|OUT_OF_MEMORY|WebGL.*context lost/i.test(m.text())) fail(m.text());});
  const btn=id=>page.locator('#'+id);
  const click=id=>btn(id).click();
  const key=k=>page.keyboard.press(k);
  const sky=name=>page.locator(`[data-sky=${name}]`).click();
  const pressed=async id=>assert.equal(await btn(id).getAttribute('aria-pressed'),'true',`Expected ${id} selected`);
  const pause=()=>page.evaluate(()=>new Promise(end=>requestAnimationFrame(()=>requestAnimationFrame(end))));
  const shot=name=>page.screenshot({path:png(name),fullPage:true});
  const same=(a,b,name)=>assert(a.equals(b),`Mismatch at ${name}`);
  const changed=(a,b,name)=>assert(!a.equals(b),`No change at ${name}`);
  const checkWidth=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Page overflows');
  let clip;
  async function open(url) {
    await page.goto(url);
    assert.equal(await btn('clock').textContent(),'F72');
    const box=await btn('pool').boundingBox();
    assert.deepEqual([box.width,box.height],[1440,810]);
    clip={...box,x:Math.round(box.x),y:Math.round(box.y)};
  }
  async function capture(name) {
    const buffer=await page.screenshot({clip,path:name?png(name):undefined});
    assert.deepEqual(errors,[]); return buffer;
  }
  async function triad(name) {
    const frames={};
    for(const v of 'abc') {
      await click(v); await pressed(v);
      assert.equal(await btn('clock').textContent(),'F72');
      frames[v]=await capture(`${name}-${v}`);
    }
    changed(frames.a,frames.c,name+' A/C');
    return frames;
  }
  // Inspect only visible pixels from browser PNGs. The probe also finds new
  // glass pixels for the actual mouse test, including the pose-dependent rim.
  async function compareParts(frames) {
    return page.evaluate(async urls=>{
      const canvas=new OffscreenCanvas(1440,810),ctx=canvas.getContext('2d',{willReadFrequently:true});
      const channels=[];
      for(const url of urls) {
        const image=await createImageBitmap(await (await fetch(url)).blob());
        ctx.drawImage(image,0,0); image.close();
        channels.push(ctx.getImageData(0,0,1440,810).data);
      }
      const [a,b,c]=channels;
      const region=v=>v===70?1:v?2:0;
      const areas={willow:0,west:0,north:0,east:0};
      const picks={};
      let clippedMismatch=0,added=0,removed=0;
      for(let i=0;i<c.length;i+=4) {
        const x=i/4%1440,y=Math.floor(i/5760);
        if(region(a[i])!==region(b[i])) clippedMismatch++;
        if(!a[i] && c[i]) added++;
        if(a[i] && !c[i]) removed++;
        if(c[i]===70) areas.willow++;
        if(c[i]!==255) continue;
        const lamp=x<600?'west':x<1000?'north':'east';
        areas[lamp]++;
        if(a[i]!==255 && !picks[lamp] && [4,-4,5760,-5760].every(d=>c[i+d]===255)) picks[lamp]=[x,y];
      }
      return {areas,picks,clippedMismatch,added,removed};
    },[frames.a,frames.b,frames.c].map(buffer=>'data:image/png;base64,'+buffer.toString('base64')));
  }
  await open(viewer); await pressed('c'); await pressed('high'); await pressed('both'); await checkWidth(); await shot('viewer');
  await click('silhouette'); await triad('silhouette');
  await click('parts'); const parts=await triad('parts');
  const shape=await compareParts(parts);
  console.log('Native ownership',shape);
  assert.equal(shape.clippedMismatch,0,'B must retain the exact original occupied area');
  assert(shape.added && shape.removed && Object.values(shape.areas).every(v=>v>0));
  await click('lit'); const sun=await triad('sun');
  changed(sun.a,sun.b,'A/B brushwork'); changed(sun.b,sun.c,'B/C silhouette');
  await key('c'); same(await capture(),sun.a,'Toggle to A'); await key('c'); same(await capture(),sun.c,'Toggle back');
  for(const id of ['willow','lamp']) {
    await click(id); await pressed(id); const single=await capture('only-'+id);
    changed(single,sun.a,id+' only'); changed(single,sun.c,id+' omitted');
  }
  await click('both'); same(await capture(),sun.c,'Restore both');
  await sky('night'); const night=await triad('night');
  await click('reset'); same(await capture(),sun.c,'Sun reset');
  if(process.argv.includes('--still')) return;

  async function reference(edition) {
    await open(file(`../${edition}/index.html`));
    await click('high'); await sky('sun'); const ref={sun:await capture()};
    await sky('night');
    for(const size of sizes) {await click(size); ref[size]=await capture();}
    return ref;
  }
  const original=await reference('twelfth'), previous=await reference('sixteenth');
  same(sun.a,previous.sun,'Independent #16 sun'); same(night.a,previous.high,'Independent #16 night');
  await open(viewer);
  await key('0'); same(await capture('original-sun'),original.sun,'Independent #12 sun');
  await sky('night');
  for(const size of sizes) {
    await pressed(size);
    await key('0'); same(await capture('original-'+size),original[size],`Independent #12 ${size}`);
    await key('1'); same(await capture(),previous[size],`Independent #16 ${size}`);
    await key('2'); const inside=await capture('inside-'+size); changed(inside,previous[size],`B ${size}`);
    await key('3'); changed(await capture('painted-'+size),inside,`C ${size}`); await key('r');
  }
  await pressed('high'); same(await capture(),night.c,'HD density roundtrip');
  console.log('Independent editions 12 and 16 match at F72 in sun and three night sizes');
  async function pick(id,x,y) {
    await page.mouse.click(clip.x+x+.5,clip.y+y+.5);
    assert.equal(await btn('local').inputValue(),id,`Pick ${id} at ${x},${y}`);
  }
  for(const [id,point] of Object.entries(shape.picks)) {
    await btn('local').selectOption('ranger'); await sky('sun');
    await pick('pond-'+id,...point); await sky('night');
    await click('power'); changed(await capture(),night.c,id+' off'); await click('power'); same(await capture(),night.c,id+' on');
  }
  assert.equal(Object.keys(shape.picks).length,3,'New glass selectable on all three lamps');
  await pick('ranger',572,352);
  await click('power'); changed(await capture(),night.c,'Ranger off'); await click('power'); same(await capture(),night.c,'Ranger on');
  await btn('local').selectOption('pond-west'); await btn('tint').fill('#37afff');
  const blue=await capture('blue'); changed(blue,night.c,'Tint');
  await btn('gain').press('End'); changed(await capture(),blue,'Intensity');
  await click('dark'); changed(await capture('night-dark'),night.c,'Blackout');
  await click('reset'); await click('dark'); changed(await capture('sun-dark'),sun.c,'Daytime lamps'); await click('dark');
  for(const weather of ['rain','after']) {await sky(weather); changed(await capture(weather),sun.c,weather);}
  await click('reset');
  const x=clip.x+720,y=clip.y+410;
  async function start() {await page.mouse.move(x,y); await page.mouse.down(); await page.mouse.move(x-3,y); await page.mouse.move(x,y);}
  const occluded={};
  for(const name of ['mask','turn']) for(const v of 'abc') {
    await click('reset'); await click(v);
    const mask=name==='mask';
    if(mask) await click('parts');
    copyFileSync(png((mask?'parts-':'sun-')+v),png(`${name}-${v}-0`));
    await start(); const first=mask?parts[v]:sun[v]; same(await capture(),first,'Origin on drag');
    let last=first,middle;
    for(let i=1;i<=8;i++) {
      await page.mouse.move(x-i,y);
      const next=await capture(`${name}-${v}-${i}`); changed(next,last,`${name} ${v} ${i}`); last=next;
      if(i===4) middle=next;
    }
    await page.mouse.move(x-4,y); same(await capture(),middle,`Reverse at step 4 ${name} ${v}`);
    // Sight along the flooded willow to the east lamp, then reveal it again.
    await page.mouse.move(x-42,y-70);
    const covered=await capture(`covered-${name}-${v}`); changed(covered,first,'Occlusion');
    if(mask) occluded[v]=covered;
    await page.mouse.move(x-127,y+42); changed(await capture(`orbit-${name}-${v}`),first,'Orbit');
    await page.mouse.move(x,y); await page.mouse.up(); same(await capture(),first,'Exact return after orbit');
  }
  const cover=await compareParts(occluded);
  console.log('Reverse, orbit and reveal',cover);
  assert.equal(cover.clippedMismatch,0);
  assert.equal(cover.areas.east,0,'East lamp glass obscured by willow');
  await start(); await page.mouse.move(x-42,y-70); await page.mouse.up();
  await pick('ranger',1178,284); // Foliage in front of the hidden bulb cannot select it.
  await click('route'); same(await capture(),sun.c,'Return after occluded pick');
  await pick('pond-east',...shape.picks.east);
  await key('v'); await pressed('iso'); changed(await capture('iso'),sun.c,'Standard view');
  await key('v'); same(await capture(),sun.c,'Return from standard view');
  for(const [distance,delta] of [['far',120],['near',-120]]) {
    await click('reset'); await page.mouse.move(x,y);
    for(let i=0;i<10;i++) {await page.mouse.wheel(0,delta); await pause();}
    const zoom=await triad(distance); changed(zoom.c,sun.c,distance);
    await click('parts'); await capture(distance+'-parts'); await click('lit');
    await sky('night'); changed(await capture(distance+'-night'),zoom.c,distance+' night');
  }
  await click('reset'); await sky('night');
  const slider=btn('time'); await slider.press('PageDown');
  let prior;
  for(const at of [60,64,68,72,76]) {
    const delta=at-Number(await slider.inputValue());
    for(let i=0;i<Math.abs(delta);i++) await slider.press(delta>0?'ArrowRight':'ArrowLeft');
    assert.equal(await btn('clock').textContent(),`F${at}`);
    const image=await capture('cross-'+at); if(prior) changed(image,prior,'Crossing'); prior=image;
    if(at===72) same(image,night.c,'Return to F72 on route');
  }
  await btn('stops').getByRole('button',{name:'举灯挥剑',exact:true}).click();
  changed(await capture('strike'),night.c,'Sword pose');
  await click('play'); await page.waitForFunction(()=>Number(document.querySelector('#time').value)>100);
  if(await btn('play').textContent()==='暂停') await click('play');
  await click('free'); await pressed('free'); await page.keyboard.down('w'); await pause(); await key('Space'); await pause();
  await page.keyboard.up('w'); await click('play'); const walk=await capture('walk');
  await click('a'); changed(await capture(),walk,'Walking comparison'); await click('c'); same(await capture(),walk,'Walking pose preserved');
  await click('reset'); same(await capture(),sun.c,'Restore after walking');
  console.log('Lights, weather, zoom, strike, playback and walking passed');

  const renderer=await page.evaluate(()=>{
    const stage=document.querySelector('#pool'),gl=stage.querySelector('canvas:not([hidden])').getContext('webgl2');
    const pixel=new Uint8Array(4); let begin;
    stage.addEventListener('pointermove',()=>{begin=performance.now();},true);
    stage.addEventListener('pointermove',e=>{
      if(!e.buttons) return;
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      performance.measure('draw-and-read',{start:begin,end:performance.now()});
    });
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
  });
  const ms={a:[],b:[],c:[]};
  for(const name of 'abccba') {
    await click('reset'); await click(name); await start();
    await page.evaluate(()=>performance.clearMeasures('draw-and-read'));
    for(let i=1;i<=6;i++) await page.mouse.move(x-i,y);
    await page.mouse.up();
    const times=await page.evaluate(()=>performance.getEntriesByName('draw-and-read').map(e=>e.duration));
    assert.equal(times.length,6); ms[name].push(...times);
  }
  save('timings',{renderer,ms});
  await click('reset');
  for(const width of [390,320]) {
    await page.setViewportSize({width,height:844}); await checkWidth(); await shot('phone-'+width);
    await click('iso'); await click('b'); await pressed('b'); await click('reset');
  }
  await page.setViewportSize(desktop); await click('compare');
  async function gallery(mode,region,zoom=1) {
    await page.waitForFunction(()=>[...document.querySelectorAll('#panels img')].every(i=>i.complete&&i.naturalWidth===1440));
    const data=await btn('panels').evaluate(p=>({...p.dataset}));
    assert.deepEqual([data.mode,data.region,Number(data.zoom)],[mode,region,zoom]);
    for(const v of 'abc') assert.equal(await btn('original-'+v).getAttribute('href'),`${mode}-${v}.png`);
    return data;
  }
  await gallery('sun','willow'); await checkWidth(); await shot('comparison');
  await click('silhouette'); await gallery('silhouette','willow'); await click('west'); await gallery('silhouette','west');
  await click('parts'); await gallery('parts','west'); assert(await btn('legend').isVisible());
  await click('north'); await gallery('parts','north'); await click('east'); await gallery('parts','east');
  await click('night'); await click('fit'); await gallery('night','fit');
  await btn('scene-a').click(); await pressed('zoom'); await click('detail'); const before=await gallery('night','fit',4);
  await btn('scene-c').press('ArrowRight'); const after=await gallery('night','fit',4);
  assert(Number(before.left)<Number(after.left));
  // A fractional CSS pixel can be distributed unevenly between grid columns.
  // Compare what each viewport actually shows in original image coordinates.
  const crops=await page.locator('.scene img').evaluateAll(items=>items.map(image=>{
    const box=image.getBoundingClientRect(),port=image.parentElement.getBoundingClientRect();
    const sx=image.naturalWidth/box.width,sy=image.naturalHeight/box.height;
    return {left:(port.left-box.left)*sx,top:(port.top-box.top)*sy,width:port.width*sx,height:port.height*sy};
  }));
  assert.equal(crops.length,3);
  for(const crop of crops) for(const [name,value] of Object.entries(crop)) {
    assert(Math.abs(value-Number(after[name]))<.1,`Synchronized viewport ${name} ${value} vs ${after[name]}`);
  }
  await shot('zoom'); await key('Escape'); await pressed('reset'); await click('sun'); await click('willow');
  for(const width of [390,320]) {
    await page.setViewportSize({width,height:844}); await checkWidth(); await shot('comparison-'+width);
  }
  await click('live'); await pressed('route'); await pressed('c');
  save('verification',{url:viewer,errors,dimensions:[clip.width,clip.height],references:['twelfth','sixteenth'],sizes,shape,cover,renderer});
  console.log('Timing samples, narrow windows, gallery crops, synchronized zoom, pan and return passed');
}
