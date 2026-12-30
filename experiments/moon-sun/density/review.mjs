import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { launch } from '../build.mjs';
import { out } from './build.mjs';

const browser=await chromium.launch(launch);
try {
  const page=await browser.newPage({viewport:{width:1472,height:1050},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{
    if (message.type()==='error' || /INVALID_|Shader Error/.test(message.text())) errors.push(message.text());
  });
  await page.goto(pathToFileURL(join(out,'index.html')).href);
  const pool=page.locator('#pool'), clock=page.locator('#clock');
  const button=id=>page.locator('#'+id).click();
  const key=k=>page.keyboard.press(k);
  const cue=name=>page.locator('#stops').getByRole('button',{name,exact:true}).click();
  const active=()=>page.locator('#editions [aria-pressed=true]').getAttribute('id');
  await pool.locator('canvas').waitFor({state:'visible'});
  assert.equal(await active(),'high');
  assert.equal(await clock.textContent(),'F72');
  // Exclude the focus outline outside the actual framebuffer.
  const box=await pool.boundingBox();
  assert.equal(box.width,1440);
  assert.equal(box.height,810);
  const clip={...box,x:Math.round(box.x),y:Math.round(box.y)};
  const photo=name=>page.screenshot({clip,path:name ? join(out,name+'.png') : undefined});
  await page.screenshot({path:join(out,'viewer.png'),fullPage:true});
  const high=await photo('f72-1440');
  await key('c');
  assert.equal(await active(),'low');
  const low=await photo('f72-480');
  await button('medium');
  const medium=await photo('f72-960');
  assert(!high.equals(low) && !low.equals(medium) && !medium.equals(high));
  for (const [k,expected] of [['1',low],['2',medium],['3',high]]) {
    await key(k);
    assert.equal(await clock.textContent(),'F72');
    assert(expected.equals(await photo()),'Returning to density '+k+' changed the shot');
  }
  await button('power');
  const unlit=await photo('hand-off');
  assert(!unlit.equals(high));
  await key('1'); await key('3');
  assert(unlit.equals(await photo()));
  await button('power');
  await button('dark');
  assert(!unlit.equals(await photo('blackout')));
  await button('dark');
  for (const sky of ['rain','after','sun','night']) {
    await page.locator(`[data-sky=${sky}]`).click();
    assert.equal(high.equals(await photo(sky==='night' ? undefined : sky)),sky==='night');
  }
  await cue('举灯挥剑');
  const raised=await photo('raised');
  assert.equal(await clock.textContent(),'F98');
  await page.mouse.move(clip.x+480,clip.y+390);
  await page.mouse.down();
  await page.mouse.move(clip.x+328,clip.y+411,{steps:12});
  await page.mouse.up();
  const turned=await photo('turn');
  assert(!turned.equals(raised));
  await page.mouse.wheel(0,-100);
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  const zoom=await photo();
  assert(!zoom.equals(turned));
  await key('c'); await key('c'); await key('c');
  assert(zoom.equals(await photo()));
  await button('play');
  await page.waitForFunction(()=>Number(document.querySelector('#time').value)>=105);
  await key('2');
  await page.waitForFunction(()=>document.querySelector('#clock').value==='F143');
  await button('reset');
  assert(medium.equals(await photo()));
  await button('free');
  await page.keyboard.down('a');
  await page.waitForTimeout(350);
  await page.keyboard.up('a');
  await key('Space');
  await page.waitForTimeout(190);
  await button('play');
  const walk=await photo('walk');
  assert(!walk.equals(medium));
  await key('3'); await key('1'); await key('2');
  assert(walk.equals(await photo()));
  await button('reset'); await key('3');
  assert(high.equals(await photo()));
  for (const width of [390,320]) {
    await page.setViewportSize({width,height:844});
    await button('low'); await button('medium'); await button('high');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:join(out,`phone-${width}.png`),fullPage:true});
  }
  assert.deepEqual(errors,[]);
  console.log('Edge passed all three densities, F72 and F98, lights, weather, motion, camera, walk and phone widths.',out);
} finally { await browser.close(); }
