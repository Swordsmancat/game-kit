import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { launch } from '../build.mjs';
import { out } from './build.mjs';

const browser=await chromium.launch(launch);
try {
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',m=>{
    if (m.type()==='error' || /INVALID_|Shader Error|GL_ERROR|CONTEXT_LOST|WebGL:.*error/i.test(m.text())) errors.push(m.text());
  });
  page.setDefaultTimeout(10000);
  await page.goto(process.argv[2]??pathToFileURL(join(out,'index.html')).href);
  assert.deepEqual(errors,[]);
  await page.locator('#port canvas').waitFor();
  const click=id=>page.locator('#'+id).click();
  async function photo(name,clip) {
    // Image decode and both WebGL canvases can reach the compositor separately.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    return page.screenshot({path:name?join(out,name+'.png'):undefined,clip,fullPage:!clip});
  }
  const ready=()=>page.locator('#reference').evaluate(img=>img.decode());
  async function layout(width,scale) {
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow at ${width}`);
    const boxes=await page.locator('#reference, #stock canvas, #port canvas').evaluateAll(nodes=>nodes.map(node=>{
      const {x,y,width,height}=node.getBoundingClientRect();
      return {x,y,width,height};
    }));
    assert.equal(boxes.length,3);
    for (const box of boxes) {
      assert.deepEqual([box.width,box.height],[boxes[0].width,boxes[0].height]);
      if (scale) assert.deepEqual([box.width,box.height,box.y],[144*scale,175*scale,boxes[0].y]);
    }
    return boxes;
  }
  await ready();
  const boxes=await layout(1440,3);
  const [a,b,c]=boxes;
  assert(boxes.every(box=>Number.isInteger(box.x)&&Number.isInteger(box.y)));
  const triptych={...a,width:c.x+c.width-a.x};
  const pair={...b,width:c.x+c.width-b.x};
  const frames=async name=>{
    const images=[];
    for (const [i,letter] of ['a','b','c'].entries()) images.push(await photo(name&&`${letter}-${name}`,boxes[i]));
    return images;
  };
  assert.equal(await page.getAttribute('#power','aria-pressed'),'true');
  await photo('viewer');
  const on=await photo('on',triptych);
  const lit=await frames('on');
  await click('power'); await ready();
  await photo('off',triptych);
  const dark=await frames('off');
  for (const [i,image] of lit.entries()) assert(!image.equals(dark[i]),`lamp unchanged in ${'ABC'[i]}`);
  await page.keyboard.press('l'); await ready();
  assert((await photo(null,triptych)).equals(on));

  // One sixth of a panel is the same 15° turn as one button press.
  const x=b.x+b.width/2, y=b.y+250;
  await page.mouse.move(x,y); await page.mouse.down();
  await page.mouse.move(x-b.width/6,y,{steps:4}); await page.mouse.up();
  const drag=await photo('drag',triptych);
  const turned=await frames();
  assert(turned[0].equals(lit[0]) && !turned[1].equals(lit[1]) && !turned[2].equals(lit[2]));
  await click('left'); assert((await photo(null,triptych)).equals(on));
  await click('right'); assert((await photo(null,triptych)).equals(drag));
  await click('reset'); await ready();
  assert((await photo('reset',triptych)).equals(on));
  for (let i=1;i<=8;i++) {
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.textContent('#degrees'),`+${i}.0°`);
    await photo(`turn-0${i}`,pair);
  }
  await click('power');
  await click('orbit');
  await page.waitForFunction(()=>document.querySelector('#degrees').textContent!=='+8.0°');
  await page.keyboard.press('r'); await ready();
  assert.equal(await page.getAttribute('#orbit','aria-pressed'),'false');
  assert((await photo(null,triptych)).equals(on));
  for (const width of [1000,390,320]) {
    await page.setViewportSize({width,height:844});
    await layout(width,width===1000?2:undefined);
    await photo(`viewer-${width}`);
  }
  const glErrors=await page.locator('.live canvas').evaluateAll(canvases=>canvases.map(canvas=>{
    return canvas.getContext('webgl2')?.getError();
  }));
  assert.deepEqual(glErrors,[0,0]);
  assert.deepEqual(errors,[]);
  console.log('Lamp, synchronized turns, reset, orbit and layouts passed',browser.version(),out);
} finally {
  await browser.close();
}
