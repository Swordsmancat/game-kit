import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, root } from '../../build.mjs';

const base=join(root,'test-results/pixel-environment');
const out=join(base,'thirteenth/pond');
const local=dir=>pathToFileURL(join(dir,'index.html')).href;
const browser=await chromium.launch(launch);
try {
  const page=await browser.newPage({viewport:{width:1472,height:1050},offline:!process.argv[2]});
  page.setDefaultTimeout(7000);
  const errors=[];
  function fail(e) {if(!errors.length) console.error(e); errors.push(e);}
  page.on('pageerror',e=>fail(e.message));
  page.on('console',m=>{if(m.type()==='error'||/INVALID_|Shader Error/.test(m.text())) fail(m.text());});
  const click=id=>page.locator('#'+id).click(), key=k=>page.keyboard.press(k);
  const capture=name=>page.screenshot({path:name?join(out,name+'.png'):undefined,clip});
  const sizes=['low','medium','high'];
  let clip;
  async function open(url) {
    await page.goto(url);
    await page.locator('#pool canvas:visible').first().waitFor();
    assert.equal(errors.length,0);
    const box=await page.locator('#pool').boundingBox();
    assert.deepEqual([box.width,box.height],[1440,810]);
    clip={...box,x:Math.round(box.x),y:Math.round(box.y)};
  }
  await open(local(join(base,'twelfth')));
  const reference=[];
  for(const id of sizes) {await click(id);reference.push(await capture());}
  await open(process.argv[2]??local(out));
  await page.screenshot({path:join(out,'viewer.png'),fullPage:true});
  const full=await capture('canal');
  for(const [i,id] of sizes.entries()) {
    const after=await capture(i?id:undefined);
    await key('c');
    assert((await capture(i?undefined:'twelve')).equals(reference[i]),id+' must match independent twelfth');
    await click('lamps');
    const lighting=await capture(i?undefined:'lamps');
    assert(!lighting.equals(reference[i])&&!lighting.equals(after));
    await key('c'); await key('c'); assert((await capture()).equals(lighting));
    await key('3');assert((await capture()).equals(after));
    await key('r');
  }
  assert((await capture()).equals(full));
  for(const [id,x,y] of [['pond-west',353,552],['pond-north',866,75],['pond-east',1112,174],['ranger',572,352]]) {
    await page.mouse.click(clip.x+x,clip.y+y);
    assert.equal(await page.inputValue('#local'),id);
    await click('power');assert(!(await capture(id+'-off')).equals(full));
    await click('power');assert((await capture()).equals(full));
  }
  await page.locator('#tint').fill('#37afff');
  const blue=await capture('blue');assert(!blue.equals(full));
  await page.locator('#gain').press('End');assert(!(await capture()).equals(blue));
  await click('dark');assert(!(await capture('dark')).equals(full));
  await click('reset');
  for(const sky of ['sun','rain','after','night']) {
    await page.locator(`[data-sky=${sky}]`).click();
    assert.equal((await capture(sky)).equals(full),sky==='night');
  }
  await page.mouse.move(clip.x+840,clip.y+320);await page.mouse.down();
  for(let i=1;i<=6;i++) {
    await page.mouse.move(clip.x+840-i*25,clip.y+320+i*5);
    const image=await capture(`turn-${i}`);
    assert(!image.equals(full));
    await key('c');assert(!(await capture(`turn-${i}-old`)).equals(image));await key('c');
  }
  await page.mouse.up();
  await click('reset');assert((await capture()).equals(full));
  await page.locator('#stops').getByRole('button',{name:'举灯挥剑'}).click();
  assert(!(await capture('raised')).equals(full));
  await click('reset');await click('play');
  await page.waitForFunction(()=>Number(document.querySelector('#time').value)>74);
  await click('free');await page.keyboard.down('w');
  await page.waitForFunction(()=>document.querySelector('#free').ariaPressed==='true');
  await key('Space');await page.keyboard.up('w');await click('free');
  await click('reset');assert((await capture()).equals(full));
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:join(out,'phone.png'),fullPage:true});
  await page.getByRole('link',{name:'看桥头岸灯'}).click();
  await page.locator('#port canvas').waitFor();
  await page.getByRole('link',{name:'看森林池塘'}).click();
  await page.locator('#pool canvas').waitFor();
  assert.equal(errors.length,0);
  console.log('Twelfth matched at all densities, pond styles, lamp edits, weather, turns, playback, walk controls and navigation passed',browser.version());
} finally { await browser.close(); }
