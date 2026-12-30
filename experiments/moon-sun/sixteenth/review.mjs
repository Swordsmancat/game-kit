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
const desktop={width:1472,height:1050}, sizes=['high','low','medium'];
const viewer=process.argv[2]??file('index.html');
const browser=await chromium.launch(launch);
try {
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
  const layer=index=>btn('layer').selectOption({index});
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
  async function reference(edition) {
    await open(file(`../${edition}/index.html`));
    const refs={};
    for(const size of sizes) {await click(size); refs[size]=await capture();}
    await click('high'); await sky('sun'); refs.sun=await capture(); return refs;
  }
  const original=await reference('twelfth'), previous=await reference('fifteenth');
  await open(viewer); await pressed('all'); await pressed('route'); await checkWidth(); await shot('viewer');
  const cameras={}, frames={};
  async function metadata(id) {
    await capture('meta-'+id);
    const matrix=JSON.parse(await page.locator('#pool canvas:visible').getAttribute('data-projection'));
    assert.equal(matrix.length,16); cameras[id]=matrix;
  }
  for(const weather of ['sun','night']) {
    await sky(weather);
    const shots=frames[weather]={};
    for(const [angle,suffixes] of [['route',['a','b','full']],['iso',['c','d','iso']]]) {
      await click(angle); await pressed(angle);
      for(const [i,variant] of ['previous','group','all'].entries()) {
        await click(variant); await pressed(variant);
        const tag=suffixes[i];
        assert.equal(await btn('clock').textContent(),'F72');
        const image=await capture(weather+'-'+tag);
        for(const [other,ref] of Object.entries(shots)) changed(image,ref,`${weather} ${tag} vs ${other}`);
        shots[tag]=image;
      }
      if(weather==='sun') {
        await layer(5); await metadata(angle==='route'?'0':'iso'); await layer(0);
        same(await capture(),shots[suffixes[2]],'Return from inspection');
      }
      await click('original');
      if(angle==='route') {
        const ref=weather==='sun'?'sun':'high';
        same(await capture('original-'+weather),original[ref],`Independent #12 ${weather}`);
        same(shots.a,previous[ref],`Independent #15 ${weather}`);
      }
    }
    await click('route'); await click('all');
    same(await capture(),shots.full,'Projection roundtrip');
    await key('v'); same(await capture(),shots.iso,'Standard view shortcut');
    await key('v'); await key('c'); same(await capture(),shots.a,'Previous shortcut');
    await key('c'); same(await capture(),shots.full,'Restore custom view');
    console.log(`${weather}: four primary views, two combined views, HD references and projection roundtrip`);
  }
  for(const size of sizes) {
    await pressed(size);
    await key('0'); same(await capture(),original[size],`Independent #12 ${size}`);
    await key('1'); same(await capture(),previous[size],`Independent #15 ${size}`);
    await key('3'); changed(await capture(size),previous[size],`Combined ${size}`);
    await key('r');
  }
  await pressed('high');
  const night=frames.night.full,sun=frames.sun.full;
  for(const [id,x,y] of [['pond-west',353,552],['pond-north',866,75],['pond-east',1112,174],['ranger',572,352]]) {
    await page.mouse.click(clip.x+x,clip.y+y);
    assert.equal(await btn('local').inputValue(),id);
    await click('power'); changed(await capture(),night,id+' off'); await click('power'); same(await capture(),night,id+' on');
  }
  await btn('tint').fill('#37afff'); const blue=await capture('blue'); changed(blue,night,'tint');
  await btn('gain').press('End'); changed(await capture(),blue,'intensity');
  await click('dark'); changed(await capture('night-dark'),night,'blackout');
  await click('reset'); same(await capture(),sun,'sun reset');
  await click('dark'); changed(await capture('sun-dark'),sun,'daytime lamps'); await click('dark');
  for(const weather of ['rain','after']) {await sky(weather); changed(await capture(weather),sun,weather);}
  await click('reset');
  for(const effect of ['tone','outline','spacing','shadow']) {
    await click('previous'); await click(effect); await pressed(effect);
    const solo=await capture('only-'+effect); changed(solo,frames.sun.a,effect+' solo');
    await click('all'); await click(effect); const without=await capture('without-'+effect);
    changed(without,sun,'without '+effect);
    await key('c'); same(await capture(),frames.sun.a,'C before'); await key('c'); same(await capture(),without,'C return');
  }
  await click('all');
  for(const [i,name] of ['pigment','groups','shadow','lamps'].entries()) {
    await layer(i+1); const result=await capture('layer-'+name); changed(result,sun,name);
    if(name==='shadow') {
      await click('shadow'); changed(await capture('raw-shadow'),result,'Solar visibility'); await click('shadow');
    }
  }
  await layer(0); await click('all'); same(await capture(),sun,'Finish layer');
  console.log('Three sizes, four effects separately and omitted, diagnostic layers, lamps and weather');

  const x=clip.x+720,y=clip.y+410;
  async function start() {await page.mouse.move(x,y); await page.mouse.down(); await page.mouse.move(x-3,y); await page.mouse.move(x,y);}
  for(const series of ['turn','old','meta']) {
    await click('reset');
    if(series==='old') await click('previous');
    if(series==='meta') await layer(5);
    else copyFileSync(png(series==='old'?'sun-a':'sun-full'),png(series+'-0'));
    await start();
    const first=await capture();
    if(series!=='meta') same(first,series==='turn'?sun:frames.sun.a,'Origin on drag');
    let last=first;
    for(let i=1;i<=8;i++) {
      await page.mouse.move(x-i,y);
      if(series==='meta') await metadata(String(i));
      else {
        const next=await capture(`${series}-${i}`); changed(next,last,`${series} ${i}`); last=next;
      }
    }
    await page.mouse.move(x-127,y+42); changed(await capture('orbit-'+series),first,'Orbit');
    await page.mouse.move(x,y); await page.mouse.up(); same(await capture(),first,'Exact return after orbit');
  }
  save('cameras',cameras);
  await click('reset');
  for(const angle of ['route','iso']) {
    await click(angle); await page.mouse.move(x,y);
    for(let i=0;i<9;i++){ await page.mouse.wheel(0,120); await pause(); }
    const far=await capture('far-'+angle); changed(far,angle==='route'?sun:frames.sun.iso,'Zoom out');
    await click('spacing'); changed(await capture('far-no-spacing-'+angle),far,'Projected spacing at distance');
    await click('all'); await sky('night'); changed(await capture('far-night-'+angle),far,'Night at distance');
    await click('reset');
  }
  await sky('night');
  const slider=btn('time'); await slider.press('PageDown');
  let prior;
  for(const at of [60,64,68,72,76]) {
    const delta=at-Number(await slider.inputValue());
    for(let i=0;i<Math.abs(delta);i++) await slider.press(delta>0?'ArrowRight':'ArrowLeft');
    assert.equal(await btn('clock').textContent(),`F${at}`);
    const image=await capture('cross-'+at); if(prior) changed(image,prior,'Crossing'); prior=image;
    await click('previous'); changed(await capture('old-cross-'+at),image,'Crossing comparison'); await click('all');
    if(at===72) same(image,night,'Return to F72 on route');
  }
  await btn('stops').getByRole('button',{name:'举灯挥剑',exact:true}).click();
  changed(await capture('strike'),night,'Sword pose');
  await click('iso'); await click('play'); await page.waitForFunction(()=>Number(document.querySelector('#time').value)>100);
  if(await btn('play').textContent()==='暂停') await click('play');
  await click('free'); await pressed('free'); await page.keyboard.down('w'); await pause(); await key('Space'); await pause();
  await page.keyboard.up('w'); await click('play'); const walk=await capture('walk');
  await click('previous'); changed(await capture(),walk,'Walk comparison'); await click('all'); same(await capture(),walk,'Walking pose preserved');
  await click('reset'); same(await capture(),sun,'Restore after walking');
  console.log('Eight-step orbits, restored poses, occlusion, zoom, walking, strike and playback');

  // Measure the same short drag with the draw and one synchronous pixel read
  // inside the pointer event. Exclude browser I/O, PNG encoding and warm-up.
  const renderer=await page.evaluate(()=>{
    const stage=document.querySelector('#pool'), gl=stage.querySelector('canvas:not([hidden])').getContext('webgl2');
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
  const ms={previous:[],all:[],withoutShadow:[]};
  for(const name of ['previous','all','withoutShadow','withoutShadow','all','previous']) {
    await click('reset'); if(name==='previous') await click(name); if(name==='withoutShadow') await click('shadow');
    await start(); await page.evaluate(()=>performance.clearMeasures('draw-and-read'));
    for(let i=1;i<=6;i++) await page.mouse.move(x-i,y);
    await page.mouse.up();
    const times=await page.evaluate(()=>performance.getEntriesByName('draw-and-read').map(e=>e.duration));
    assert.equal(times.length,6); ms[name].push(...times);
  }
  save('timings',{renderer,ms});
  await click('reset');
  for(const width of [390,320]) {
    await page.setViewportSize({width,height:844}); await checkWidth(); await shot('phone-'+width);
    await click('iso'); await click('group'); await pressed('group'); await click('reset');
  }
  await page.setViewportSize(desktop); await page.goto(new URL('compare.html',viewer).href);
  async function panel(names) {
    await page.waitForFunction(()=>[...document.querySelectorAll('.scene img')].every(i=>i.complete&&i.naturalWidth===1440));
    assert.deepEqual(await page.locator('.scene img').evaluateAll(items=>items.map(i=>i.getAttribute('src').replace('.png',''))),names);
  }
  await panel(['sun-a','sun-b','sun-c','sun-d']); await checkWidth(); await shot('comparison');
  await click('night'); await click('full'); await panel(['night-a','night-full','night-c','night-iso']);
  await page.locator('.scene').first().click({position:{x:200,y:140}}); await pressed('zoom'); await click('detail');
  await page.locator('.scene').first().press('ArrowRight');
  const offsets=await page.locator('.scene img').evaluateAll(items=>items.map(i=>i.style.left));
  assert.equal(offsets[0],offsets[1]); assert.notEqual(offsets[1],offsets[2]);
  await shot('zoom'); await key('Escape'); await pressed('fit');
  for(const width of [390,320]) {
    await page.setViewportSize({width,height:844}); await checkWidth(); await shot('comparison-'+width);
  }
  await click('live'); await pressed('route'); await pressed('all');
  save('verification',{url:viewer,errors,dimensions:[clip.width,clip.height],references:['twelfth','fifteenth'],sizes,renderer,measurements:ms});
  console.log('Timing samples, narrow windows, gallery image changes, paired zoom, pan and return passed');
} finally { await browser.close(); }
