// Capture the actual single-file build. The clock is driven only by its
// pause, rewind and frame-step controls. No hidden entry or mutable test API.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdirSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { launch,root } from '../build.mjs';

const out=join(root,'test-results/moon-sun-motion'),proof=join(out,'proof');
mkdirSync(proof,{recursive:true});
const browser=await chromium.launch(launch);
const page=await browser.newPage({viewport:{width:1366,height:920}});
const result={browser:browser.version(),errors:[],shots:[],films:[]};
page.on('pageerror',e=>result.errors.push(e.message));
page.on('request',r=>{if(/^https?:/.test(r.url())) result.errors.push(r.url());});
const snap=async name=>{
  const bytes=await page.locator('canvas').evaluate(c=>c.toDataURL().split(',')[1]);
  const png=Buffer.from(bytes,'base64');
  writeFileSync(join(proof,name+'.png'),png);result.shots.push(name);
  return png;
};
const read=()=>page.locator('canvas').evaluate(c=>({...c.dataset}));
const click=id=>page.click('#'+id);
const select=async (look,sky)=>{
  await page.click(`button[data-sky=${sky}]`);await page.click(`[data-look=${look}]`);
  const d=await read();assert.equal(d.sky,sky);assert.equal(d.look,look);
  assert.equal(d.view,'study');assert.equal(d.camera,'0,0,1056,720');assert.equal(d.paused,'true');
};
const step=async n=>{for(let i=0;i<n;i++)await page.keyboard.press('ArrowRight');};
const fps=30,frames=300;
async function record(look,sky) {
  const stem=sky+'-'+look;
  await select(look,sky);await click('again');
  const movie=await page.evaluateHandle(async fps=>{
    const canvas=document.querySelector('canvas'), chunks=[];
    const cfg={codec:'vp09.00.31.08',width:canvas.width,height:canvas.height,
      bitrate:10000000,framerate:fps,latencyMode:'realtime',hardwareAcceleration:'prefer-software'};
    const {supported}=await VideoEncoder.isConfigSupported(cfg);
    if(!supported) throw Error('Edge VP9 recording unavailable');
    const encoder=new VideoEncoder({output(data){
      const chunk=new Uint8Array(data.byteLength+4);
      new DataView(chunk.buffer).setUint32(0,data.byteLength);
      data.copyTo(chunk.subarray(4));chunks.push(chunk);
    },error(e){throw e;}});
    encoder.configure(cfg);
    return {async push(i){
      const t=Number(canvas.dataset.time);
      if(Math.abs(t-i/fps)>.0001) throw Error(`Unexpected frame ${i} at ${t}`);
      if(encoder.encodeQueueSize>3) await encoder.flush();
      const f=new VideoFrame(canvas,{timestamp:Math.round(i*1000000/fps)});
      encoder.encode(f,{keyFrame:i%fps===0});f.close();
    },async finish(){await encoder.flush();encoder.close();
      const reader=new FileReader();const end=new Promise(resolve=>reader.onload=()=>resolve([chunks.length,reader.result.split(',')[1]]));
      reader.readAsDataURL(new Blob(chunks));return end;
    }};
  },fps);
  for(let i=0;i<frames;i++) {
    if(i) await step(1);
    await movie.evaluate((m,i)=>m.push(i),i);
    if([0,54,103,142].includes(i)) await snap(stem+'-'+i);
  }
  const [count,data]=await movie.evaluate(m=>m.finish());await movie.dispose();
  assert.equal(count,frames);
  const mux=spawnSync('python',['-B',join(import.meta.dirname,'mux.py'),join(out,stem+'.webm'),String(fps),String(count)],{input:Buffer.from(data,'base64')});
  assert.equal(mux.status,0,String(mux.stderr));
  result.films.push({stem,frames,fps,decoded:JSON.parse(mux.stdout)});
  console.log(stem,mux.stdout.toString().trim());
}
try {
  await page.goto(pathToFileURL(join(out,'index.html')).href);
  await page.waitForSelector('canvas[data-view=study][data-look=C]');
  await page.waitForFunction(()=>Number(document.querySelector('canvas').dataset.time)>.2);
  await click('pause');await click('again');await step(54);
  const initial=await read();assert.equal(initial.time,'1.8000');
  await page.screenshot({path:join(proof,'compare.png')});
  for(const sky of ['night','after','rain','sun']) {
    for(const look of ['A','B','C']) {
      await select(look,sky);assert.equal((await read()).time,initial.time);
      await snap(sky+'-'+look);
    }
    assert.equal(await page.isDisabled('#east'),sky==='sun');
  }
  await select('C','night');const on=await snap('east-on');
  await click('east');assert.equal((await read()).off,'2');await snap('east-off');
  await click('east');assert(on.equals(await snap('east-restored')));
  await page.keyboard.press('ArrowLeft');await step(1);
  assert.equal((await read()).time,initial.time);
  await click('switch');await page.waitForSelector('canvas[data-view=play]');
  await click('sound');await click('switch');assert.equal(await page.getAttribute('#sound','aria-pressed'),'false');
  for(const [width,height] of [[390,844],[844,390],[390,225],[768,600],[1366,920]]) {
    await page.setViewportSize({width,height});
    for(const mode of ['study','play']) {
      const bounds=await page.evaluate(()=>{
        const root=document.documentElement, visible=Array.from(document.querySelectorAll('button,canvas')).filter(b=>b.offsetWidth);
        return {overflow:[root.scrollWidth-innerWidth,root.scrollHeight-innerHeight],outside:visible.filter(b=>{
          const r=b.getBoundingClientRect();return r.x<-.5||r.y<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5;
        }).map(b=>b.id||b.textContent)};
      });
      assert.deepEqual(bounds,{overflow:[0,0],outside:[]},`${width}x${height} ${mode} ${JSON.stringify(bounds)}`);
      if(width<=844) await page.screenshot({path:join(proof,`${mode}-${width}x${height}.png`)});
      await click('switch');
    }
  }
  for(const look of ['A','B','C']) await record(look,'night');
  await record('C','after');
  assert.deepEqual(result.errors,[]);
} finally {
  writeFileSync(join(proof,'compare.json'),JSON.stringify(result,null,2));await browser.close();
}
