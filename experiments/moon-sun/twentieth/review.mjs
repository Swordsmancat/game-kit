import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from '@playwright/test';
import {launch} from '../build.mjs';
import {createHash} from 'node:crypto';
import {out} from './hook.mjs';

// A saved offline build remains reviewable while framework development continues.
const frozen=process.argv.includes('--frozen');
const shaderHash=frozen?'bb4b310dfafaec1bef5a79fd1ea81c858a648e5086d6f3c63c160ba3c15de54c':(await import('./build.mjs')).shaderHash;
const bundleHash=createHash('sha256').update(readFileSync(join(out,'index.html'))).digest('hex');
if(frozen)assert.equal(bundleHash,'d8c27a42efed6dfd1e6ed275502f95a16cca33640d8429f9c0d5b5ce11169970');
assert.equal(shaderHash,JSON.parse(readFileSync(join(out,'fixture-input.json'),'utf8')).shaderHash);
const file=name=>pathToFileURL(join(out,name)).href;
const path=name=>join(out,name+'.png');
const desktop={width:1472,height:1160};
const modes=['stock','previous','area','structure','stairs','stable'];
const steps=['stock','area','stairs','stable'];
const stages=['competition','decisions','paths','flat','reference'];
const browser=await chromium.launch(launch);
const tasks=process.argv.slice(2).filter(name=>name!=='--frozen');
try {
  for(const task of tasks.length?tasks:['pond','mill','gallery']) await review(task);
}finally{await browser.close();}

