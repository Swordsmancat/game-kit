import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { launch } from '../build.mjs';
import { out } from './build.mjs';

const sizes=['low','medium','high'];
const additions=['priority','blocks','lines','materials'];
const effects=['clusters','water','palette','canopy','ink',...additions];
const file=(edition='.')=>pathToFileURL(join(out,edition,'index.html')).href;
const path=name=>join(out,name+'.png');
const digest=png=>createHash('sha256').update(png).digest('hex');
const browser=await chromium.launch(launch);
try {
  const page=await browser.newPage({viewport:{width:1472,height:1050},deviceScaleFactor:1});
  const errors=[];
  function error(message) {
    if(errors.length<3) console.error(message);
    errors.push(message);
  }
  page.on('pageerror',e=>error(e.message));
  page.on('console',m=>{if(m.type()==='error'||/INVALID_|Shader Error/.test(m.text())) error(m.text());});
  page.setDefaultTimeout(10000);
  const click=id=>page.locator('#'+id).click();
  const key=k=>page.keyboard.press(k);
  const activeSize=()=>page.locator('#resolution [aria-pressed=true]').getAttribute('id');
  const checkMask=async mask=>assert.deepEqual(await page.evaluate(ids=>ids.map(id=>document.getElementById(id).ariaPressed),effects),
    effects.map((_,i)=>String(!!(mask&(1<<i)))),`effect selection ${mask}`);
  const open=async url=>{
    await page.goto(url);
    await page.locator('#pool canvas:visible').first().waitFor();
    assert.deepEqual(errors,[]);
    assert.equal(await page.textContent('#clock'),'F72');
    const {x,y,width,height}=await page.locator('#pool').boundingBox();
    assert.deepEqual([width,height],[1440,810]);
    return {x:Math.round(x),y:Math.round(y),width,height};
  };
  let clip=await open(file('../eighth'));
  const photo=async name=>digest(await page.screenshot({clip,path:name?path(name):undefined}));
  const viewer=name=>page.screenshot({path:path(name),fullPage:true});
  const eighth=await photo();
  console.log('Read eighth reference');
  clip=await open(file('../eleventh'));
  const refs={};
  for(const size of sizes) {
    await click(size);
    const eleven=await photo();
    await key('0');
    refs[size]={eleven,original:await photo()};
    await key('6');
  }
  assert.equal(refs.low.original,eighth);
  assert.equal(new Set(sizes.map(size=>refs[size].eleven)).size,3);
  clip=await open(process.argv[2]??file());
  assert.equal(await page.textContent('h1'),'森林池塘');
  await viewer('viewer');
  const combinations={};
  for(const [i,size] of sizes.entries()) {
    assert.equal(await activeSize(),size);
    const suffix=i?`-${480*(i+1)}`:'';
    const frame=async (mask,name)=>{
      await checkMask(mask);
      assert.equal(await page.textContent('#clock'),'F72');
      return photo(name && name+suffix);
    };
    const full=await frame(511,'all');
    await key('c');
    const eleven=await frame(31,'eleven');
    assert.equal(eleven,refs[size].eleven,`${size} eleventh`);
    await click('switch'); assert.equal(await frame(511),full);
    await key('0'); assert.equal(await frame(0,'original'),refs[size].original);
    await click('eleven');
    const seen={31:eleven,511:full};
    // Gray code changes one button at a time. Also compare the shortcut and
    // drop-out paths to the same rendered combinations reached by clicking.
    let previous=0;
    for(let j=1;j<16;j++) {
      const next=j^(j>>1), mask=31|(next<<5);
      await click(additions[Math.log2(previous^next)]);
      const image=await frame(mask);
      if(mask===511) assert.equal(image,full);
      seen[mask]=image;
      previous=next;
    }
    for(const [j,id] of additions.entries()) {
      const bit=32<<j;
      await key(String(j+6));
      const single=await frame(31|bit,id);
      assert.equal(single,seen[31|bit]);
      await click('all'); await click(id);
      const omitted=await frame(511^bit,'without-'+id);
      assert.equal(omitted,seen[511^bit]);
      await click(id); assert.equal(await frame(511),full);
    }
    assert.equal(new Set([...Object.values(seen),refs[size].original]).size,17,size);
    combinations[size]=seen;
    await key('r');
  }
  const all=combinations.low[511];
  assert.equal(await activeSize(),'low'); assert.equal(await photo(),all);
  const solos=new Set([all,eighth,refs.low.eleven]);
  for(let i=0;i<5;i++) {
    await key(String(i+1)); await checkMask(1<<i);
    solos.add(await photo(effects[i]));
  }
  assert.equal(solos.size,8);
  await click('blocks'); await checkMask(80);
  const partial=await photo('partial');
  await key('c'); await click('medium'); assert.equal(await photo(),refs.medium.eleven);
  await key('c'); await checkMask(80);
  const medium=await photo();
  await click('original'); await click('ink'); await click('blocks');
  assert.equal(await photo(),medium);
  await click('low'); assert.equal(await photo(),partial);
  await click('all'); assert.equal(await photo(),all);

  async function pair(name) {
    const frame=await page.textContent('#clock');
    const image=await photo(name);
    await key('c'); await checkMask(31);
    assert.notEqual(await photo(name+'-eleven'),image,name);
    await key('c'); await checkMask(511);
    assert.equal(await page.textContent('#clock'),frame);
    assert.equal(await photo(),image,name+' restore');
    return image;
  }
  const lamps=[['pond-west',353,552],['pond-north',866,75],['pond-east',1112,174],['ranger',572,352]];
  const lighting=new Set([all]);
  for(const [id,x,y] of lamps) {
    await page.mouse.click(clip.x+x,clip.y+y);
    assert.equal(await page.inputValue('#local'),id);
    await click('power'); lighting.add(await photo(id+'-off'));
    await click('power'); assert.equal(await photo(),all);
  }
  await page.locator('#tint').fill('#37afff');
  lighting.add(await pair('tint'));
  await page.locator('#gain').press('End');
  const tinted=await photo('gain');
  lighting.add(tinted); await viewer('controls');
  await click('dark'); lighting.add(await pair('blackout'));
  assert(await page.isDisabled('#gain'));
  await click('dark'); assert.equal(await photo(),tinted);
  await click('reset'); assert.equal(await photo(),all);
  for(const sky of ['sun','rain','after','night']) {
    await page.locator(`[data-sky=${sky}]`).click();
    if(sky!=='night') lighting.add(await pair(sky));
  }
  assert.equal(lighting.size,11); assert.equal(await photo(),all);
  await page.locator('#stops').getByRole('button',{name:'举灯挥剑',exact:true}).click();
  assert.notEqual(await pair('raised'),all);
  await click('reset'); assert.equal(await photo(),all);
  // Capture both renderings before moving the pointer to the next pose.
  const turns=new Set();
  await page.mouse.move(clip.x+612,clip.y+341); await page.mouse.down();
  for(let i=1;i<=12;i++) {
    await page.mouse.move(clip.x+612-i*14,clip.y+341+i*3);
    assert.equal(await page.textContent('#clock'),'F72');
    turns.add(await photo(`turn-${i}`));
    await key('c'); turns.add(await photo(`turn-${i}-eleven`)); await key('c');
  }
  await page.mouse.up(); assert.equal(turns.size,24);
  const turned=await pair('turned');
  await page.mouse.wheel(0,-100);
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  const zoom=await pair('zoom'); assert.notEqual(zoom,turned);
  await click('high'); await click('low'); assert.equal(await photo(),zoom);
  await click('reset'); assert.equal(await photo(),all);

  // Step the animation clock so keyboard input spans the same ticks on slow GPUs.
  const start=new Date('2026-01-01T00:00:00Z');
  await page.clock.install({time:start});
  await page.clock.pauseAt(new Date(start.getTime()+60000));
  await click('play'); await page.clock.runFor(400);
  const at=Number(await page.inputValue('#time')); assert(at>72 && at<143);
  await key('r'); await key('c'); await checkMask(31);
  await page.clock.runFor(400); assert(Number(await page.inputValue('#time'))>at);
  await key('c'); await page.clock.fastForward(10000);
  assert.equal(await page.textContent('#clock'),'F143');
  await click('reset'); assert.equal(await photo(),combinations.medium[511]);
  await click('low'); await click('free');
  await page.keyboard.down('a'); await page.clock.runFor(272); await page.keyboard.up('a');
  await key('Space'); await page.clock.runFor(160); await click('play');
  const walking=await pair('walk'); assert.notEqual(walking,all);
  await click('high'); await click('medium'); await click('low');
  assert.equal(await photo(),walking);
  await click('reset'); assert.equal(await photo(),all);
  await page.clock.resume();
  if(await page.locator('#full').isVisible()) {
    await click('full'); await page.waitForFunction(()=>!!document.fullscreenElement);
    await key('r'); assert.equal(await activeSize(),'medium');
    await key('c'); await checkMask(31); await key('c'); await checkMask(511);
    await viewer('fullscreen');
    await page.evaluate(()=>document.exitFullscreen());
  }
  const widths=[390,320];
  for(const width of widths) {
    await page.setViewportSize({width,height:844});
    await click('original'); await click('water'); await click('materials');
    for(const size of ['high','medium','low']) {
      await click(size); assert.equal(await activeSize(),size); await checkMask(258);
    }
    await click('all'); await checkMask(511);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow ${width}`);
    await viewer(`phone-${width}`);
  }
  assert.deepEqual(errors,[]);
  const report={browser:browser.version(),source:process.argv[2]?'server':'offline',effects,sizes,frame:72,
    matchedEighth:true,matchedEleventh:sizes,combinations,lamps:lamps.map(([id])=>id),lighting:lighting.size,
    turnPairs:turns.size/2,playback:true,freeWalk:true,widths,errors};
  writeFileSync(join(out,'verification.json'),JSON.stringify(report,null,2));
  console.log('Matched eighth and eleventh, F72 combinations 16/16/16, lights, skies, 12 turns, playback, walk and phones',browser.version());
} finally {
  await browser.close();
}
