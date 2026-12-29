import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { launch } from '../build.mjs';
import { out } from './build.mjs';

const proof=join(out,'proof');mkdirSync(proof,{recursive:true});
const browser=await chromium.launch(launch);
const page=await browser.newPage({viewport:{width:1200,height:910},deviceScaleFactor:1});
page.setDefaultTimeout(10000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'||/INVALID_|Shader Error/.test(m.text())) errors.push(m.text());});
const click=key=>page.locator('#'+key).click();
const select=(name,value)=>page.locator(`[data-${name}="${value}"]`).click();
const screen=page.locator('#pass');
const frame=async name=>{
  const {x,y,width,height}=await screen.boundingBox();
  assert.equal(width,960);assert.equal(height,540);
  return page.screenshot({clip:{x:Math.round(x),y:Math.round(y),width,height},...(name?{path:join(proof,name+'.png')}:{})});
};
const full=name=>page.screenshot({fullPage:true,path:join(proof,name+'.png')});
const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page overflow');
try {
  await page.goto(pathToFileURL(join(out,'index.html')).href);
  await full('hall');
  for (const window of ['normal','wide']) {
    await select('window',window);
    for (const size of [16,24]) {
      await select('ppm',size);
      for (const mode of ['lit','diff','day']) {
        await select('light',mode);
        const pics=await page.locator('figure:visible img').evaluateAll(async imgs=>Promise.all(imgs.map(async img=>{
          await img.decode();return [img.src.split('/').pop(),img.naturalWidth,img.clientWidth];
        })));
        assert.deepEqual(pics,(mode==='day'?[mode]:['base',mode]).map(k=>[`${window}-${size}-${k}.png`,size*20,size*20]));
      }
    }
  }
  await select('light','lit');await click('zoom');
  const b=await page.locator('#lit').boundingBox();assert.equal(b.width,960);
  await page.mouse.move(b.x+450,b.y+680);await page.mouse.down();await page.mouse.move(b.x+515,b.y+655,{steps:5});await page.mouse.up();
  const p=await page.locator('#lit').boundingBox();assert(p.x>b.x+50);
  await full('wide-hall');await click('zoom');
  await page.click('nav a[href="#ridge"]');
  await page.waitForSelector('#w3 canvas');
  assert.equal(await page.innerText('#failure'),'');await full('ridge');
  for (const version of [2,3]) {
    await select('view',version);
    for (const night of [0,1]) {
      await select('night',night);
      for (const [f,label] of [[0,''],[60,'-turn'],[90,'-swing'],[143,'-wide']]) {
        await select('frame',f);
        await frame(`w${version}-${night?'night':'day'}${label}`);
      }
    }
  }
  await click('reset');const first=await frame();
  await select('view','both');
  const box=await screen.boundingBox();
  const x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+175,y,{steps:6});await page.mouse.up();
  assert(Number(await page.inputValue('#wipe'))>65);await full('wipe');
  await click('close');const initial=await frame();
  await select('height',1);const up=await frame();
  await select('height',-1);const down=await frame();
  assert(!up.equals(initial)&&!down.equals(initial)&&!down.equals(up));
  await select('side',1);assert(!down.equals(await frame()));
  await select('side',0);assert(down.equals(await frame()));
  await select('height',0);assert(initial.equals(await frame()));
  await click('reset');assert(first.equals(await frame()));
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-80,y,{steps:5});await page.mouse.up();
  const rotated=await frame();assert(!rotated.equals(first));
  await select('view',2);await select('view',3);assert(rotated.equals(await frame()));
  await click('reset');await click('play');
  await page.waitForFunction(()=>Number(document.querySelector('#bar').value)>90);
  await page.waitForFunction(()=>document.querySelector('#play').textContent==='原速播放');
  assert.equal(await page.inputValue('#bar'),'143');const last=await frame();
  await page.locator('#bar').press('Home');assert(first.equals(await frame()));
  await select('frame',143);assert(last.equals(await frame()));
  await page.setViewportSize({width:390,height:844});
  await select('view','both');await fit();await full('mobile-ridge');
  await page.click('nav a[href="#hall"]');
  await page.waitForSelector('#hall:visible');
  await page.locator('#lit').evaluate(img=>img.decode());
  await fit();await full('mobile-hall');
  await page.click('nav a[href="#ridge"]');
  await page.waitForSelector('#ridge:visible');await click('reset');
  await page.setViewportSize({width:1200,height:910});
  await page.waitForFunction(()=>document.querySelector('#w3 canvas').width===960);
  assert(first.equals(await frame()));
  assert.deepEqual(errors,[]);
  console.log('Offline UI: all hall states, synchronized detail, W2/W3 day/night, split, sculpt, relight, recovery, camera, playback, phone and return passed.');
} finally { await browser.close(); }
