import assert from 'node:assert/strict';
import { join } from 'node:path';
import { encounter, exhibition, step } from '../tools/asset-pipelines/tide-bell/src/core/battle.ts';

function trace() {
  const state=encounter(),events=[],inputs=[];
  for(let frame=0;frame<900&&!state.result;frame++){
    const before=state.tick, input=exhibition(state);
    if(input.command||input.move)inputs.push({frame,...input});
    step(state,input);
    if(before!==state.tick&&state.at===state.tick)events.push([state.tick,state.signal,state.armor,state.heart,state.hp]);
  }
  assert.equal(state.result,'win');
  return {events,inputs};
}

async function delta(page,a,b) {
  if(a.equals(b))return 0;
  return page.evaluate(async encoded=>{
    const [x,y]=await Promise.all(encoded.map(async data=>{
      const image=await createImageBitmap(new Blob([Uint8Array.fromBase64(data)],{type:'image/png'}));
      const ctx=new OffscreenCanvas(640,280).getContext('2d');
      ctx.drawImage(image,0,-38,640,424);image.close();
      return ctx.getImageData(0,0,640,280).data;
    }));
    let count=0;
    for(let i=0;i<x.length;i+=4)if(Math.max(Math.abs(x[i]-y[i]),Math.abs(x[i+1]-y[i+1]),Math.abs(x[i+2]-y[i+2]))>2)count++;
    return count;
  },[a,b].map(b=>b.toString('base64')));
}

