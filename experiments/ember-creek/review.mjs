import { chromium } from '@playwright/test';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const out=resolve(import.meta.dirname,'../../test-results/ember-creek');
const browser=await chromium.launch({channel:process.env.E2E_CHANNEL??'msedge'});
try {
  const page=await browser.newPage({viewport:{width:1600,height:900}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  page.on('console',msg=>{if(msg.type()==='error') {errors.push(msg.text()); console.error(msg.text());}});
  const url=pathToFileURL(join(out,'index.html'));
  url.search='review&still&view=1';
  await page.goto(url.href);
  await page.waitForSelector('canvas[data-state]',{timeout:9000});
  const state=()=>page.evaluate(()=>JSON.parse(document.querySelector('canvas').dataset.state));
  const frames=async(n=2)=>{
    const {frame}=await state();
    await page.waitForFunction(k=>JSON.parse(document.querySelector('canvas').dataset.state).frame>=k,frame+n,{timeout:12000});
  };
  const press=async keys=>{for(const key of keys) await page.keyboard.press(key); await frames();};
  const capture=async(name,keys='')=>{
    if(keys) await press(keys);
    const data=await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>done(document.querySelector('canvas').toDataURL('image/png').split(',')[1]))));
    writeFileSync(join(out,`${name}.png`),Buffer.from(data,'base64'));
    console.log(name);
    return data;
  };
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('nav')).opacity==='0');
  await page.screenshot({path:join(out,'preview.png')});
  await capture('stream');
  await capture('bank','5');
  await capture('overhead','2');
  await capture('camp','3n');
  if(process.argv.includes('--look')) {assert.deepEqual(errors,[]);process.exitCode=0;}
  else {
    await capture('cold','n1c');
    await capture('no-rays','cg');
    await capture('rain','gr');
    await capture('wet','r');
    await capture('unlit','r3nft');
    await capture('rear','4ft');
    assert.equal((await state()).time,1.65);
    await press('0n1');
    await page.keyboard.press('Space');
    const elapsed=await page.evaluate(async()=>{
      const times=[];
      for(let i=0;i<32;i++) times.push(await new Promise(requestAnimationFrame));
      return times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);
    });
    const initial=await state();
    await page.keyboard.down('a'); await frames(7); await page.keyboard.up('a');
    const left=await state();
    assert.ok(left.hero.x<initial.hero.x && left.side===-1 && left.tip.x<left.hero.x);
    await page.keyboard.down('d'); await frames(8); await page.keyboard.up('d');
    const right=await state();
    assert.ok(right.hero.x>left.hero.x && right.side===1 && right.tip.x>right.hero.x);
    await page.mouse.move(735,512);await page.mouse.down();await page.mouse.move(912,655,{steps:3});await page.mouse.up();
    await frames(6);
    const orbit=await state();
    assert.ok(orbit.yaw<right.yaw && orbit.tilt>right.tilt);
    const gpu=await page.evaluate(()=>{
      const gl=document.querySelector('canvas').getContext('webgl2'), info=gl.getExtension('WEBGL_debug_renderer_info');
      return info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
    });
    await press('p');
    const stops=[];
    let wall;
    for(const i of [0,1,2,4,7]) {
      await page.waitForFunction(i=>{
        const s=JSON.parse(document.querySelector('canvas').dataset.state);
        return s.stop===i && s.hold>0;
      },i,{timeout:8000});
      const at=await state(); stops.push(at);
      console.log('Walk',i,at.hero);
      if(i===4){
        assert.ok(at.night>.97);
        assert.ok(Math.abs(at.hero.x-4.13)<.07 && Math.abs(at.hero.z+3.52)<.07);
        await page.keyboard.press('Space');
        await capture('inside');
        const closed=await capture('blocked','4bf');
        const open=await capture('leak-control','l');
        const off=await capture('extinguished','lt');
        wall=await page.evaluate(async frames=>{
          // Fixed back view. Exclude the side openings, eaves, ground and uprights.
          const w=310,h=130,ctx=new OffscreenCanvas(w,h).getContext('2d');
          const pixels=await Promise.all(frames.map(async png=>{
            const image=await createImageBitmap(await (await fetch('data:image/png;base64,'+png)).blob());
            ctx.drawImage(image,-200,-149); image.close();
            return ctx.getImageData(0,0,w,h).data;
          }));
          function changes(a,b){
            let count=0;
            for(let i=0;i<a.length;i+=4) if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]) count++;
            return count;
          }
          return {pixels:w*h,torchDelta:changes(pixels[0],pixels[2]),withoutOcclusion:changes(pixels[0],pixels[1])};
        },[closed,open,off]);
        console.log('Rear wall',wall);
        assert.equal(wall.torchDelta,0);
        assert.ok(wall.withoutOcclusion>wall.pixels/2);
        await press('tbf3');
        await page.keyboard.press('Space');
      } else if(i===7) {
        assert.ok(Math.abs(at.hero.x-4.32)<.07 && Math.abs(at.hero.z+5.65)<.07);
        await capture('behind');
      } else await capture(`walk-${i}`);
    }
    await page.waitForFunction(()=>JSON.parse(document.querySelector('canvas').dataset.state).stop===-1);
    await press('p');
    await page.keyboard.down('a'); await frames(4); await page.keyboard.up('a');
    assert.equal((await state()).stop,-1);
    await press('0');
    await page.setViewportSize({width:390,height:225});
    await page.locator('button[data-key="KeyH"]').click();
    const panel=await page.locator('aside').boundingBox(), controls=await page.locator('nav').boundingBox();
    assert.ok(panel.y+panel.height<controls.y);
    await page.locator('button[data-key="KeyH"]').click();
    await page.locator('button[data-key="KeyR"]').click();
    await frames();
    assert.equal((await state()).weather,1);
    assert.ok((await state()).rain>0);
    const report={gpu,frameMs:{n:elapsed.length,median:elapsed[15],p90:elapsed[27]},initial,left,right,orbit,stops,wall,errors};
    console.log(gpu,report.frameMs);
    writeFileSync(join(out,'review.json'),JSON.stringify(report,null,2));
    assert.deepEqual(errors,[]);
  }
} finally {await browser.close();}
