import assert from 'node:assert/strict';
import { copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { launch } from '../build.mjs';
import { out } from './build.mjs';

const sizes=['high','low','medium'];
const effects=['coverage','palette','clusters','stairs','strokes'];
const lamps=[['pond-west',353,552],['pond-north',866,75],['pond-east',1112,174],['ranger',572,352]];
const file=name=>pathToFileURL(join(out,name)).href;
const image=name=>join(out,name+'.png');
const browser=await chromium.launch(launch);
try {
  const desktop={width:1472,height:1050};
  const page=await browser.newPage({viewport:desktop,deviceScaleFactor:1});
  page.setDefaultTimeout(10000);
  const errors=[];
  function fail(error) {
    if(errors.length<2) console.error(error);
    errors.push(error);
  }
  page.on('pageerror',e=>fail(e.message));
  page.on('console',m=>{if(m.type()==='error'||/INVALID_|Shader Error|GL_ERROR|CONTEXT_LOST/.test(m.text())) fail(m.text());});
  const click=id=>page.locator('#'+id).click();
  const sky=name=>page.locator(`[data-sky=${name}]`).click();
  const key=k=>page.keyboard.press(k);
  const frame=()=>page.textContent('#clock');
  const active=()=>page.locator('#resolution [aria-pressed=true]').getAttribute('id');
  const view=name=>page.screenshot({path:image(name),fullPage:true});
  let clip;
  async function open(url) {
    await page.goto(url);
    assert.equal(errors.length,0);
    assert.equal(await frame(),'F72');
    const box=await page.locator('#pool').boundingBox();
    assert.deepEqual([box.width,box.height],[1440,810]);
    clip={...box,x:Math.round(box.x),y:Math.round(box.y)};
  }
  async function capture(name) {
    const png=await page.screenshot({path:name?image(name):undefined,clip});
    assert.equal(errors.length,0);
    return png;
  }
  async function compare(name) {
    const next=await capture(name);
    await key('c');
    const old=await capture('base-'+name);
    assert(!next.equals(old),name);
    await key('c');
    return next;
  }
  await open(file('../twelfth/index.html'));
  const refs={};
  for(const size of sizes) {
    await click(size);
    refs[size]=await capture();
  }
  await click('high'); await sky('sun');
  const sunny=await capture();
  await open(process.argv[2]??file('index.html'));
  await view('viewer');
  const after={};
  for(const size of sizes) {
    assert.equal(await active(),size);
    const hd=size==='high';
    after[size]=await capture(hd?'night':size);
    await key('c');
    assert((await capture(hd?'base-night':undefined)).equals(refs[size]),`${size} twelfth reference`);
    assert(!after[size].equals(refs[size]));
    await click('switch');
    assert((await capture()).equals(after[size]),`${size} restore`);
    await key('r');
  }
  console.log('Independent twelfth night matched at three densities');
  assert.equal(await active(),'high');
  const seen=[refs.high,after.high];
  for(const [i,id] of effects.entries()) {
    await key(String(i+1));
    assert.deepEqual(await page.locator('#editions [aria-pressed=true]').evaluateAll(b=>b.map(x=>x.id)),[id]);
    const solo=await capture(id);
    assert(!seen.some(other=>other.equals(solo)),id+' solo');
    seen.push(solo);
    await click('all'); await click(id);
    const omitted=await capture('without-'+id);
    assert(!seen.some(other=>other.equals(omitted)),id+' disabled');
    seen.push(omitted);
  }
  await key('0'); await click('palette'); await click('clusters');
  const custom=await capture('palette-clusters');
  await key('c'); await key('c'); assert((await capture()).equals(custom));
  await key('6'); assert((await capture()).equals(after.high));
  console.log('Five isolated and five omitted effects plus custom selection passed');
  for(const [id,x,y] of lamps) {
    await page.mouse.click(clip.x+x,clip.y+y);
    assert.equal(await page.inputValue('#local'),id);
    await click('power'); assert(!(await capture()).equals(after.high)); await click('power');
  }
  await page.locator('#tint').fill('#37afff');
  const blue=await capture('blue'); assert(!blue.equals(after.high));
  await page.locator('#gain').press('End'); assert(!(await capture()).equals(blue));
  await click('dark'); assert(!(await capture('dark')).equals(blue));
  await click('reset'); assert((await capture()).equals(after.high));
  for(const name of ['rain','after','sun']) {
    await sky(name);
    assert(!(await capture(name)).equals(after.high));
  }
  await key('c'); assert((await capture('base-sun')).equals(sunny)); await key('c');
  await page.mouse.move(clip.x+500,clip.y+450);
  for(let i=0;i<9;i++) {
    await page.mouse.wheel(0,120);
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  }
  await compare('far-sun'); await sky('night'); await compare('far-night');
  await click('reset');
  console.log('Lamp picking, intensity, tint, blackout, four skies, sun reference and far views passed');
  const x=clip.x+690,y=clip.y+325;
  await page.mouse.move(x,y); await page.mouse.down();
  let first,last;
  // Pass the three CSS pixel drag threshold, then turn by .007 radians per pose.
  for(let i=0;i<8;i++) {
    await page.mouse.move(x-3-i,y);
    const photo=await compare('turn-'+i);
    if(i===0) first=photo;
    else assert(!photo.equals(last));
    last=photo;
    assert.equal(await frame(),'F72');
  }
  await page.mouse.move(x-3,y); assert((await capture()).equals(first),'return to same angle');
  await page.mouse.move(x-130,y+28); await page.mouse.up();
  await compare('orbit');
  await page.locator('#stops').getByRole('button',{name:'举灯挥剑',exact:true}).click();
  await compare('raised');
  await click('reset'); await click('play');
  await page.waitForFunction(()=>Number(document.querySelector('#time').value)>74);
  await click('play'); assert(!(await capture('playing')).equals(after.high));
  await click('free'); await page.keyboard.down('w');
  await page.waitForFunction(()=>document.querySelector('#free').ariaPressed==='true');
  await key('Space'); await page.keyboard.up('w'); await click('play');
  await compare('walk');
  await click('reset'); assert((await capture()).equals(after.high));
  const widths=[390,320];
  async function phone(width,name) {
    await page.setViewportSize({width,height:844});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow ${name} ${width}`);
    await view(name+'-'+width);
  }
  for(const width of widths) {
    await phone(width,'phone');
    await click('original'); await click('strokes'); await click('all');
  }
  console.log('Paired turns, repeat pose, sword, playback, walking and narrow viewports passed');
  for(const name of ['sun','night']) copyFileSync(join(out,'../seventh/base',name+'.png'),image('bridge-'+name));
  copyFileSync(join(import.meta.dirname,'compare.html'),join(out,'compare.html'));
  await page.setViewportSize({width:1496,height:940});
  await page.goto(file('compare.html'));
  const decode=()=>page.locator('img').evaluateAll(nodes=>Promise.all(nodes.map(i=>i.decode())));
  await decode(); await view('inspection');
  await click('water'); await click('sun'); await click('canopy'); await click('scale');
  await decode(); await view('inspection-scale');
  for(const width of widths) await phone(width,'inspection');
  assert.equal(errors.length,0);
  writeFileSync(join(out,'verification.json'),JSON.stringify({browser:browser.version(),frame:72,matchedTwelfth:sizes,
    effects,distinctHigh:seen.length,lamps:lamps.map(([id])=>id),weather:['sun','night','rain','after'],
    turns:8,returnToPose:true,widths,errors},null,2));
  console.log('Original bridge comparison ready',browser.version());
} finally { await browser.close(); }