export async function inspectCombat(page,url,out) {
  const errors=[], results=[], replay=trace();
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
  page.on('console',m=>{if(m.type()==='error'||/INVALID_OPERATION|Shader Error/.test(m.text()))errors.push(m.text())});
  await page.goto(url);
  const canvas=page.locator('canvas'), key=code=>page.keyboard.press(code);
  const state=()=>canvas.evaluate(async el=>{
    await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
    return {...el.dataset};
  });
  async function start(name){
    await page.locator(`canvas[data-scene="${name}"]`).waitFor();
    await page.locator('main canvas:not([data-scene])').waitFor({state:'detached'});
    assert.equal(await canvas.count(),1);
    if(results.length)assert.equal(await page.locator('main').getAttribute('data-released'),'true');
  }
  const shot=async suffix=>{
    await state();
    return canvas.screenshot({path:join(out,suffix+'.png')});
  };
  async function forward(count){
    while(count>=10){await key('Shift+Period');count-=10}
    while(count-->0)await key('Period');
  }
  for(const name of ['kiln','tide']){
    await start(name);
    const timing=await canvas.evaluate(async el=>{
      const gl=el.getContext('webgl2'),info=gl.getExtension('WEBGL_debug_renderer_info');
      const frames=[];
      let last=await new Promise(requestAnimationFrame);
      for(let i=0;i<36;i++){
        const now=await new Promise(requestAnimationFrame);frames.push(now-last);last=now;
      }
      frames.sort((a,b)=>a-b);
      return {renderer:gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER),frames:frames.length,
        width:el.width,height:el.height,medianMs:frames[18],p95Ms:frames[34],tick:Number(el.dataset.tick)};
    });
    assert(timing.tick>0&&timing.medianMs>0);
    await key('Shift+Enter');
    const baseline=await state();assert.equal(baseline.tick,'0');
    await shot(name+'-idle');
    const comparisons={}, impacts=[];
    for(const [tick,event,armor,heart,hp] of replay.events){
      await key('n');const view=await state();
      assert.deepEqual([+view.tick,view.event,...view.status.split(' ').slice(4,7).map(Number)],[tick,event,armor,heart,hp]);
      assert.equal(view.feet,baseline.feet);
      assert(JSON.parse(view.feet).every(([,y])=>y===294));
      if(event==='floor')assert.equal(view.back,'1');
      if(event==='evade'){
        assert.equal(view.effects,'0');assert.equal(view.back,'0');
        if(tick===414)await shot(name+'-evade');
      }
      if(['break','dent','cut','win'].includes(event)){
        assert.equal(view.contact,view.tip);assert(+view.effects>0);
        const [x,y]=view.contact.split(',').map(Number),[u,v]=view.core.split(',').map(Number);
        const gap=Math.hypot(x-u,y-v);
        assert(gap<=22,`${name} ${event} tip ${view.tip} core ${view.core}`);
        impacts.push({tick,event,tip:view.tip,core:view.core,gap});
      }
      if(event==='break'){
        const base=await shot(name+'-break');
        for(const [code,label] of [['f','fx'],['g','depth'],['h','lighting']]){
          await key(code);
          comparisons[label]=await delta(page,base,await shot(`${name}-no-${label}`));
          assert(comparisons[label]>20,`${name} ${label} invisible`);
          await key(code);
        }
        await forward(+view.freeze);
        comparisons.restored=await delta(page,base,await shot(name+'-restored'));
        assert.equal(comparisons.restored,0);assert.equal((await state()).tick,view.tick);
        await forward(10);
        const pieces=await shot(name+'-shards');
        assert(await delta(page,base,pieces)>100);
      }
    }
    assert.match((await state()).status,/0 0 3 win$/);
    await forward(92);await shot(name+'-win');
    // Identical legal input sequence with the three optional passes hidden.
    for(const k of ['f','g','h','Shift+Enter'])await key(k);
    for(const [tick,event] of replay.events){await key('n');const view=await state();assert.deepEqual([+view.tick,view.event],[tick,event])}
    assert.match((await state()).status,/0 0 3 win$/);
    for(const k of ['f','g','h','Shift+r','j','n'])await key(k);
    const miss=await state();assert.equal(miss.event,'miss');assert.equal(miss.effects,'0');
    await key('Shift+r');await page.keyboard.down('d');await key('n');
    const hurt=await state();assert.equal(hurt.event,'hurt');
    await key('n');await key('n');await page.keyboard.up('d');
    assert.match((await state()).status,/0 lost$/);
    await key('Shift+r');await page.keyboard.down('d');await forward(+hurt.tick-10);
    assert.match((await state()).status,/slam/);
    await key('j');await forward(9);assert.match((await state()).status,/strike/);
    await key('Period');await page.keyboard.up('d');
    const stopped=await state();assert.match(stopped.status,/hurt hammer slam 2 5 2/);assert.equal(stopped.event,'hurt');
    await shot(name+'-interrupt');
    const revisions=[];
    await key('y');
    for(const [hammer,frame] of [['original',66],['recovery',66],['late',67]]){
      if(hammer!=='original')await key('t');
      const before=await state();
      assert.equal(before.hammer,hammer);assert.equal(before.input,'66');
      if(frame===67){assert.equal(before.event,'');assert.equal(before.effects,'0');await key('Period')}
      const view=await state();
      assert.deepEqual([+view.input,view.event,+view.age],[frame,'dent',frame-44]);
      assert.equal(view.contact,view.tip);assert(+view.effects>0);
      assert.match(view.history,/45 按下J .*45 起手J/);
      revisions.push({hammer,frame,tip:view.tip,history:view.history});
      await shot(`${name}-${hammer}`);
    }
    assert.equal(new Set(revisions.map(r=>r.tip)).size,1);
    await key('y');await key('Period');
    assert.equal((await state()).event,'miss');
    await key('t');assert.equal((await state()).event,'dent');
    await key('y');const early=await state();assert.match(early.history,/163 挥空/);
    await key('t');await key('t');const late=await state();
    assert.match(late.history,/164 打断J/);assert.equal(late.contact,'');assert.equal(late.event,'hurt');
    await key('y');assert.match((await state()).history,/56 撤招K/);
    await key('y');assert.match((await state()).history,/66 过期K/);
    await key('y');assert.match((await state()).history,/90 过期J/);
    await key('t');const repeat=await state();assert.match(repeat.history,/89 起手J/);
    await shot(`${name}-buffer`);
    await key('Shift+y');
    await page.waitForFunction(()=>{
      const {input,paused,drill}=document.querySelector('canvas').dataset;
      return paused==='false'&&drill==='连按'&&+input>45;
    });
    await key('Shift+Enter');
    results.push({name,timing,impacts,comparisons,replay,interruptedAt:stopped.tick,revisions,repeat:repeat.history});
    assert.deepEqual(errors,[]);
    await key('m');
    if(name==='kiln'){
      // Locator retries can span the entire 360 ms reveal. Observe every animation frame.
      await page.waitForFunction(()=>document.querySelector('canvas[data-passage="arrive"]'));
      await key('Space');
      const cover=page.locator('canvas[data-passage][data-paused="true"]');await cover.waitFor();
      await page.screenshot({path:join(out,'passage.png')});
      assert.equal(await page.locator('canvas[data-scene]').getAttribute('data-tick'),'0');
      await key('Space');
    }else await key('Escape');
  }
  await start('kiln');
  await key('y');await key('t');const held=await state();
  await key('m');await key('Escape');await start('tide');
  const other=await state();
  for(const field of ['hammer','input','tick','event','status','freeze','age','drill'])assert.equal(other[field],held[field]);
  assert.equal(other.tip,other.contact);assert(+other.effects>0);
  await page.emulateMedia({reducedMotion:'reduce'});
  await key('m');await start('kiln');
  assert.equal((await state()).input,held.input);
  await key('Shift+Enter');await key('Period');
  assert.equal((await state()).tick,'1');
  await page.setViewportSize({width:375,height:680});
  await page.waitForFunction(()=>{
    const el=document.querySelector('canvas[data-scene]');
    return el?.width===375 && el.height>=389;
  });
  await canvas.click({position:{x:305,y:280}});
  assert.match((await state()).status,/^play/);
  await page.screenshot({path:join(out,'portrait.png')});
  assert.deepEqual(errors,[]);
  return results;
}
