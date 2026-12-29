// Rebuild the self-contained review page and photograph its public controls.
import './build.mjs';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { launch, root } from '../build.mjs';

const out=join(root,'test-results/pixel-environment/eighth');
const browser=await chromium.launch(launch);
try {
  const page=await browser.newPage({viewport:{width:992,height:780},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error' || /INVALID_|Shader Error/.test(m.text())) errors.push(m.text());});
  page.setDefaultTimeout(12000);
  await page.goto(pathToFileURL(join(out,'index.html')).href);
  const pool=page.locator('#pool');
  const button=id=>page.locator('#'+id).click();
  const cue=name=>page.locator('#stops').getByRole('button',{name,exact:true}).click();
  const photo=name=>pool.screenshot(name ? {path:join(out,name+'.png')} : {});
  const clock=page.locator('#clock');
  const noErrors=()=>assert.deepEqual(errors,[]);
  await page.locator('#pool canvas').waitFor({state:'visible'});
  noErrors();
  assert.equal(await clock.textContent(),'F72');
  await page.screenshot({path:join(out,'viewer.png'),fullPage:true});
  const lit=await photo('after');
  await button('before');
  assert.equal(await clock.textContent(),'F72');
  assert(!lit.equals(await photo('before')),'Edition switch did not change the rendering');
  await page.keyboard.press('c');
  assert(lit.equals(await photo()),'F72 changed on returning');
  await button('dark');
  assert(!lit.equals(await photo('blackout')),'Lamps still on');
  await button('dark');
  await button('power');
  const off=await photo('hand-off');
  assert(!lit.equals(off),'Hand light did not switch off');
  await button('power');
  assert(lit.equals(await photo()),'Light not restored');
  await page.selectOption('#local','pond-west');
  await page.locator('#gain').focus();
  await page.keyboard.press('End');
  await page.locator('#tint').fill('#70ceff');
  const blue=await photo();
  assert(!blue.equals(lit));
  await button('dark'); await button('dark');
  assert(blue.equals(await photo()),'Blackout changed the single lamp adjustment');
  await button('reset');
  assert(lit.equals(await photo()),'The light adjustment survived reset');

  await button('play');
  const passed=[];
  for (const target of [76,85,95,104,120]) {
    await page.waitForFunction(f=>Number(document.querySelector('#time').value)>=f,target);
    passed.push(await clock.textContent());
    await photo(`motion-${target}`);
  }
  await page.waitForFunction(()=>document.querySelector('#play').textContent==='播放');
  assert.equal(await clock.textContent(),'F143');
  await cue('举灯挥剑');
  const raised=await photo('raised');
  await button('power');
  assert(!raised.equals(await photo('raised-off')));
  await button('before');
  assert.equal(await clock.textContent(),'F98');
  assert.equal(await page.locator('#power').getAttribute('aria-pressed'),'false');
  await button('after');
  await button('power');
  assert(raised.equals(await photo()),'Pose or lighting changed on return');

  const area=await pool.boundingBox();
  await page.mouse.move(area.x+400,area.y+300);
  await page.mouse.down();
  await page.mouse.move(area.x+253,area.y+321,{steps:5});
  await page.mouse.up();
  const rotated=await photo('turn');
  assert(!raised.equals(rotated));
  await page.mouse.wheel(0,-100);
  const zoom=await photo();
  assert(!rotated.equals(zoom));
  await button('before'); await button('after');
  assert(zoom.equals(await photo()),'Camera moved on switching');
  await cue('临水');
  for (const s of ['sun','rain','after','night']) {
    await page.locator(`[data-sky=${s}]`).click();
    assert.equal(lit.equals(await photo(s==='night'?undefined:`weather-${s}`)),s==='night');
  }
  await button('free');
  await page.keyboard.down('a');
  await page.waitForTimeout(370);
  await page.keyboard.up('a');
  await page.keyboard.press('Space');
  await page.waitForTimeout(202);
  await button('play');
  const walk=await photo('walk');
  assert(!lit.equals(walk));
  await button('before'); await button('after');
  assert(walk.equals(await photo()),'Walking pose changed on switching');
  await button('reset');
  assert(lit.equals(await photo()),'Reset did not restore the original view');
  await page.setViewportSize({width:390,height:844});
  await page.waitForFunction(()=>{
    const canvas=document.querySelector('#pool canvas:not([hidden])');
    return canvas.width===canvas.parentElement.clientWidth;
  });
  await page.screenshot({path:join(out,'phone.png'),fullPage:true});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  noErrors();
  console.log('Edge viewer passed. Live cue samples',passed,'through F143. Captures:',out);
} finally { await browser.close(); }
