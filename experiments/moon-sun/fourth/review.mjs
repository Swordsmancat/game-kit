// Use only the gallery's own user controls. Capture the displayed logical picture and both sides of the wipe.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { launch, root } from '../build.mjs';

const waters=process.argv.includes('--waters'), prior=process.argv.includes('--bridge-check');
const transfer=join(root,'test-results/moon-sun-waters');
const out=waters?transfer:prior?join(transfer,'proof/bridge'):join(root,'test-results/moon-sun-ripples');
const proof=join(out,'proof');
const plate=waters?'court':'canal', live=waters?'pond':'river';
const compared=waters?'low':'first';
mkdirSync(proof,{recursive:true});
const browser=await chromium.launch(launch);
const desktop={width:1240,height:1020}, phone={width:390,height:844};
const page=await browser.newPage({viewport:desktop,deviceScaleFactor:1});
page.setDefaultTimeout(12000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'||/INVALID_|Shader Error/.test(m.text()))errors.push(m.text());});
page.on('requestfailed',req=>{if(req.failure()?.errorText!=='net::ERR_ABORTED')errors.push(req.url());});
const click=id=>page.click('#'+id);
const pick=(name,value)=>page.click(`[data-${name}="${value}"]`);
const screenshot=name=>page.screenshot({path:join(proof,name+'.png'),fullPage:true});
const fitted=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
const decode=()=>page.evaluate(async()=>{
  const img=document.querySelector('#now');
  await img.decode();
  if(document.querySelector('#photo').classList.contains('split')) await document.querySelector('#reference').decode();
  return [img.naturalWidth,img.naturalHeight];
});
const ready=()=>page.waitForFunction(()=>{
  const canvas=document.querySelector('#world canvas');
  return canvas && canvas.width===960 && canvas.height===540 && !document.querySelector('#error').textContent;
});
async function snap(id,name) {
  const box=await page.locator('#'+id).boundingBox();
  const clip={...box,x:Math.round(box.x),y:Math.round(box.y)};
  return page.screenshot({clip,...(name?{path:join(proof,name+'.png')}:{})});
}
async function go(id) {
  const hash='#'+(id==='canal'?plate:live);
  await page.click(`nav [href="${hash}"]`);
  await page.waitForSelector(`#${id}:visible`);
  assert.equal(await page.getAttribute('nav [aria-current]','href'),hash);
}
async function drag(id,from,to) {
  const {x,y,width,height}=await page.locator('#'+id).boundingBox();
  await page.mouse.move(x+width*from,y+.53*height);
  await page.mouse.down();await page.mouse.move(x+width*to,y+.53*height,{steps:6});await page.mouse.up();
}
const paintFrames=n=>page.evaluate(async n=>{while(n-->0)await new Promise(requestAnimationFrame);},n);
const report={browser:browser.version(),errors,plates:[],stills:[],omit:[],animated:[]};
const weather=['sun','rain','after','night'];
try {
  await page.goto(pathToFileURL(join(out,'index.html')).href);
  await decode();await screenshot('gallery');
  assert.equal(await page.inputValue('#before'),waters?'':'first');
  await pick('spot',waters?'lamp':'quay');await screenshot('lamp-detail');await pick('spot','all');
  if(!waters) await click('compare');
  assert.equal(await page.inputValue('#before'),'');
  await click('size');
  for(const ppm of [16,24]) {
    await pick('ppm',ppm);
    for(const state of weather) {
      await pick('weather',state);
      assert.deepEqual(await decode(),[44*ppm,30*ppm]);
      assert.equal(await page.getAttribute('#source','href'),`${plate}/${state}-${ppm}.png`);
      const name=`${state}-${ppm}`;
      await snap('photo',name);report.plates.push(name);
      if(waters) {
        assert.equal(await page.getAttribute('#originalPlate','href'),`bridge/${name}.png`);
        if(state!=='night') continue;
        const original=await snap('photo');
        await click('move');await decode();
        assert.equal(await page.getAttribute('#source','href'),`court/moved-${ppm}.png`);
        assert(!original.equals(await snap('photo',`moved-${ppm}`)));
        report.plates.push(`moved-${ppm}`);
        await click('move');await decode();assert(original.equals(await snap('photo')));
      }
      const left=waters?`moved-${ppm}`:`first-${name}`;
      await click('compare');await decode();
      assert.equal(await page.getAttribute('#leftSource','href'),`${plate}/${left}.png`);
      await drag('photo',.3,.68);await snap('photo',`compare-${left}`);
      await click('compare');
    }
    await click('mask');await decode();assert(await page.isVisible('#legend'));
    await snap('photo',`mask-${ppm}`);report.plates.push(`mask-${ppm}`);await click('mask');
    const third=waters?'clear':'flat';
    for(const state of ['unlit','dry',third,'sun','after','rain']) {
      await page.selectOption('#before',state);await decode();
      assert.equal(await page.getAttribute('#leftSource','href'),`${plate}/${state}-${ppm}.png`);
      if(state==='dry'||state==='unlit'||state===third) {
        await drag('photo',.25,.68);
        assert.equal(await page.inputValue('#photo .wipe'),'68');
        await snap('photo',`compare-${state}-${ppm}`);
      }
    }
    await page.selectOption('#before','');
  }
  await click('size');
  const detail=[];
  for(const spot of waters?['window','stone','eaves','lamp']:['bridge','porch','glints','quay']) {
    await pick('spot',spot);
    const crop=await snap('photo',spot);
    assert(detail.every(prev=>!prev.equals(crop)));
    detail.push(crop);
  }
  await drag('photo',.25,.54);assert(!detail.at(-1).equals(await snap('photo')));
  await pick('spot','all');
  if(waters) {
    await pick('weather','sun');await click('compare');await decode();
    assert.equal(await page.getAttribute('#source','href'),'court/night-24.png');
    await pick('weather','after');await decode();assert.equal(await page.inputValue('#before'),'');
    await click('move');await decode();await pick('weather','rain');await decode();
    assert.equal(await page.getAttribute('#move','aria-pressed'),'false');
  }
  await page.selectOption('#before',waters?'moved':'unlit');await decode();await screenshot('night-split');
  await page.setViewportSize(phone);await fitted();await screenshot('canal-phone');
  await go('river');await page.waitForSelector('#world canvas:visible');await fitted();await screenshot('river-phone');
  if(waters) await click('compare');
  await page.setViewportSize(desktop);await ready();await screenshot('live');
  assert.equal(await page.inputValue('#omit'),compared);
  const fixed=await snap('pool');
  await click('watch');await paintFrames(9);
  const flowing=await snap('pool','watch');
  assert(!fixed.equals(flowing));await paintFrames(9);assert(!flowing.equals(await snap('pool')));
  assert.equal(await page.inputValue('#time'),'72');assert(await page.isHidden('#still'));
  await click('watch');assert(fixed.equals(await snap('pool')));
  await page.locator('#turn').press('End');assert(!fixed.equals(await snap('pool','half-turn')));
  await pick('frame',72);assert(fixed.equals(await snap('pool')));
  await click('compare');assert.equal(await page.inputValue('#omit'),'');
  const cues=await page.locator('#stops button').evaluateAll(list=>list.map(b=>Number(b.dataset.frame)));
  assert(cues.includes(0) && cues.includes(143));
  for(const state of weather) {
    await pick('weather',state);
    assert.equal(await page.getAttribute('#film','href'),`${live}/${state}.webm`);
    assert.equal(await page.getAttribute('#pair','href'),`${live}/${state}-pair.webm`);
    if(waters) {
      assert.equal(await page.getAttribute('#originalLive','href'),`bridge/${state}-72.png`);
      assert.equal(await page.isDisabled('#wet'),state==='sun');
    }
    for(const frame of cues) {
      await pick('frame',frame);
      const name=`${state}-${frame}`;
      assert.equal(await page.getAttribute('#still','href'),`${live}/${name}.png`);
      assert.equal(await page.inputValue('#time'),String(frame));
      const full=await snap('pool',name);report.stills.push(name);
      if(waters) {
        await click('low');
        assert.equal(await page.getAttribute('#still','href'),`pond/low-${name}.png`);
        await snap('pool','low-'+name);report.stills.push('low-'+name);
        await click('low');assert(full.equals(await snap('pool')),`Water level changed pose on return: ${name}`);
      }
      if(frame===72 || frame===98) {
        await click('compare');await drag('pool',.21,.62);
        await snap('pool',`compare-${live}-${name}`);
        await click('compare');
      }
    }
  }
  await click('reset');
  const ref=await snap('pool');
  for(const layer of ['lamps','wet','reflections']) {
    await click(layer);
    assert(!ref.equals(await snap('pool',`off-${layer}`)),`${layer} had no visible effect`);
    assert(await page.isHidden('#still'));
    await click(layer);
    assert(ref.equals(await snap('pool')),`${layer} restoration drifted`);
    await page.selectOption('#omit',layer);
    await drag('pool',.29,.62);
    assert.equal(await page.inputValue('#pool .wipe'),'62');
    await snap('pool',`compare-${layer}`);report.omit.push(layer);
    await page.selectOption('#omit','');
    assert(ref.equals(await snap('pool')),`${layer} split disturbed pose`);
  }
  await page.selectOption('#omit','sun');await screenshot('live-split');
  const waiting=page.waitForEvent('download');await click('saveFrame');
  const saved=await waiting;assert.equal(saved.suggestedFilename(),waters?'pond-night-f72.png':'bridge-night-f72.png');
  await saved.saveAs(join(proof,'export.png'));
  await page.selectOption('#omit','');await drag('pool',.2,.5);
  const rotated=await snap('pool','orbited');assert(!ref.equals(rotated));
  await page.mouse.wheel(0,-140);await paintFrames(3);assert(!rotated.equals(await snap('pool')));
  await click('reset');assert(ref.equals(await snap('pool')));
  await click('free');await page.keyboard.down('w');await paintFrames(9);await page.keyboard.up('w');
  await page.keyboard.press('Space');await paintFrames(5);await screenshot('strike');
  assert(!ref.equals(await snap('pool')));await page.keyboard.press('Escape');assert(ref.equals(await snap('pool')));
  await click('compare');assert.equal(await page.inputValue('#omit'),compared);
  await pick('frame',72);await click('watch');await click('play');
  assert.equal(await page.getAttribute('#watch','aria-pressed'),'false');
  await page.waitForFunction(()=>Number(document.querySelector('#time').value)>76);
  await click('play');const paused=await page.inputValue('#time');await paintFrames(4);assert.equal(await page.inputValue('#time'),paused);
  await click('play');await page.waitForFunction(()=>document.querySelector('#time').value==='143');
  assert.equal(await page.inputValue('#omit'),compared);
  await click('compare');
  for(const state of weather) {
    await pick('weather',state);await pick('frame',0);await click('play');
    await page.waitForFunction(()=>Number(document.querySelector('#time').value)>24);
    const a=await snap('pool');await paintFrames(5);const b=await snap('pool');
    assert(!a.equals(b));await click('play');report.animated.push(state);
  }
  await page.setViewportSize(phone);await click('free');await fitted();
  const btn=page.locator('[data-key=KeyA]');await btn.hover();await page.mouse.down();await paintFrames(5);await page.mouse.up();
  await click('strike');await screenshot('walking-phone');await go('canal');await decode();await go('river');
  await click('free');await click('reset');await fitted();await go('canal');await decode();await fitted();
  if(waters) {
    await page.setViewportSize(desktop);await go('river');await ready();
    await pick('weather','night');await pick('frame',98);await click('low');await click('watch');await paintFrames(8);
    await page.selectOption('#omit','low');
    assert.equal(await page.getAttribute('#low','aria-pressed'),'false');
    await click('watch');assert.equal(await page.inputValue('#time'),'98');
    await click('compare');await click('low');await click('free');
    await page.keyboard.down('d');await paintFrames(8);await page.keyboard.up('d');
    await page.keyboard.press('Escape');assert.equal(await page.getAttribute('#low','aria-pressed'),'true');
    await snap('pool','low-return');
    await click('reset');
    for(const id of ['film','pair']) {
      await click(id);
      await page.waitForSelector('video');
      await page.waitForFunction(()=>document.querySelector('video').currentTime>.15);
      const movie=await page.locator('video').evaluate(v=>({width:v.videoWidth,height:v.videoHeight,speed:v.playbackRate,seconds:v.duration}));
      assert.deepEqual([movie.width,movie.height,movie.speed],[960,id==='film'?540:270,1]);
      assert(Math.abs(movie.seconds-6)<.05);report[id]=movie;
      await page.waitForFunction(()=>document.querySelector('video').currentTime>3.93);
      await screenshot('playing-'+id);
      await page.goBack();await ready();
    }
  }
  assert.deepEqual(errors,[]);
  console.log('Offline gallery:',plate,live,report.plates.length,'stills,',report.stills.length,'live cues, splits, switches, orbit, playback, route return, walking, strike and 390 px controls passed.');
} finally {
  writeFileSync(join(proof,'review.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