async function review(scene){
  const pond=scene==='pond';
  const report={scene,shaderHash,bundleHash,viewport:desktop,frame:72,dimensions:[1440,810],errors:[]};
  const page=await browser.newPage({viewport:desktop,deviceScaleFactor:1});
  page.setDefaultTimeout(12000);
  function error(e){report.errors.push(String(e));console.error(e);}
  page.on('pageerror',error);
  page.on('console',m=>{if(m.type()==='error'||/INVALID_|Shader Error|GL_ERROR|CONTEXT_LOST|OUT_OF_MEMORY|WebGL.*context lost/i.test(m.text()))error(m.text());});
  const check=()=>assert.deepEqual(report.errors,[]);
  const tick=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  const id=name=>page.locator('#'+name),click=name=>id(name).click(),press=key=>page.keyboard.press(key);
  const sky=name=>page.locator(`[data-sky=${name}]`).click(),stage=name=>id('stage').selectOption(name);
  const same=(a,b,label)=>assert(a.equals(b),'Frame mismatch: '+label);
  const different=(a,b,label)=>assert(!a.equals(b),'Unchanged frame: '+label);
  const width=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),page.url()+' overflow');
  const screen=name=>page.screenshot({path:path(name),fullPage:true});
  async function phones(name){
    for(const w of [320,390]){
      await page.setViewportSize({width:w,height:844});await tick();await width();await screen(name+'-'+w);
    }
    await page.setViewportSize(desktop);await tick();
  }
  let clip,x,y;
  async function ready(){
    await tick();check();await width();assert.equal(await id('clock').textContent(),'F72');
    const box=await id('pool').boundingBox();assert.deepEqual([box.width,box.height],[1440,810]);
    clip={...box,x:Math.round(box.x),y:Math.round(box.y)};x=clip.x+720;y=clip.y+405;
  }
  async function snap(name){
    // A high-density draw can still be queued after two browser ticks. Wait
    // for the actual GL commands and then allow the compositor to present.
    await page.evaluate(async()=>{
      const gl=document.querySelector('#pool canvas:not([hidden])').getContext('webgl2');
      const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      gl.flush();
      try {
        for(let i=0;i<120;i++){
          await new Promise(done=>requestAnimationFrame(done));
          const result=gl.clientWaitSync(fence,0,0);
          if(result===gl.WAIT_FAILED)throw Error('Capture fence failed');
          if(result!==gl.TIMEOUT_EXPIRED){await new Promise(done=>requestAnimationFrame(done));return;}
        }
        throw Error('Capture fence timed out');
      }finally{gl.deleteSync(fence);}
    });
    const image=await page.screenshot({clip,path:name?path(name):undefined});check();return image;
  }
  async function bench(){
    report.samples=await page.evaluate(async modes=>{
      const canvas=document.querySelector('#pool canvas:not([hidden])');
      const gl=canvas.getContext('webgl2'),gpu=gl.getExtension('EXT_disjoint_timer_query_webgl2');
      const debug=gl.getExtension('WEBGL_debug_renderer_info');
      const redraw=m=>document.getElementById(m).click();
      const frame=()=>new Promise(done=>requestAnimationFrame(done));
      const ms=Object.fromEntries(modes.map(k=>[k,[]]));
      const pixel=new Uint8Array(4);
      function sync(){gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);}
      for(const m of modes){redraw(m);sync();}
      if(gpu)gl.getParameter(gpu.GPU_DISJOINT_EXT);
      for(let repeat=0;repeat<6;repeat++)for(const mode of repeat%2?[...modes].reverse():modes){
        await frame();
        if(!gpu){const start=performance.now();redraw(mode);sync();ms[mode].push(performance.now()-start);continue;}
        const q=gl.createQuery();gl.beginQuery(gpu.TIME_ELAPSED_EXT,q);redraw(mode);gl.endQuery(gpu.TIME_ELAPSED_EXT);
        for(let i=0;i<60&&!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE);i++)await frame();
        if(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)||gl.getParameter(gpu.GPU_DISJOINT_EXT))throw Error('Invalid GPU sample');
        ms[mode].push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);gl.deleteQuery(q);
      }
      return {renderer:gl.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER),lightingBytes:+canvas.dataset.bytes,
        visibilityBytes:+canvas.dataset.visibilityBytes,method:gpu?'EXT_disjoint_timer_query_webgl2':'CPU + GPU + single pixel sync',ms};
    },modes);
    for(const series of Object.values(report.samples.ms))assert(series.every(n=>Number.isFinite(n)&&n>0));
    console.log(scene,report.samples.method,report.samples.visibilityBytes,'visibility bytes');
    // Measure synchronously dispatched pointer moves with history active.
    // Use real pointer capture so the same move handlers draw the new view.
    report.samples.drag={};
    for(const mode of ['stairs','stable']){
      await click(mode);await begin();
      report.samples.drag[mode]=await page.evaluate(async ({x,y})=>{
        const canvas=document.querySelector('#pool canvas:not([hidden])'),host=document.getElementById('pool');
        const gl=canvas.getContext('webgl2'),gpu=gl.getExtension('EXT_disjoint_timer_query_webgl2');
        if(!gpu)return null;
        const ms=[];gl.getParameter(gpu.GPU_DISJOINT_EXT);
        for(let i=1;i<=8;i++){
          const q=gl.createQuery();gl.beginQuery(gpu.TIME_ELAPSED_EXT,q);
          host.dispatchEvent(new PointerEvent('pointermove',{clientX:x-i,clientY:y,pointerId:1,isPrimary:true,buttons:1}));
          gl.endQuery(gpu.TIME_ELAPSED_EXT);
          for(let j=0;j<60&&!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE);j++)await new Promise(done=>requestAnimationFrame(done));
          if(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)||gl.getParameter(gpu.GPU_DISJOINT_EXT))throw Error('Invalid drag sample');
          ms.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);gl.deleteQuery(q);
        }
        return ms;
      },{x,y});
      if(report.samples.drag[mode]){
        assert(report.samples.drag[mode].every(t=>t>0));await snap(scene+'-'+mode+'-timed');
      }
      await page.mouse.up();await click('reset');
    }
  }
  async function begin(){
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-3,y);await page.mouse.move(x,y);
  }
  async function sweep(mode,origin){
    await click(mode);same(await snap(),origin,mode+' stationary');
    await begin();let last=origin;
    for(let i=1;i<=8;i++){
      await page.mouse.move(x-i,y);
      const current=await snap(`${scene}-sun-${mode}-turn-${i}`);
      different(last,current,`${mode} step ${i}`);last=current;
    }
    if(report.samples.drag[mode])same(last,readFileSync(path(scene+'-'+mode+'-timed')),'timed and manual drag');
    if(mode==='stable'){
      await page.mouse.up();await tick();
      same(await snap(scene+'-release'),readFileSync(path(scene+'-sun-stairs-turn-8')),'deterministic stop');
      await page.mouse.down();await page.mouse.move(x-4,y);await page.mouse.move(x,y);await tick();
      await snap(scene+'-reverse-held');await page.mouse.up();await tick();
      same(await snap(scene+'-reverse-released'),origin,'reverse after release');await begin();
    }
    await page.mouse.move(x-127,y+48);different(await snap(scene+'-'+mode+'-wide'),origin,'large turn');
    await page.mouse.move(x,y);await tick();await page.mouse.up();await tick();
    same(await snap(scene+'-'+mode+'-back'),origin,'return after occlusion '+scene+' '+mode);
    console.log(scene,mode,'turn, occlusion and return passed');
    return last;
  }
  async function translation(mode){
    await click('home');await click(mode);await stage('instances');await ready();
    const name=`${scene}-${mode}-pan-`;
    const first=await snap(name+0);
    const bar=await id('pan').boundingBox();
    const center=bar.x+bar.width/2,mid=bar.y+bar.height/2;
    await page.mouse.move(center,mid);await page.mouse.down();
    for(let i=1;i<=8;i++){
      await page.mouse.move(Math.round(center+(bar.width-16)*i/32),mid);
      assert.equal(await id('pan').inputValue(),String(i));await snap(name+i);
    }
    await page.mouse.up();await tick();await snap(name+'release');
    await click('home');same(await snap(),first,'fractional pan reset');
    await stage('final');console.log(scene,mode,'1/8 px translations passed');
  }
  async function live(){
    if(pond){
      await page.goto(file('../twelfth/index.html'));await click('high');await ready();
      for(const light of ['sun','night']){await sky(light);await snap('pond-'+light+'-ref');}
    }
    await page.goto(file('index.html')+(pond?'':'?scene=mill'));await ready();await screen(scene+'-live');
    const frames={};
    for(const weather of ['sun','night']){
      await sky(weather);const images=frames[weather]={};
      for(const m of modes){
        await click(m);images[m]=await snap(`${scene}-${weather}-${m}`);
        if(m!=='stock')different(images[m],images.stock,scene+' '+m);
      }
      same(images.stairs,images.stable,scene+' stopped');
      different(images.structure,images.area,'thin protection');different(images.stairs,images.structure,'contour fit');
      for(const layer of stages){
        await stage(layer);await ready();different(await snap(`${scene}-${weather}-${layer}`),images.stable,layer);
      }
      await stage('final');await ready();same(await snap(),images.stable,scene+' final after probe');
      await click('stable');await press('c');same(await snap(),images.previous,scene+' C');await press('c');same(await snap(),images.stable,'restore');
      console.log(scene,weather,'six modes and five layers passed');
    }
    await click('reset');const {stable}=frames.sun;same(await snap(),stable,scene+' reset');
    await bench();
    let stairs;
    for(const mode of steps){const last=await sweep(mode,frames.sun[mode]);if(mode==='stairs')stairs=last;if(mode==='stable')different(stairs,last,'reprojection');}
    await stage('tracking');await ready();await begin();
    for(let i=1;i<=8;i++){await page.mouse.move(x-i,y);await snap(`${scene}-track-${i}`);}
    await page.mouse.up();await click('reset');
    for(const mode of ['area','stairs','stable'])await translation(mode);
    await click('reset');await ready();await page.mouse.move(x,y);await page.mouse.wheel(0,-120);await tick();
    different(await snap(scene+'-zoom'),stable,'zoom');await click('reset');
    if(pond){
      for(const weather of ['rain','after']){await sky(weather);different(await snap(weather),stable,weather);}
      await sky('night');await click('dark');different(await snap('dark'),frames.night.stable,'blackout');
      await click('dark');same(await snap(),frames.night.stable,'restore lighting');
      await page.mouse.click(clip.x+357,clip.y+550);assert.equal(await id('local').inputValue(),'pond-west');
      await click('power');different(await snap('west-off'),frames.night.stable,'single lamp');await click('power');
      await id('tint').fill('#51bcca');different(await snap('filtered'),frames.night.stable,'lamp colour');
      await id('gain').focus();await press('ArrowRight');assert.equal(await id('amount').textContent(),'101%');
      await click('reset');await sky('night');
      for(const f of [66,72,78,90,104]){
        await id('time').focus();
        let now=Number(await id('time').inputValue());
        while(now!==f){await press(now<f?'ArrowRight':'ArrowLeft');now+=Math.sign(f-now);}
        assert.equal(await id('clock').textContent(),'F'+f);
        await snap('lamp-'+f+'-moving');
        await click('stable');const lit=await snap('lamp-'+f);
        await click('power');await tick();different(await snap('lamp-'+f+'-off'),lit,'moving lamp');
        await click('power');await tick();same(await snap('lamp-'+f+'-restored'),lit,'moving lamp restored F'+f);
      }
      await click('reset');
      for(const m of ['low','medium','high']){await click(m);await tick();const frame=await snap(m);if(m==='high')same(frame,stable,'density');else different(frame,stable,m);}
      await click('free');await page.keyboard.down('w');await tick();await tick();await page.keyboard.up('w');await click('strike');await tick();await tick();
      different(await snap('walk-strike'),stable,'walk');await click('free');await click('reset');
    }
    await id('stops').getByRole('button',{name:'挥剑'}).click();different(await snap(scene+'-action'),stable,'action');
    await stage('tracking');await id('time').focus();await press('ArrowRight');await snap(scene+'-animated-tracking');
    await stage('final');const before=await id('clock').textContent();await click('play');
    await page.waitForFunction(t=>document.getElementById('clock').textContent!==t,before);
    await click('play');await click('reset');same(await snap(),stable,'reset after playback');
    await phones(scene+'-phone');check();await click('change');await ready();
    assert.equal(await page.locator('h1').textContent(),pond?'风车山道':'森林池塘');
    console.log(scene,'camera, motion, controls and narrow layouts passed');
  }
  async function gallery(){
    await page.goto(file('index.html')+'?scene=mill');await ready();await click('gallery');
    const loaded=()=>page.locator('#images[data-state=ready]').waitFor();
    await loaded();assert.equal(await id('mill').getAttribute('aria-pressed'),'true');await screen('comparison');
    assert.equal(await id('modeA').inputValue(),'previous');
    await page.locator('#geometry summary').click();
    await page.locator('#geometry img').evaluate(image=>image.decode());await screen('geometry');
    await page.locator('#geometry summary').click();
    for(const place of ['pond','mill']){
      await click(place);
      for(const weather of ['sun','night']){
        await click(weather);
        for(const name of [...modes,...stages,...(place==='pond'?['ref']:[])]){
          await id('modeB').selectOption(name);await loaded();
          assert.equal(await id('imgB').getAttribute('src'),`${place}-${weather}-${name}.png`);
        }
      }
      for(const key of ['baseline','lighting','selection','structure','diagnosis']){await click(key);await loaded();}
      await click('motion');await click('history');await loaded();await id('slider').focus();await press('Home');await loaded();
      for(let i=0;i<=8;i++){
        if(i)await click('next');await loaded();
        for(const [side,m] of [['A','stairs'],['B','stable']])assert.equal(await id('img'+side).getAttribute('src'),`${place}-sun-${m}${i?'-turn-'+i:''}.png`);
      }
      await click('baseline');await id('modeA').selectOption('area');await loaded();
      await id('slider').focus();for(const k of ['Home','End','Home','ArrowRight'])await press(k);await loaded();
      assert.equal(await id('imgA').getAttribute('src'),`${place}-sun-area-turn-1.png`);
      await click('night');await loaded();await click('split');await id('divider').focus();await press('ArrowRight');
      assert(Number(await id('divider').getAttribute('aria-valuenow'))>50);
      await click('double');await id('scene').focus();await press('ArrowRight');
      assert(await page.evaluate(()=>document.querySelector('#imgA').style.transform===document.querySelector('#imgB').style.transform));
      await press('Escape');await click('flip');await click('native');await click('fit');
    }
    await click('pond');await click('reference');await loaded();await phones('comparison');
    await click('live');await ready();check();console.log('Review pairs, motion, layout and return passed');
  }
  if(scene==='gallery')await gallery();else await live();
  await page.close();check();writeFileSync(join(out,scene+'-verification.json'),JSON.stringify(report,null,2)+'\n');
}
