import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { launch } from '../build.mjs';
import { emitGallery } from '../galleryBuild.mjs';
import { out } from './build.mjs';

const browser=await chromium.launch(launch);
const temp=mkdtempSync(join(tmpdir(),'pond-study-'));
const file=dir=>pathToFileURL(join(dir,'index.html')).href;
try {
  const page=await browser.newPage({viewport:{width:1472,height:1050},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message); console.error(e);});
  page.on('console',m=>{if(m.type()==='error'||/INVALID_|Shader Error/.test(m.text())) {
    errors.push(m.text()); if(errors.length<3) console.error(m.text());
  }});
  page.setDefaultTimeout(7000);
  const key=k=>page.keyboard.press(k);
  const click=id=>page.locator('#'+id).click();
  const cue=name=>page.locator('#stops').getByRole('button',{name,exact:true}).click();
  const open=async url=>{
    await page.goto(url);
    await page.locator('#pool canvas:visible').first().waitFor();
    assert.deepEqual(errors,[]);
    assert.equal(await page.textContent('#clock'),'F72');
    const box=await page.locator('#pool').boundingBox();
    assert.equal(box.width,1440);
    assert.equal(box.height,810);
    return {...box,x:Math.round(box.x),y:Math.round(box.y)};
  };
  // Rebuild the reference using the unmodified shader graph. Exercise all
  // earlier uses of the pond controls without overwriting any saved previews.
  let original;
  const sizes=['low','medium','high'];
  const originals=new Map();
  for (const name of ['eighth','density','tenth']) {
    await emitGallery(join(import.meta.dirname,'../eighth'),temp,join(import.meta.dirname,'..',name,'viewer.ts'));
    const clip=await open(file(temp));
    const initial=await page.screenshot({clip});
    await key(name==='eighth'?'c':'1');
    const other=await page.screenshot({clip});
    assert(!initial.equals(other),name);
    if (name==='eighth') original=initial;
    else assert(original.equals(other),name+' baseline');
    if(name==='density') {
      originals.set('low',other);
      originals.set('high',initial);
      await key('2');
      originals.set('medium',await page.screenshot({clip}));
    }
    await key(name==='density'?'3':'c');
    assert(initial.equals(await page.screenshot({clip})),name+' restore');
  }
  const clip=await open(process.argv[2]??file(out));
  const photo=name=>page.screenshot({clip,path:name?join(out,name+'.png'):undefined});
  const all=await photo('all');
  await page.screenshot({path:join(out,'viewer.png'),fullPage:true});
  await key('0');
  const base=await photo('original');
  assert(original.equals(base),'Study disabled must match the eighth edition');
  assert(!base.equals(all),'No change with all five enabled');
  await key('c');
  assert(all.equals(await photo()));
  const effects=['clusters','water','palette','canopy','ink'];
  const seen=[base,all];
  for(const [i,id] of effects.entries()) {
    await key(String(i+1));
    const solo=await photo(id);
    assert(!seen.some(s=>s.equals(solo)),id+' solo is identical');
    seen.push(solo);
    await click('switch'); assert(base.equals(await photo()));
    await click('switch'); assert(solo.equals(await photo()));
    await key('6'); await click(id);
    const omitted=await photo('without-'+id);
    assert(!seen.some(s=>s.equals(omitted)),id+' has no independent effect');
    seen.push(omitted);
    await click(id); assert(all.equals(await photo()),id+' restore');
  }
  // Keep the CSS viewport fixed. Compare each unmodified frame to the independent
  // density gallery, then change one effect at a time in Gray-code order.
  const activeSize=()=>page.locator('#resolution [aria-pressed=true]').getAttribute('id');
  const fingerprint=png=>createHash('sha256').update(png).digest('hex');
  const combinations=new Set();
  const combined=new Map();
  for(const [index,size] of sizes.entries()) {
    assert.equal(await activeSize(),size);
    const full=await photo(index ? `all-${480*(index+1)}` : undefined);
    combined.set(size,full);
    let previous=0;
    combinations.add(fingerprint(full));
    for(let i=1;i<32;i++) {
      const next=i^(i>>1);
      await click(effects[Math.log2(next^previous)]);
      const snap=await photo();
      combinations.add(fingerprint(snap));
      if(next===31) assert(originals.get(size).equals(snap),size+' original');
      previous=next;
    }
    assert.equal(combinations.size,(index+1)*32);
    await click('all'); assert(full.equals(await photo()),size+' restore');
    await key('r');
  }
  assert(all.equals(await photo()));
  // Switching while viewing the original must remember a partial combination,
  // even on an already visited canvas with a different previous selection.
  await click('palette');
  const partial=await photo();
  await key('c'); await click('medium');
  assert(originals.get('medium').equals(await photo()));
  await key('c');
  const mediumPartial=await photo();
  assert(!combined.get('medium').equals(mediumPartial));
  await click('all'); assert(combined.get('medium').equals(await photo()));
  await click('palette'); assert(mediumPartial.equals(await photo()));
  await click('low'); assert(partial.equals(await photo()));
  await key('6'); assert(all.equals(await photo()));
  console.log('Matched three original densities and all 96 distinct combinations at F72');
  for(const [id,x,y] of [['pond-west',353,552],['pond-north',866,75],['pond-east',1112,174],['ranger',572,352]]) {
    await page.mouse.click(clip.x+x,clip.y+y);
    assert.equal(await page.inputValue('#local'),id);
    await click('power'); assert(!all.equals(await photo(id+'-off')));
    await click('power'); assert(all.equals(await photo()));
  }
  async function pair(name) {
    const study=await photo(name);
    await key('c');
    assert(!study.equals(await photo(name+'-original')),name);
    await key('c'); assert(study.equals(await photo()),name+' restore');
    return study;
  }
  await click('dark'); await pair('blackout');
  await click('high'); assert(!combined.get('high').equals(await photo()));
  await click('dark'); assert(combined.get('high').equals(await photo()));
  await click('low');
  for (const sky of ['sun','rain','after','night']) {
    await page.locator(`[data-sky=${sky}]`).click();
    if(sky!=='night') await pair(sky);
    if(sky==='rain') {
      await click('medium'); assert(!combined.get('medium').equals(await photo()));
      await click('low');
    }
  }
  assert(all.equals(await photo()));
  for (const [name,id] of [['日晷','dial'],['林径','path'],['回望','back'],['全塘','wide'],['举灯挥剑','raised']]) {
    await cue(name); await pair(id);
  }
  await cue('临水');
  for(const [mode,suffix] of [['0','-original'],['6','']]) {
    await key(mode); await cue('临水');
    await page.mouse.move(clip.x+612,clip.y+341); await page.mouse.down();
    for(let i=1;i<=24;++i) {
      await page.mouse.move(clip.x+612-i*7,clip.y+341+i*1.5);
      await photo(`turn-${i}${suffix}`);
    }
    await page.mouse.up();
  }
  const turned=await pair('turned');
  await page.mouse.wheel(0,-100);
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  const zoom=await pair('zoom');
  assert(!turned.equals(zoom));
  await click('high'); await click('low'); assert(zoom.equals(await photo()));
  await click('reset'); assert(all.equals(await photo()));
  await click('play');
  await page.waitForFunction(()=>Number(document.querySelector('#time').value)>78);
  await key('r'); await key('c');
  await page.waitForFunction(()=>Number(document.querySelector('#time').value)>94);
  await key('c');
  await page.waitForFunction(()=>document.querySelector('#clock').textContent==='F143');
  await click('reset'); assert(combined.get('medium').equals(await photo()));
  await click('low'); await click('free');
  await page.keyboard.down('a'); await page.waitForTimeout(270); await page.keyboard.up('a');
  await key('Space'); await page.waitForTimeout(150); await click('play');
  const walking=await pair('walk');
  assert(!all.equals(walking));
  await click('high'); await click('medium'); await click('low');
  assert(walking.equals(await photo()));
  await click('reset'); assert(all.equals(await photo()));
  if(await page.locator('#full').isVisible()) {
    await click('full'); await page.waitForFunction(()=>!!document.fullscreenElement);
    await key('r'); assert.equal(await activeSize(),'medium');
    await key('c'); await key('c');
    await page.screenshot({path:join(out,'fullscreen.png')});
    await page.evaluate(()=>document.exitFullscreen());
  }
  for(const width of [390,320]) {
    await page.setViewportSize({width,height:844});
    await click('original'); await click('water');
    for(const size of ['high','medium','low']) {
      await click(size); assert.equal(await activeSize(),size);
      assert.equal(await page.locator('#editions [aria-pressed=true]').getAttribute('id'),'water');
    }
    await click('all');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:join(out,`phone-${width}.png`),fullPage:true});
  }
  assert.deepEqual(errors,[]);
  writeFileSync(join(out,'verification.json'),JSON.stringify({browser:browser.version(),effects,sizes,combinations:combinations.size,source:process.argv[2]?'server':'offline',matchedOriginal:true,errors},null,2));
  console.log('Old galleries, same-frame swaps, 4 lamps, blackout, weather, motion, free walk and mobile widths passed',browser.version());
} finally {
  await browser.close();
  rmSync(temp,{recursive:true,force:true});
}
