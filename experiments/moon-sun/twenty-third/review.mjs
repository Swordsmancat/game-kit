import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from '@playwright/test';
import {launch} from '../build.mjs';
import {createHash} from 'node:crypto';
import {out} from './hook.mjs';

if(!process.argv.includes('--frozen'))await import('./build.mjs');
const bundleHash=createHash('sha256').update(readFileSync(join(out,'index.html'))).digest('hex');
const file=name=>pathToFileURL(join(out,name)).href;
const path=name=>join(out,name+'.png');
const desktop={width:1472,height:1160};
const modes=['stock','previous','stroke','shape','final'];
const steps=modes.slice(1);
const stages=['links','chains','ink','shadows'];
const survey=process.argv.includes('--survey');
const browser=await chromium.launch(launch);
const tasks=process.argv.slice(2).filter(name=>!name.startsWith('--'));
try {
  for(const task of tasks.length?tasks:survey?['pond','mill']:['pond','mill','gallery']) await review(task);
}finally{await browser.close();}

async function review(scene){
  const pond=scene==='pond';
  const report={scene,bundleHash,viewport:desktop,frame:72,dimensions:[1440,810],errors:[]};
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
      return {renderer:gl.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER),historyBytes:+canvas.dataset.historyBytes,pathBytes:+canvas.dataset.pathBytes,lightingBytes:+canvas.dataset.bytes,
        clusterBytes:+canvas.dataset.clusterBytes,zoneBytes:+canvas.dataset.zoneBytes,visibilityBytes:+canvas.dataset.visibilityBytes,method:gpu?'EXT_disjoint_timer_query_webgl2':'CPU + GPU + single pixel sync',ms};
    },modes);
    for(const series of Object.values(report.samples.ms))assert(series.every(n=>Number.isFinite(n)&&n>0));
    console.log(scene,report.samples.method,report.samples.visibilityBytes,'visibility bytes');
    // Measure synchronously dispatched pointer moves with history active.
    // Use real pointer capture so the same move handlers draw the new view.
    report.samples.drag={};
    for(const mode of steps){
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
    if(mode==='previous')same(last,readFileSync(path(`../twenty-second/${scene}-sun-final-turn-8`)),'old turn');
    if(report.samples.drag[mode])same(last,readFileSync(path(scene+'-'+mode+'-timed')),'timed and manual drag');
    if(mode==='final'||mode==='previous'){
      await page.mouse.up();await tick();
      const released=await snap(scene+'-'+mode+'-release');
      await click(mode);same(released,await snap(),'stop matches fresh draw');
      await page.mouse.move(x-8,y);await page.mouse.down();await page.mouse.move(x-4,y);await page.mouse.move(x,y);await tick();
      await snap(scene+'-'+mode+'-reverse-held');await page.mouse.up();await tick();
      same(await snap(scene+'-'+mode+'-reverse-released'),origin,'reverse after release');await begin();
    }
    await page.mouse.move(x-127,y+48);different(await snap(scene+'-'+mode+'-wide'),origin,'large turn');
    await page.mouse.move(x,y);await tick();await page.mouse.up();await tick();
    same(await snap(scene+'-'+mode+'-back'),origin,'return after occlusion '+scene+' '+mode);
    console.log(scene,mode,'turn, occlusion and return passed');
    return last;
  }
  async function diagnosticSweep(name){
    await click('reset');await stage(name);await ready();
    const root=`${scene}-sun-${name}`;
    if(name==='untracked')same(await snap(),readFileSync(path(scene+'-sun-final')),'untracked static');
    else await snap(root);
    await begin();
    for(let i=1;i<=8;i++){
      await page.mouse.move(x-i,y);await snap(root+'-turn-'+i);
    }
    await page.mouse.up();await tick();
    if(name==='history'){
      const released=await snap();await stage('chains');await stage('history');
      same(await snap(),released,'history resets at eighth step');
      await page.mouse.move(x-8,y);await page.mouse.down();await page.mouse.move(x,y);await page.mouse.up();await tick();
      same(await snap(),readFileSync(path(root)),'history clears on reverse release');
    }
    console.log(scene,name,'eight steps captured');
  }
  async function translation(mode){
    await click('home');await click(mode);await ready();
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
    if(pond)for(const sky of ['sun','night']){
      const ref='pond-'+sky+'-ref';writeFileSync(path(ref),readFileSync(path('../twenty-second/'+ref)));
    }
    await page.goto(file('index.html')+(pond?'':'?scene=mill'));await ready();if(!survey)await screen(scene+'-live');
    if(survey){
      await click('previous');same(await snap(),readFileSync(path(`../twenty-second/${scene}-sun-final`)),'reference');
      await diagnosticSweep('history');await diagnosticSweep('chains');return;
    }
    const frames={};
    for(const weather of ['sun','night']){
      await sky(weather);const images=frames[weather]={};
      for(const m of modes){
        await click(m);images[m]=await snap(`${scene}-${weather}-${m}`);
        if(m!=='stock')different(images[m],images.stock,scene+' '+m);
      }
      for(const [key,old] of [['previous','final'],['stock','stock']])same(images[key],readFileSync(path(`../twenty-second/${scene}-${weather}-${old}`)),key+' vs saved original');
      different(images.shape,images.previous,'lighting shapes');different(images.stroke,images.previous,'contour reconstruction');
      different(images.final,images.stroke,'combined lighting');different(images.final,images.shape,'combined contour');
      for(const layer of stages){
        await stage(layer);await ready();different(await snap(`${scene}-${weather}-${layer}`),images.previous,layer);
      }
      console.log(scene,weather,stages.length,'diagnostics captured');
      await stage('final');await ready();same(await snap(),images.final,scene+' final after probe');
      await click('final');await press('c');same(await snap(),images.previous,scene+' C');await press('c');same(await snap(),images.final,'restore');
    }
    if(process.argv.includes('--still'))return;
    await click('reset');const {final}=frames.sun;same(await snap(),final,scene+' reset');
    await bench();
    for(const mode of steps)await sweep(mode,frames.sun[mode]);
    for(const name of ['history','chains','untracked'])await diagnosticSweep(name);
    await click('reset');
    for(const mode of ['previous','final'])await translation(mode);
    await click('reset');await ready();await page.mouse.move(x,y);await page.mouse.wheel(0,-120);await tick();
    different(await snap(scene+'-zoom'),final,'zoom');await click('reset');
    if(pond){
      for(const weather of ['rain','after']){await sky(weather);different(await snap(weather),final,weather);}
      await sky('night');await click('dark');different(await snap('dark'),frames.night.final,'blackout');
      await click('dark');same(await snap(),frames.night.final,'restore lighting');
      await page.mouse.click(clip.x+357,clip.y+550);assert.equal(await id('local').inputValue(),'pond-west');
      await click('power');different(await snap('west-off'),frames.night.final,'single lamp');await click('power');
      await id('tint').fill('#51bcca');different(await snap('filtered'),frames.night.final,'lamp colour');
      await id('gain').focus();await press('ArrowRight');assert.equal(await id('amount').textContent(),'101%');
      await click('reset');await sky('night');
      for(const f of [66,72,78,90,104]){
        await id('time').focus();
        let now=Number(await id('time').inputValue());
        while(now!==f){await press(now<f?'ArrowRight':'ArrowLeft');now+=Math.sign(f-now);}
        assert.equal(await id('clock').textContent(),'F'+f);
        await snap('lamp-'+f+'-moving');
        await click('final');const lit=await snap('lamp-'+f);
        await click('power');await tick();different(await snap('lamp-'+f+'-off'),lit,'moving lamp');
        await click('power');await tick();same(await snap('lamp-'+f+'-restored'),lit,'moving lamp restored F'+f);
      }
      await click('reset');
      for(const m of ['low','medium','high']){await click(m);await tick();const frame=await snap(m);if(m==='high')same(frame,final,'density');else different(frame,final,m);}
      await click('free');await page.keyboard.down('w');await tick();await tick();await page.keyboard.up('w');await click('strike');await tick();await tick();
      different(await snap('walk-strike'),final,'walk');await click('free');await click('reset');
    }
    await id('stops').getByRole('button',{name:'挥剑'}).click();different(await snap(scene+'-action'),final,'action');
    await id('time').focus();await press('ArrowRight');await snap(scene+'-animated');
    await stage('final');const before=await id('clock').textContent();await click('play');
    await page.waitForFunction(t=>document.getElementById('clock').textContent!==t,before);
    await click('play');await click('reset');same(await snap(),final,'reset after playback');
    await phones(scene+'-phone');check();await click('change');await ready();
    assert.equal(await page.locator('h1').textContent(),pond?'风车山道':'森林池塘');
    console.log(scene,'camera, motion, controls and narrow layouts passed');
  }
  async function gallery(){
    await page.goto(file('index.html')+'?scene=mill');await ready();await click('gallery');
    const loaded=()=>page.locator('#images[data-state=ready]').waitFor();
    await loaded();assert.equal(await id('mill').getAttribute('aria-pressed'),'true');await screen('comparison');
    assert.equal(await id('modeA').inputValue(),'previous');
    for(const place of ['pond','mill']){
      await click(place);
      for(const weather of ['sun','night']){
        await click(weather);
        for(const name of [...modes,...stages,...(place==='pond'?['ref']:[])]){
          await id('modeB').selectOption(name);await loaded();
          assert.equal(await id('imgB').getAttribute('src'),`${place}-${weather}-${name}.png`);
        }
      }
      for(const key of ['baseline','lighting','outline','combined','diagnosis']){await click(key);await loaded();}
      await click('motion');await click('combined');await loaded();await id('slider').focus();await press('Home');await loaded();
      for(let i=0;i<=8;i++){
        if(i)await click('next');await loaded();
        for(const [side,m] of [['A','previous'],['B','final']])assert.equal(await id('img'+side).getAttribute('src'),`${place}-sun-${m}${i?'-turn-'+i:''}.png`);
      }
      await click('play');await page.locator('#play[data-state=playing]').waitFor();
      await page.waitForFunction(()=>document.querySelector('#images').dataset.step==='1');
      await press('p');assert.equal(await id('play').getAttribute('data-state'),'paused');
      for(const key of ['temporal','tracking']){await click(key);await loaded();assert.equal(await id('modeA').inputValue(),key==='tracking'?'history':'untracked');}
      for(const mode of ['shape','stroke']){await id('modeA').selectOption(mode);await loaded();assert((await id('imgA').getAttribute('src')).includes(mode));}
      await click('night');await loaded();await click('split');await id('divider').focus();await press('ArrowRight');
      assert(Number(await id('divider').getAttribute('aria-valuenow'))>50);
      await click('fit');await id('locator').click({position:{x:28,y:22}});
      await id('bounds').waitFor({state:'visible'});await id('scene').focus();await press('ArrowRight');
      assert(await page.evaluate(()=>document.querySelector('#imgA').style.transform===document.querySelector('#imgB').style.transform));
      await press('Escape');await click('flip');await click('native');await click('fit');
    }
    await click('pond');await click('reference');await loaded();await phones('comparison');
    await click('live');await ready();check();console.log('Review pairs, motion, layout and return passed');
  }
  if(scene==='gallery')await gallery();else await live();
  await page.close();check();writeFileSync(join(out,scene+'-verification.json'),JSON.stringify(report,null,2)+'\n');
}
