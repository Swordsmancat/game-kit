import assert from 'node:assert/strict';
import { copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { launch } from '../build.mjs';
import { out } from './build.mjs';

const sizes=['high','low','medium'];
const effects=['regions','edges','paths','detail','anchor'];
const lamps=[['pond-west',353,552],['pond-north',866,75],['pond-east',1112,174],['ranger',572,352]];
const crossing=[60,64,68,72,76];
const widths=[390,320];
const file=name=>pathToFileURL(join(out,name)).href;
const image=name=>join(out,name+'.png');
const viewer=process.argv[2]??file('index.html');
const desktop={width:1472,height:1050};
const browser=await chromium.launch(launch);
try {
  const page=await browser.newPage({viewport:desktop,deviceScaleFactor:1});
  page.setDefaultTimeout(10000);
  const errors=[];
  function fail(message) {
    if(errors.length) return;
    errors.push(`${page.url()} ${message}`);
    console.error(errors[0]);
    void page.close({reason:errors[0]});
  }
  page.on('pageerror',e=>fail(e.message));
  page.on('console',m=>{
    if(m.type()==='error'||/INVALID_|Shader Error|GL_ERROR|CONTEXT_LOST|OUT_OF_MEMORY|WebGL.*context lost/i.test(m.text())) fail(m.text());
  });
  const click=id=>page.locator('#'+id).click();
  const key=k=>page.keyboard.press(k);
  const frame=()=>page.textContent('#clock');
  const active=()=>page.locator('#resolution [aria-pressed=true]').getAttribute('id');
  const view=name=>page.screenshot({path:image(name),fullPage:true});
  const repaint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  const pressed=async id=>assert.equal(await page.getAttribute('#'+id,'aria-pressed'),'true',`Expected #${id} selected`);
  const same=(png,ref,label)=>assert(png.equals(ref),`${label} did not reproduce the reference image`);
  const changed=(png,ref,label)=>assert(!png.equals(ref),`${label} left the image unchanged`);
  async function sky(name) {
    await page.locator(`[data-sky=${name}]`).click();
    assert.equal(await page.getAttribute('[data-sky][aria-pressed=true]','data-sky'),name,'Weather selection');
  }
  async function selection(expected) {
    const ids=await page.locator('#editions [aria-pressed=true]').evaluateAll(nodes=>nodes.map(n=>n.id));
    assert.deepEqual(ids,expected,'Active fifteenth effects');
  }
  let clip;
  async function open(url) {
    await page.goto(url);
    assert.equal(await frame(),'F72',`Initial pose at ${url}`);
    const box=await page.locator('#pool').boundingBox();
    assert.deepEqual([box.width,box.height],[1440,810],`Stage at ${url}`);
    clip={...box,x:Math.round(box.x),y:Math.round(box.y)};
  }
  async function capture(name) {
    const png=await page.screenshot({path:name?image(name):undefined,clip});
    assert.deepEqual(errors,[]);
    return png;
  }
  async function pair(name) {
    const pose=await frame();
    await pressed('all');
    const next=await capture(name);
    await key('c'); await pressed('previous');
    const base=await capture('base-'+name);
    changed(next,base,`${name} fifteenth vs fourteenth`);
    await key('c'); await pressed('all');
    assert.equal(await frame(),pose,`Frame changed while switching at ${name}`);
    return {next,base};
  }
  async function references(edition) {
    await open(file(`../${edition}/index.html`));
    const refs={};
    for(const size of sizes) {
      await click(size);
      refs[size]=await capture();
    }
    await click('high'); await sky('sun');
    refs.sun=await capture();
    return refs;
  }
  const twelfth=await references('twelfth');
  const fourteenth=await references('fourteenth');
  await open(viewer);
  await pressed('all'); await selection(effects);
  await checkWidth('Desktop viewer'); await view('viewer');
  let night;
  for(const size of sizes) {
    assert.equal(await active(),size,'Resolution cycle');
    const hd=size==='high';
    const next=await capture(hd?'night':size);
    if(hd) night=next;
    await key('0'); await pressed('original');
    same(await capture(hd?'original-night':undefined),twelfth[size],`${size} F72 night #12`);
    await key('7'); await pressed('previous');
    same(await capture(hd?'base-night':undefined),fourteenth[size],`${size} F72 night #14`);
    changed(next,fourteenth[size],`${size} F72 night #15 vs #14`);
    await click('switch'); await pressed('all');
    same(await capture(),next,`${size} F72 night restore #15`);
    await key('r');
  }
  assert.equal(await active(),'high','Return to HD');
  console.log('F72 night matched independent twelfth and fourteenth viewers at all three densities');

  function distinct(seen,name,png) {
    for(const [other,ref] of seen) changed(png,ref,`${name} vs ${other}`);
    seen.set(name,png);
  }
  const seen=new Map([['#12',twelfth.high],['#14',fourteenth.high],['#15',night]]);
  for(const [i,id] of effects.entries()) {
    await key(String(i+1)); await selection([id]);
    const solo=await capture(id);
    await click('all'); await click(id); await selection(effects.filter(other=>other!==id));
    const omitted=await capture('without-'+id);
    if(id==='detail') {
      // At 99 px/m even the short quarter ticks have room. The distant
      // trial below must actually cull them at the same logical resolution.
      same(solo,fourteenth.high,'Preserve close detail on #14');
      same(omitted,night,'Preserve close detail on #15');
    } else {
      distinct(seen,id,solo);
      distinct(seen,'without-'+id,omitted);
    }
  }
  await click('previous'); await click('regions'); await click('edges');
  await selection(['regions','edges']);
  const custom=await capture('regions-edges');
  await key('c'); same(await capture(),fourteenth.high,'Custom selection to #14');
  await key('c'); await selection(['regions','edges']);
  same(await capture(),custom,'Restore regions and edges');
  await key('6'); same(await capture(),night,'Restore all five effects');
  console.log('Five solo effects, five omissions and custom selection passed');

  const lighting=new Map([['night',night]]);
  for(const [id,x,y] of lamps) {
    await page.mouse.click(clip.x+x,clip.y+y);
    assert.equal(await page.inputValue('#local'),id,`Pick lamp at ${x},${y}`);
    await click('power'); distinct(lighting,id+' off',await capture());
    await click('power'); same(await capture(),night,`Restore ${id}`);
  }
  await page.locator('#tint').fill('#37afff');
  distinct(lighting,'blue',await capture('blue'));
  await page.locator('#gain').press('End'); distinct(lighting,'gain',await capture());
  await click('dark'); await pressed('dark');
  distinct(lighting,'dark',await capture('dark'));
  await click('reset'); same(await capture(),night,'Reset lighting');
  for(const name of ['rain','after','sun']) {
    await sky(name); distinct(lighting,name,await capture(name));
  }
  await key('0'); same(await capture('original-sun'),twelfth.sun,'HD F72 sun #12');
  await key('7'); same(await capture('base-sun'),fourteenth.sun,'HD F72 sun #14');
  await key('6');
  await page.mouse.move(clip.x+500,clip.y+450);
  for(let i=0;i<9;i++) {
    await page.mouse.wheel(0,120); await repaint();
  }
  for(const name of ['sun','night']) {
    if(name==='night') await sky(name);
    const far=await pair('far-'+name);
    changed(far.next,lighting.get(name),`Zoom out in ${name}`);
    if(name==='night') {
      const levels=new Map([['#14 far',far.base],['#15 far',far.next]]);
      await key('4'); await selection(['detail']);
      distinct(levels,'far-detail',await capture('far-detail'));
      await click('all'); await click('detail');
      distinct(levels,'far-without-detail',await capture('far-without-detail'));
    }
    await key('0'); await pressed('original');
    changed(await capture('original-far-'+name),far.base,`Far ${name} #12 vs #14`);
    await key('6');
  }
  await click('reset');
  console.log('Lamp picking, power, intensity, tint, blackout, weather, independent sun references and far views passed');

  // The slider is stepped with real keyboard input. Reuse the existing F72 pair at the same pose.
  const slider=page.locator('#time');
  await slider.press('PageDown');
  let lastCross;
  for(const at of crossing) {
    const delta=at-Number(await slider.inputValue());
    for(let i=0;i<Math.abs(delta);i++) await slider.press(delta>0?'ArrowRight':'ArrowLeft');
    assert.equal(await frame(),`F${at}`,'Dial crossing frame');
    let pose;
    if(at===72) {
      for(const prefix of ['','base-']) copyFileSync(image(prefix+'night'),image(prefix+'cross-72'));
      pose={next:night,base:fourteenth.high};
    } else pose=await pair('cross-'+at);
    if(lastCross) {
      changed(pose.next,lastCross.next,`#15 crossing F${at}`);
      changed(pose.base,lastCross.base,`#14 crossing F${at}`);
    }
    lastCross=pose;
  }
  await click('reset');
  const x=clip.x+690,y=clip.y+325;
  await page.mouse.move(x,y); await page.mouse.down();
  let first,last;
  // Cross the drag threshold, then move one CSS pixel (.007 radians) at each step.
  for(let i=0;i<8;i++) {
    await page.mouse.move(x-3-i,y);
    const turn=await pair('turn-'+i);
    assert.equal(await frame(),'F72',`Turn ${i}`);
    if(i===0) first=turn;
    changed(turn.next,last?.next??night,`#15 turn ${i}`);
    changed(turn.base,last?.base??fourteenth.high,`#14 turn ${i}`);
    last=turn;
  }
  await page.mouse.move(x-3,y);
  same(await capture(),first.next,'Return to first turn #15');
  await key('c'); same(await capture(),first.base,'Return to first turn #14'); await key('c');
  await page.mouse.move(x-130,y+28); await page.mouse.up();
  changed((await pair('orbit')).next,first.next,'Orbit and tilt');
  await page.locator('#stops').getByRole('button',{name:'举灯挥剑',exact:true}).click();
  changed((await pair('raised')).next,night,'Sword pose');
  await click('reset'); await click('play');
  await page.waitForFunction(()=>Number(document.querySelector('#time').value)>74);
  if(await page.textContent('#play')==='暂停') await click('play');
  const playingFrame=await frame();
  const playing=await capture('playing');
  changed(playing,night,'Live playback');
  await click('free'); await pressed('free');
  await page.keyboard.down('w'); await repaint();
  await key('Space'); await repaint(); await page.keyboard.up('w'); await click('play');
  changed((await pair('walk')).next,playing,'Walk forward and strike');
  await click('reset'); same(await capture(),night,'Reset after walking');

  async function checkWidth(name) {
    const width=page.viewportSize().width;
    const content=await page.evaluate(()=>document.documentElement.scrollWidth);
    assert(content<=width,`${name} overflows at ${width}px (content ${content}px)`);
  }
  async function phone(width,name) {
    await page.setViewportSize({width,height:844});
    await checkWidth(name); await view(name+'-'+width);
  }
  for(const width of widths) {
    await phone(width,'phone');
    await click('original'); await click('previous'); await click('anchor'); await selection(['anchor']);
    await checkWidth('Custom selection'); await click('all');
  }
  console.log('Dial crossing, paired turns and return, orbit, sword pose, playback, walking and narrow viewer passed');

  await page.setViewportSize(desktop);
  const west=new URL(viewer);
  west.searchParams.set('west','1');
  await open(west.href); await sky('sun');
  assert.equal(await active(),'high','West diagnostic resolution');
  const westShots=new Map([['#14',fourteenth.sun],['#15',lighting.get('sun')]]);
  for(const [shortcut,id] of [['1','regions'],['2','edges'],['6','all']]) {
    await key(shortcut); await selection(id==='all'?effects:[id]);
    assert.equal(await frame(),'F72',`West ${id}`);
    distinct(westShots,'west-'+id,await capture('west-'+id));
  }

  for(const name of ['sun','night']) copyFileSync(join(out,'../seventh/base',name+'.png'),image('bridge-'+name));
  await page.setViewportSize({width:1496,height:940});
  await page.goto(file('compare.html'));
  async function inspect(region,weather,baseline='base') {
    await pressed(region); await pressed(weather); await pressed(baseline);
    const paths=await page.locator('#panels img').evaluateAll(async nodes=>{
      await Promise.all(nodes.map(img=>img.decode()));
      return nodes.map(img=>new URL(img.src).pathname.split('/').pop());
    });
    const name=(region==='scale'?'far-':'')+weather+'.png';
    const panels=[baseline+'-'+name,name,'bridge-'+weather+'.png'];
    assert.deepEqual(paths,panels.flatMap(path=>[path,path]),`Comparison scenes and crops for ${region}/${weather}/${baseline}`);
    await checkWidth(`Comparison ${region}/${weather}`);
  }
  await inspect('stone','sun'); await view('inspection');
  await click('lamp'); await inspect('lamp','sun');
  const crop=page.locator('.crop img').first();
  const unscaled=await crop.evaluate(img=>img.clientWidth);
  await click('zoom'); await pressed('zoom');
  assert.equal(await crop.evaluate(img=>img.clientWidth),2*unscaled,'Double magnification in lamp crop');
  await click('original'); await inspect('lamp','sun','original');
  await click('night'); await inspect('lamp','night','original');
  await click('zoom'); await click('base');
  await click('dial'); await inspect('dial','night');
  await click('scale'); await inspect('scale','night');
  await click('original'); await inspect('scale','night','original');
  await click('sun'); await inspect('scale','sun','original');
  await click('base'); await inspect('scale','sun'); await view('inspection-scale');
  await click('stone'); await inspect('stone','sun');
  for(const width of widths) await phone(width,'inspection');
  assert.deepEqual(errors,[]);
  writeFileSync(join(out,'verification.json'),JSON.stringify({browser:browser.version(),frame:72,
    matchedTwelfth:sizes,matchedFourteenth:sizes,matchedSun:['twelfth','fourteenth'],effects,distinctHigh:seen.size,
    lamps:lamps.map(([id])=>id),weather:['sun','night','rain','after'],farSteps:9,crossing,
    turns:8,returnToPose:true,playingFrame,freeWalk:true,widths,west:['regions','edges','all'],errors},null,2));
  console.log('West-only diagnostics and bridge comparison ready',browser.version());
} finally { await browser.close(); }
