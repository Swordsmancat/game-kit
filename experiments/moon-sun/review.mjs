import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { buildViewer, out, launch } from './build.mjs';

await buildViewer();
const shots=join(out,'proof');
mkdirSync(shots,{recursive:true});
const browser=await chromium.launch(launch);
const issues=[];
const page=await browser.newPage({viewport:{width:1200,height:870}});
page.setDefaultTimeout(10000);
page.on('pageerror',error=>issues.push(error.message));
page.on('console',m=>{if(m.type()==='error'||/INVALID_|Shader Error/.test(m.text()))issues.push(m.text());});
const click=key=>page.locator('#'+key).click();
const choose=number=>page.locator(`[data-version="${number}"]`).click();
const screen=page.locator('#scene');
// Locator screenshots round both edges outward. Snap the origin and keep the
// actual 2× canvas extent, otherwise a fractional text line adds a paper row.
async function shot(name){
  const {x,y,width,height}=await screen.boundingBox();
  assert.deepEqual([width,height],[960,540]);
  return page.screenshot({clip:{x:Math.round(x),y:Math.round(y),width,height},
    ...(name ? {path:join(shots,name+'.png')} : {})});
}
const full=name=>page.screenshot({path:join(shots,name+'.png'),fullPage:true});
const skipFiles=process.argv.includes('--live-only');
try {
  await page.goto(pathToFileURL(join(out,'index.html')).href);
  assert.equal(await page.locator('#failure').innerText(),'');
  await full('viewer');
  for(const v of [0,1,2,3]){
    await choose(v);
    for(const phase of ['day','night']){
      await click(phase);await click('home');
      await shot(`w${v}-${phase}`);
      await click('strike');
      await shot(`w${v}-${phase}-swing`);
    }
  }
  await click('day');await click('home');
  await click('split');
  assert.equal(await page.inputValue('#against'),'2');
  const rect=await screen.boundingBox();
  const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+170,y,{steps:6});await page.mouse.up();
  assert(Number(await page.inputValue('#wipe'))>60,'Curtain must follow the pointer');
  await full('split');
  await page.selectOption('#against','1');
  await shot('w1-left');
  await click('split');
  assert.equal(await page.locator('canvas').count(),1);
  await page.locator('#bar').press('End');
  await shot('wide');
  await click('home');await click('play');
  await page.waitForFunction(()=>Number(document.querySelector('#bar').value)>84);
  await page.waitForFunction(()=>document.querySelector('#play').textContent==='原速播放');
  assert((await shot()).equals(readFileSync(join(shots,'wide.png'))),'Live playback did not return the same wide shot');
  await click('home');
  const first=await shot();
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-116,y+20,{steps:10});await page.mouse.up();
  const rotated=await shot('camera-only');
  assert(!rotated.equals(first));
  await page.mouse.wheel(0,-130);
  await page.waitForFunction(()=>document.querySelector('#counter').textContent==='自由镜头');
  const zoom=await shot();
  assert(!zoom.equals(rotated));
  await choose(2);await choose(3);
  assert(zoom.equals(await shot()),'Camera changed while changing materials');
  await page.keyboard.down('w');
  await page.evaluate(async()=>{for(let n=0;n<15;n++)await new Promise(requestAnimationFrame);});
  await page.keyboard.up('w');
  await page.keyboard.press('Space');await click('play');
  assert(!zoom.equals(await shot('manual')));
  await click('home');
  assert(first.equals(await shot()));
  await page.setViewportSize({width:390,height:844});
  await click('split');await full('narrow');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await click('split');
  if(!skipFiles){
    await click('film');
    await page.waitForFunction(()=>document.querySelector('video').currentTime>.1);
    for(const v of [0,1,2,3]){
      await choose(v);
      for(const phase of ['night','day']){
        await click(phase);
        const src=`grove/w${v}-${phase}.webm`;
        await page.waitForFunction(src=>{const video=document.querySelector('video');return video.currentSrc.endsWith(src)&&video.readyState>=2;},src);
        const duration=await page.locator('video').evaluate(v=>v.duration);
        assert(Math.abs(duration-6)<.01);
        const start=await page.locator('video').evaluate(v=>v.currentTime);
        await page.locator('video').press('Space');
        await page.waitForFunction(time=>document.querySelector('video').currentTime>time+.18,start);
        await page.locator('video').press('Space');
      }
    }
    await click('film');
    assert(await screen.isVisible());
    await page.locator('.tablink').click();
    await page.waitForURL('**/book/index.html');
    const pair = page.locator('#pair img');
    await page.waitForFunction(()=>[...document.querySelectorAll('#pair img')].every(img=>img.naturalWidth===384));
    assert.deepEqual(await page.locator('#pair span').allTextContents(),['甲','乙']);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await full('pair-narrow');
    await page.setViewportSize({width:1200,height:870});
    assert.deepEqual(await pair.evaluateAll(imgs=>imgs.map(img=>[img.width,img.height])),[[384,288],[384,288]]);
    await full('pair-day');
    await click('night');
    await page.waitForFunction(()=>[...document.querySelectorAll('#pair img')].every(img=>img.currentSrc.endsWith('street-night-16.png')&&img.naturalWidth===384));
    await full('pair-night');
    await click('reveal');
    assert.match(await page.locator('#pair').innerText(),/B3/);
    await pair.last().click();
    const plate=page.locator('#plate');
    assert.equal(await plate.getAttribute('src'),'B3/street-night-16.png');
    await click('p24');await click('sprite');await click('x2');
    await page.waitForFunction(()=>document.querySelector('#plate').naturalWidth===480);
    assert.equal(await plate.getAttribute('src'),'B3/shop-night-24.png');
    await full('storefront-detail');
    const [download]=await Promise.all([page.waitForEvent('download'),click('original')]);
    assert(readFileSync(await download.path()).equals(readFileSync(join(out,'book/B3/shop-night-24.png'))));
    await click('diff');assert.equal(await page.locator('#tag').textContent(),'B3 − B0');
    await click('together');await click('day');await pair.first().click();
    assert.equal(await plate.getAttribute('src'),'B0/street-day-16.png');
    await page.setViewportSize({width:390,height:844});
    for(const id of ['B2','night','p16','street']){
      await click(id);
      assert.equal(await page.locator('#'+id).getAttribute('aria-pressed'),'true');
    }
    await page.waitForFunction(()=>document.querySelector('#plate').naturalWidth>0);
    await full('book-narrow');
    await click('diff');await click('base');
    assert.equal(await page.locator('#tag').textContent(),'B2 − B1');
    await click('base');
    assert.equal(await page.locator('#tag').textContent(),'B2 − B0');
    await page.locator('a[href="../index.html"]').first().click();
    await page.waitForSelector('#after canvas');
  }
  assert.deepEqual(issues,[]);
  console.log('Live view, paired poses, split, swipe, camera, playback, movement and narrow layout passed.'+(skipFiles?'':' Eight films decoded; blind pair, detail, local PNG download and book navigation passed.'));
}finally{await browser.close();}
