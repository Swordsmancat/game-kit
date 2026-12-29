// Exercise the same file:// entry and controls as the downloadable folio, not an injected API.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { root, launch } from '../build.mjs';

const out = join(root,'test-results/moon-sun-third');
const proof = join(out,'proof');
mkdirSync(proof,{recursive:true});
const file = pathToFileURL(join(out,'index.html')).href;
const browser = await chromium.launch(launch);
const desktop = {width:1220,height:930};
const phone = {width:390,height:844};
const page = await browser.newPage({viewport:desktop, deviceScaleFactor:1});
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', error=>errors.push(error.message));
page.on('console', msg=>{ if(msg.type()==='error' || /Shader Error|GL_INVALID/.test(msg.text())) errors.push(msg.text()); });
page.on('requestfailed', req=>{ if(req.failure()?.errorText!=='net::ERR_ABORTED') errors.push(req.url()); });
const click = id => page.locator('#'+id).click();
const option = (name,value) => page.click(`[data-${name}="${value}"]`);
const snapshot = name=>page.screenshot({path:join(proof,name+'.png'),fullPage:true});
// Fractional line heights above the stage must not add a row to a native PNG.
async function picture(id,name) {
  const {x,y,width,height}=await page.locator('#'+id).boundingBox();
  return page.screenshot({clip:{x:Math.round(x),y:Math.round(y),width,height},
    ...(name ? {path:join(proof,name+'.png')} : {})});
}
const street = () => page.evaluate(async()=>{
  await Promise.all([...document.querySelectorAll('#art img')].filter(img=>img.src).map(img=>img.decode()));
  return document.querySelector('#streetPic').naturalWidth;
});
const ready = () => page.waitForFunction(()=>{
  const scene = document.querySelector('#live canvas');
  return scene && scene.width===Math.round(scene.getBoundingClientRect().width) && scene.width>0;
});
const fits = async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
async function go(id) {
  await page.click(`nav a[href="#${id}"]`);
  await page.waitForSelector(`#${id}:visible`);
  assert.equal(await page.locator('nav [aria-current]').getAttribute('href'),'#'+id);
}
async function drag(id, source, target) {
  const rect=await page.locator('#'+id).boundingBox();
  await page.mouse.move(rect.x+rect.width*source,rect.y+rect.height*.54);
  await page.mouse.down();
  await page.mouse.move(rect.x+rect.width*target,rect.y+rect.height*.54,{steps:5});
  await page.mouse.up();
}
const frames = async n=>page.evaluate(async n=>{while(n-->0) await new Promise(requestAnimationFrame);},n);
const report = {browser:browser.version(),errors,stills:[],street:[]};
try {
  await page.goto(file);
  await street();await snapshot('street');
  await option('bay',2);await street();assert.equal(await page.getAttribute('#raw','href'),'street/windows-5-16.png');
  for (const ppm of [16,24]) {
    await option('ppm',ppm);
    for (const key of ['day','dusk','closed','open','pane','diff']) {
      await option('state',key);
      assert.equal(await street(),44*ppm);
      assert.equal(await page.getAttribute('#raw','href'),`street/${key}-${ppm}.png`);
      if(key==='diff') assert(await page.isVisible('#marks'));
      report.street.push(`${key}-${ppm}`);
    }
  }
  for (const ppm of [16,24]) {
    await option('ppm',ppm);await option('state','open');
    let off=0;
    for (const bay of [1,2,1,4,1,2,1,4]) {
      await option('bay',bay);off^=bay;await street();
      const path = `street/${off ? 'windows-'+off : 'open'}-${ppm}.png`;
      assert.equal(await page.getAttribute('#streetPic','src'),path);
      assert.equal(await page.getAttribute('#raw','href'),path);
      for(const bit of [1,2,4]) assert.equal(await page.getAttribute(`[data-bay="${bit}"]`,'aria-pressed'),String(!(off & bit)));
    }
  }
  await option('state','diff');
  await click('receivers');await street();assert(await page.isVisible('#legend'));
  await click('fit');assert.equal((await page.locator('#art').boundingBox()).width,1056);
  await snapshot('porch');await click('fit');await click('receivers');
  await option('state','pane'); await street();
  await click('detail'); await click('compare');
  await drag('art',.36,.64);
  assert.equal(await page.inputValue('#art .wipe'),'64');
  await snapshot('street-detail');
  await click('compare');
  const crop=await picture('art');
  await drag('art',.4,.6);
  assert(!crop.equals(await picture('art')));
  await click('detail');await option('ppm',16);await option('state','open');await street();await click('fit');
  assert.equal((await page.locator('#art').boundingBox()).width,704);
  await picture('art','open-16');await click('fit');
  await page.setViewportSize(phone);await fits();await snapshot('street-phone');
  await go('woods');await ready();await fits();await snapshot('woods-phone');
  await page.setViewportSize(desktop);await ready();
  await page.waitForFunction(()=>document.querySelector('#live canvas').width===960);
  const stops=await page.locator('#cues button').evaluateAll(list=>list.map(b=>Number(b.dataset.frame)));
  for(const sky of ['day','night']) {
    await option('sky',sky);
    for(const view of ['base','clear']) {
      await option('view',view);
      for(const frame of stops) {
        await option('frame',frame);
        const name=`${sky}-${view}-${frame}`;
        assert.equal(await page.inputValue('#track'),String(frame));
        await picture('forest',name);
        report.stills.push(name);
      }
    }
  }
  await click('home');
  const initial=await picture('forest');
  await snapshot('woods');
  await option('view','split');await drag('forest',.5,.33);
  assert.equal(await page.inputValue('#forest .wipe'),'33');
  await snapshot('split');
  await option('view','clear');
  await drag('forest',.25,.4);
  assert(!initial.equals(await picture('forest')));
  await page.mouse.wheel(0,-100);
  await click('home');assert(initial.equals(await picture('forest')));
  await click('free');assert(await page.isDisabled('[data-view=split]'));
  await page.keyboard.down('w');await frames(10);await page.keyboard.up('w');
  await click('strike');await frames(5);
  await snapshot('free');
  assert(!initial.equals(await picture('forest')));
  await option('view','base');await option('sky','night');await option('sky','day');await option('view','clear');
  await page.keyboard.press('Escape');assert(initial.equals(await picture('forest')));
  await click('home');await click('play');
  assert(Number(await page.inputValue('#track')) < 46);
  await page.waitForFunction(()=>Number(document.querySelector('#track').value)>3);
  await click('play');const paused=await page.inputValue('#track');
  await frames(4);assert.equal(await page.inputValue('#track'),paused);
  await click('play');await page.waitForFunction(()=>document.querySelector('#track').value==='143');
  await page.locator('#track').press('Home');assert.equal(await page.inputValue('#track'),'0');
  await go('street');await street();await go('woods');await ready();
  await page.setViewportSize(phone);await ready();await click('free');await fits();
  const forward = page.locator('[data-key=KeyW]');
  await forward.hover();await page.mouse.down();await frames(7);await page.mouse.up();await click('strike');await snapshot('free-phone');
  await click('free');await go('street');await fits();
  assert.deepEqual(errors,[]);
  console.log(`Offline review: ${report.street.length} street views, all 8 lighting combinations at 2 densities, ${report.stills.length} live stills, wipe, zoom, route, movement, strike, restore, playback, narrow and desktop passed.`);
} finally {
  writeFileSync(join(proof,'review.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
