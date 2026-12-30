import { chromium } from '@playwright/test';
import { resolve,join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const out=resolve(import.meta.dirname,'../../../test-results/ember-creek-v2');
const pageURL=pathToFileURL(join(out,'index.html')).href;
const browser=await chromium.launch({channel:process.env.E2E_CHANNEL??'msedge'});
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:1728,height:972}});
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text());}});
  const get=()=>page.evaluate(()=>JSON.parse(document.querySelector('canvas').dataset.state));
  const open=async(query='')=>{
    await page.goto(pageURL+'?review&'+query);
    await page.waitForSelector('canvas[data-state]',{timeout:8500});
    assert.deepEqual(errors,[]);
  };
  const after=async (t)=>page.waitForFunction(t=>JSON.parse(document.querySelector('canvas').dataset.state).elapsed>=t,t,{timeout:18000});
  const frames=async(n=2)=>page.waitForFunction(f=>JSON.parse(document.querySelector('canvas').dataset.state).frame>=f,(await get()).frame+n);
  const key=async(...keys)=>{for(const k of keys)await page.keyboard.press(k);await frames();};
  const until=async condition=>page.waitForFunction(condition,undefined,{timeout:4500});
  const drag=async(x,y)=>{
    await page.mouse.move(744,430);await page.mouse.down();await page.mouse.move(744+x,430+y,{steps:4});await page.mouse.up();await frames(5);
  };
  const profile=()=>page.evaluate(async()=>{
    const canvas=document.querySelector('canvas'), gl=canvas.getContext('webgl2');
    const ext=gl.getExtension('WEBGL_debug_renderer_info'),gpu=gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER);
    const times=[];
    for(let i=0;i<32;i++)times.push(await new Promise(requestAnimationFrame));
    const ms=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);
    return {gpu,width:canvas.width,height:canvas.height,n:ms.length,medianMs:ms[15],p90Ms:ms[27]};
  });
  const capture=async(name)=>{
    const data=await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>done(document.querySelector('canvas').toDataURL('image/png').split(',')[1]))));
    writeFileSync(join(out,name+'.png'),Buffer.from(data,'base64'));
    const s=await get();console.log(name,s.elapsed.toFixed(2),s.foot.x.toFixed(2),s.foot.z.toFixed(2),s.contacts);
    return data;
  };
  const snapshots={};
  await open('tour');
  for(const [t,name] of [[.35,'approach'],[2.45,'bend'],[3.85,'bank'],[5.86,'hold'],[7.44,'ford'],[8.54,'crossing'],[10.32,'dusk'],[13.28,'camp']]){
    await after(t);await capture(name);snapshots[name]=await get();
  }
  const {approach,bank,hold,crossing,camp}=snapshots;
  assert.ok(approach.moving && approach.pose.tilt>bank.pose.tilt+.5);
  assert.ok(bank.sit===1 && bank.foot.y>=0 && bank.foot.y<.04 && !bank.fire);
  assert.ok(hold.contacts===1 && hold.time-hold.latestContact>1.66 && !hold.moving);
  assert.ok(crossing.contacts>hold.contacts && camp.sit===1 && camp.night>.98 && camp.fire);
  assert.ok(Math.abs(camp.foot.x-3.22)<.03 && Math.abs(camp.foot.z+1.04)<.03);
  await key('Space','r');await capture('rain');
  assert.equal((await get()).rain,1);
  await key('r');await capture('wet');
  const wet=await get();assert.ok(wet.wet===1 && wet.rain===0);
  await key('b');await capture('wet-unbloomed');
  await key('f');await capture('unlit');
  assert.equal((await get()).time,wet.time);
  await open('compare');await capture('matched');
  const matched=await get();assert.ok(matched.tip.x>matched.foot.x && matched.time===1.65);
  await key('6');await capture('wide');
  await key('2');await capture('overhead');
  await open('wall&still');await key('b','f');
  const blocked=await capture('blocked');
  await key('l');const leak=await capture('leak-control');
  await key('l','t');const outTorch=await capture('extinguished');
  const rear=await page.evaluate(async pages=>{
    const ctx=new OffscreenCanvas(864,486).getContext('2d');
    const data=await Promise.all(pages.map(async png=>{
      const image=await createImageBitmap(await (await fetch('data:image/png;base64,'+png)).blob());
      ctx.drawImage(image,0,0);image.close();return ctx.getImageData(0,0,864,486).data;
    }));
    function region(x,y,w,h){
      function delta(b){
        let count=0;
        for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
          const k=(j*864+i)*4;
          if(data[0][k]!==b[k] || data[0][k+1]!==b[k+1] || data[0][k+2]!==b[k+2])count++;
        }
        return count;
      }
      return {x,y,w,h,pixels:w*h,torchDelta:delta(data[2]),withoutOcclusion:delta(data[1])};
    }
    return {wall:region(216,161,335,140),roof:region(249,27,275,58)};
  },[blocked,leak,outTorch]);
  console.log('Light behind shelter',rear);
  for(const region of Object.values(rear)){
    assert.equal(region.torchDelta,0);assert.ok(region.withoutOcclusion>region.pixels/2);
  }
  await key('t','b','f','Space');await after(6.61);await capture('behind');
  const behind=await get();assert.ok(Math.abs(behind.foot.x-4.34)<.03 && Math.abs(behind.foot.z+5.64)<.03);
  await open();await after(6.1);await key('Space');
  const arrival=await get();assert.ok(arrival.sit===1 && arrival.mode==='bank' && !arrival.moving);
  await capture('seated');await key('g');await capture('no-rays');
  await key('g','b');await capture('no-bloom');await key('b','v');await capture('no-reflection');
  await key('v','2');await capture('from-above');await key('5');await drag(310,14);await capture('side');
  const side=await get();assert.ok(side.pose.yaw<arrival.pose.yaw-.46 && side.time===arrival.time);
  await key('5','Space');await frames(40);const high=await profile();
  await key('x');await until(()=>JSON.parse(document.querySelector('canvas').dataset.state).sit===0);
  await capture('standing');
  await key('x');await until(()=>JSON.parse(document.querySelector('canvas').dataset.state).sit===1);
  await page.keyboard.down('a');await until(()=>JSON.parse(document.querySelector('canvas').dataset.state).foot.x<1.1);
  await page.keyboard.up('a');await frames();const stop=await get();
  await after(stop.elapsed+1.77);const settled=await get();
  assert.ok(settled.contacts===stop.contacts && settled.time-settled.latestContact>1.66 && !settled.moving);
  await capture('settled');
  await key('p');await after(.28);await key('t');
  await page.keyboard.down('a');await frames(8);const left=await get();await page.keyboard.up('a');
  await page.keyboard.down('d');await frames(8);const right=await get();await page.keyboard.up('d');
  assert.ok(left.mode==='free' && left.tip.x<left.foot.x && right.foot.x>left.foot.x && right.tip.x>right.foot.x);
  await page.mouse.click(644,555);await frames(8);const clicked=await get();
  assert.ok(clicked.moving && clicked.foot.x<right.foot.x);
  await drag(143,116);const orbit=await get();assert.ok(orbit.pose.yaw<clicked.pose.yaw && orbit.pose.tilt>clicked.pose.tilt);
  await page.mouse.wheel(0,-260);await frames(6);assert.ok((await get()).pose.radius<orbit.pose.radius);
  await key('n');await until(()=>JSON.parse(document.querySelector('canvas').dataset.state).night>.75);
  await page.setViewportSize({width:390,height:225});await key('h');
  const panel=await page.locator('aside').boundingBox(),controls=await page.locator('nav').boundingBox();
  assert.ok(panel.y>=0 && panel.y+panel.height<controls.y && controls.x>=0 && controls.x+controls.width<=390);
  assert.ok(await page.locator('aside').evaluate(el=>el.scrollHeight<=el.clientHeight));
  await page.screenshot({path:join(out,'compact.png')});
  await page.locator('[data-code="KeyH"]').click();await page.locator('[data-code="KeyR"]').click();await frames();
  assert.ok((await get()).rain>0);
  await page.locator('[data-code="KeyJ"]').click();await page.waitForURL(/low=1/);await page.waitForSelector('canvas[data-state]');
  await page.setViewportSize({width:1728,height:972});
  await after(3.54);const low=await profile();await capture('low');
  assert.equal(low.width,640);assert.equal(high.width,864);
  assert.deepEqual(errors,[]);
  console.log('Frame intervals',high,low);
  writeFileSync(join(out,'review.json'),JSON.stringify({high,low,snapshots,rear,behind,arrival,side,settled,matched,left,right,clicked,orbit,errors},null,2));
} finally {await browser.close();}
