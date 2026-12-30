// Rebuild the offline gallery. All comparisons start at a public camera cue.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { launch } from '../build.mjs';
import { out } from './build.mjs';

const browser=await chromium.launch(launch);
try {
  const page=await browser.newPage({viewport:{width:1472,height:1050},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{ if(m.type()==='error'||/INVALID_|Shader Error/.test(m.text())) errors.push(m.text()); });
  page.setDefaultTimeout(12000);
  await page.goto(process.argv[2] ?? pathToFileURL(join(out,'index.html')).href);
  const pool=page.locator('#pool'), clock=page.locator('#clock');
  const button=id=>page.locator('#'+id).click();
  const key=k=>page.keyboard.press(k);
  const cue=name=>page.locator('#stops').getByRole('button',{name,exact:true}).click();
  await pool.locator('canvas').waitFor({state:'visible'});
  assert.deepEqual(errors,[]);
  const box=await pool.boundingBox();
  assert.equal(box.width,1440);
  assert.equal(box.height,810);
  const clip={...box,x:Math.round(box.x),y:Math.round(box.y)};
  const photo=name=>page.screenshot({clip,path:name ? join(out,name+'.png') : undefined});
  const pair=async name=>{
    const newShot=await photo(name);
    await key('1');
    const previous=await photo(name+'-original');
    assert(!previous.equals(newShot),name+' has no change');
    await key('c');
    assert(newShot.equals(await photo()),name+' changed after returning');
    return newShot;
  };
  assert.equal(await clock.textContent(),'F72');
  await page.screenshot({path:join(out,'viewer.png'),fullPage:true});
  const lit=await pair('night');
  assert.deepEqual(errors,[]);
  if(await page.locator('#full').isVisible()) {
    await button('full');
    await page.waitForFunction(()=>document.fullscreenElement===document.querySelector('#pool'));
    await key('1'); await key('2');
    await page.screenshot({path:join(out,'fullscreen.png')});
    await page.evaluate(()=>document.exitFullscreen());
    await page.waitForFunction(()=>document.querySelector('#pool canvas:not([hidden])').width===1440);
    assert(lit.equals(await photo()));
  }
  for(const [id,x,y] of [['pond-west',353,552],['pond-north',866,75],['pond-east',1112,174],['ranger',572,352]]) {
    await page.mouse.click(clip.x+x,clip.y+y);
    assert.equal(await page.inputValue('#local'),id);
    await button('power');
    assert(!lit.equals(await photo(id+'-off')));
    await button('power');
    assert(lit.equals(await photo()));
  }
  await button('dark');
  assert(!lit.equals(await pair('blackout')));
  await button('dark');
  for (const sky of ['sun','rain','after','night']) {
    await page.locator(`[data-sky=${sky}]`).click();
    if(sky!=='night') assert(!lit.equals(await pair(sky)));
  }
  assert(lit.equals(await photo()));
  // A synchronous one-pixel read includes the queued GPU work. No vsync or
  // screenshot encoding in these samples. Alternate the warm canvases at F72.
  const times={before:[],after:[]};
  for(const id of ['before','after','after','before','after','before','before','after']) {
    await button(id);
    const batch=await page.evaluate(()=>{
      const gl=document.querySelector('#pool canvas:not([hidden])').getContext('webgl2');
      const pixel=new Uint8Array(4), times=[];
      const slider=document.querySelector('#time');
      for(let i=0;i<14;i++) {
        const t=performance.now();
        slider.dispatchEvent(new Event('input'));
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        if(i>=6) times.push(Math.round((performance.now()-t)*10)/10);
      }
      return times;
    });
    times[id].push(...batch);
  }
  const report={browser:browser.version(),times};
  writeFileSync(join(out,'timing.json'),JSON.stringify(report,null,2));
  console.log('F72 synchronized ms',report);
  await key('2');
  assert(lit.equals(await photo()));
  for(const name of ['日晷','林径','回望']) {
    await cue(name);
    const shot=await photo();
    await button('before'); await button('after');
    assert(shot.equals(await photo()),name+' changed on return');
  }
  await cue('临水');
  assert(lit.equals(await photo()));
  await cue('举灯挥剑');
  const raised=await pair('raised');
  assert.equal(await clock.textContent(),'F98');
  for(const id of ['before','after']) {
    await button(id);
    await cue('举灯挥剑');
    await page.mouse.move(clip.x+500,clip.y+341);
    await page.mouse.down();
    for(let i=1;i<=6;i++) {
      await page.mouse.move(clip.x+500-i*24,clip.y+341+i*4,{steps:4});
      await photo(`turn-${i}${id==='before'?'-original':''}`);
    }
    await page.mouse.up();
  }
  const turned=await pair('rotated');
  assert(!raised.equals(turned));
  await page.mouse.wheel(0,-100);
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  assert(!turned.equals(await pair('zoom')));
  await cue('全塘');
  await pair('wide');
  await button('reset');
  await button('play');
  await page.waitForFunction(()=>Number(document.querySelector('#time').value)>=81);
  await key('1');
  await page.waitForFunction(()=>Number(document.querySelector('#time').value)>=91);
  await key('2');
  await page.waitForFunction(()=>document.querySelector('#play').textContent==='播放');
  assert.equal(await clock.textContent(),'F143');
  await button('reset');
  await button('free');
  await page.keyboard.down('a');
  await page.waitForTimeout(350);
  await page.keyboard.up('a');
  await key('Space');
  await page.waitForTimeout(182);
  await button('play');
  assert(!lit.equals(await pair('walk')));
  await button('reset');
  assert(lit.equals(await photo()));
  for (const width of [390,320]) {
    await page.setViewportSize({width,height:844});
    await button('before'); await button('after');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:join(out,`phone-${width}.png`),fullPage:true});
  }
  assert.deepEqual(errors,[]);
  console.log('Paired captures, visible fixtures, motion, weather, walk and mobile widths passed.',out);
} finally { await browser.close(); }
