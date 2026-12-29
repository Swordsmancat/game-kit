// Exercise only public inputs. Read canvas pixels and observations after compositing.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFileSync, mkdirSync } from 'node:fs';
import { launch,root } from '../build.mjs';
const motion=process.argv.includes('--motion');
const out=join(root,motion?'test-results/moon-sun-motion':'test-results/moon-sun-stroll');
const url=pathToFileURL(join(out,'index.html')).href+(motion?'?play':'');
const proof=join(out,'proof');mkdirSync(proof,{recursive:true});
const browser=await chromium.launch(launch);
const report={browser:browser.version(),errors:[],states:{},inputs:[]};
function observe(page) {
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())) report.errors.push(r.url());});
}
const page=await browser.newPage({viewport:{width:1366,height:920}});observe(page);
const wait=selector=>page.waitForSelector('#scene'+selector);
const state=()=>page.locator('#scene').evaluate(c=>({...c.dataset}));
const key=async code=>{report.inputs.push(code);await page.keyboard.press(code);};
const shot=async name=>{
  report.states[name]=await state();
  await page.screenshot({path:join(proof,name+'.png')});
};
async function tap(x,y) {
  report.inputs.push([x,y]);
  const {left,top,w,h,cam}=await page.locator('canvas').evaluate(c=>{
    const r=c.getBoundingClientRect();return {left:r.x,top:r.y,w:r.width,h:r.height,cam:c.dataset.camera.split(',').map(Number)};
  });
  await page.mouse.click(left+(x-cam[0])*w/cam[2],top+(y-cam[1])*h/cam[3]);
}
const delayFrames=n=>page.evaluate(async n=>{while(n--) await new Promise(requestAnimationFrame);},n);
const pixels=(x,y,w,h)=>page.locator('canvas').evaluate((c,b)=>Array.from(c.getContext('2d').getImageData(...b).data),[x,y,w,h]);
const changes=(a,b)=>a.reduce((sum,ch,i)=>sum+Number(ch!==b[i]),0);
try {
  await page.goto(url);await wait('[data-room=court]');await shot('start');
  const still=await pixels(406,191,57,36),surface=await pixels(419,551,200,38);
  await delayFrames(14);
  report.waterChanges=changes(surface,await pixels(419,551,200,38));assert(report.waterChanges>500);
  report.skyChanges=changes(still,await pixels(406,191,57,36));assert(report.skyChanges>0);
  await key('m');assert.equal(await page.getAttribute('#sound','aria-pressed'),'true');
  await page.keyboard.down('Shift');await page.keyboard.down('ArrowUp');
  await page.waitForFunction(()=>+document.querySelector('canvas').dataset.y<443);
  await page.keyboard.up('ArrowUp');await page.keyboard.up('Shift');await wait('[data-motion=idle]');
  assert.equal((await state()).direction,'4');await key('r');
  await tap(733,558);await wait('[data-motion=watch]');await key('3');await wait('[data-camera$=",352,240"]');
  await delayFrames(28);await shot('shore');assert(+report.states.shore.reflected>200);
  await key('e');await wait('[data-motion=idle]');await key('2');await wait('[data-camera$=",528,360"]');
  const prior=(await state()).camera;await tap(822,381);await wait('[data-off="2"]');await delayFrames(15);
  const shade=+(await state()).light;assert.notEqual((await state()).camera,prior);await shot('lantern-off');
  await key('e');await wait('[data-off="0"]');assert(+(await state()).light>shade);await shot('lantern-on');
  await key('1');await wait('[data-camera="0,0,1056,720"]');
  await tap(859,245);await wait('[data-motion=sit]');await key('3');await wait('[data-camera$=",352,240"]');
  await shot('bench');assert.equal(report.states.bench.dry,'true');assert(+report.states.bench.hidden<210);
  await key('e');await wait('[data-motion=idle]');await key('1');await wait('[data-camera="0,0,1056,720"]');
  await key('c');await page.waitForSelector('#solid:visible');await shot('collision');
  await key('c');await key('o');await page.waitForSelector('#layers:visible');await shot('overlap');
  await key('o');await key('r');await tap(823,501);await wait('[data-motion=watch]');
  assert.equal((await state()).off,'0');
  // Pass down the same visual column as the lamp, first in front, then behind it.
  await key('e');await wait('[data-motion=idle]');await shot('front');
  await tap(802,418);await wait('[data-motion=walk]');await wait('[data-motion=idle]');
  await page.keyboard.down('d');await page.waitForFunction(()=>+document.querySelector('canvas').dataset.x>=819);
  await page.keyboard.up('d');await wait('[data-motion=idle]');await shot('post');
  assert(+report.states.post.hidden>+report.states.front.hidden+50);
  await key('r');await tap(600,408);await wait('[data-height="0.48"],canvas[data-height="0.64"],canvas[data-height="0.80"]');
  await wait('[data-door="1.00"]');await shot('portal');
  await wait('[data-room=chapel][data-motion=idle]');await shot('chapel');
  await tap(384,181);await wait('[data-rings="1"]');await shot('bell');
  await tap(223,260);await wait('[data-motion=walk]');await wait('[data-motion=idle]');await shot('pew');assert(+report.states.pew.hidden>0);
  await tap(384,469);await wait('[data-room=court][data-motion=idle]');await delayFrames(19);await shot('returned');
  assert.equal(report.states.returned.action,'enter');assert.equal(report.states.returned.height,'0.80');
  await key('m');await key('r');
  for(const sky of ['sun','rain','after','night']){
    await page.click(`[data-sky=${sky}]`);await wait(`[data-sky=${sky}]`);await shot(sky);
    assert.equal(report.states[sky].x,'736.00');assert.equal(report.states[sky].dry,String(['sun','after'].includes(sky)));
    if(sky==='sun'){
      const roof=await pixels(406,191,57,36);await delayFrames(13);
      assert.equal(changes(roof,await pixels(406,191,57,36)),0);
    }
  }
  await key('h');assert(!await page.locator('header').isVisible());await key('Escape');assert(await page.locator('header').isVisible());
  const phone=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});observe(phone);
  await phone.goto(url);await phone.waitForSelector('canvas[data-room]');
  await phone.tap('[data-zoom="1"]');await phone.waitForSelector('canvas[data-camera="0,0,1056,720"]');
  const box=await phone.locator('canvas').boundingBox();await phone.touchscreen.tap(box.x+.695*box.width,box.y+.79*box.height);
  await phone.waitForSelector('canvas[data-motion=watch]');await phone.screenshot({path:join(proof,'touch.png')});
  await phone.tap('#action');await phone.waitForSelector('canvas[data-motion=idle]');
  for(const [width,height] of [[390,844],[390,225],[844,390]]){
    await phone.setViewportSize({width,height});
    assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight),`${width}x${height}`);
  }
  assert.deepEqual(report.errors,[]);console.log('Edge',report.browser,'verified',Object.keys(report.states).join(', '),'and touch inputs');
} finally {
  writeFileSync(join(proof,'check.json'),JSON.stringify(report,null,2));await browser.close();
}
