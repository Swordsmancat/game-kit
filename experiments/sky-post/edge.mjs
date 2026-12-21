import { chromium } from 'playwright';
import { readFileSync,writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { bundleGame } from '../field-trial/stage.mjs';
const [tag='pre', mode='timed', route=tag]=process.argv.slice(2);
const root='test-results/field-trial-01/sky-post/';
const prefix=`${root}${tag}-${mode}`;
const html=tag==='V1'||tag==='V2'?readFileSync(`${root}${tag}/index.html`,'utf8'):await bundleGame('experiments/sky-post');
const {steps}=JSON.parse(readFileSync(`${root}${route}-plan.json`,'utf8'));
const browser=await chromium.launch({channel:'msedge'});
const log={browser:browser.version(),tag,route,mode,viewport:[800,560],events:[],frames:[],errors:[],network:[]};
try {
  const page=await browser.newPage({viewport:{width:800,height:560},hasTouch:true});
  page.on('pageerror',e=>log.errors.push(String(e)));
  page.on('request',r=>log.network.push(r.url()));
  await page.setContent('<style>*{margin:0;border:0}</style><iframe width="800" height="560" sandbox="allow-scripts"></iframe>');
  if(mode!=='live'){
    await page.clock.install({time:new Date('2025-01-01T00:00:00Z')});
    await page.clock.pauseAt(new Date('2025-01-01T00:00:01Z'));
  }
  await page.locator('iframe').evaluate((el,src)=>{el.srcdoc=src;},html);
  const frame=page.frames()[1];
  await frame.waitForSelector('canvas',{state:'attached'});
  await frame.evaluate(()=>{
    window.events=[];
    for(const name of ['pointerdown','pointerup','pointercancel','keydown','keyup'])document.addEventListener(name,e=>{
      window.events.push({type:e.type,at:performance.now(),x:e.clientX,y:e.clientY,device:e.pointerType,id:e.pointerId,buttons:e.buttons,key:e.code,stamp:e.timeStamp});
    },true);
  });
  async function wait(ms){
    if(mode==='live') {await page.waitForTimeout(ms);return;}
    while(ms>0){const n=Math.min(160,ms);await page.clock.fastForward(n);ms-=n;}
  }
  async function shot(name){
    await page.screenshot({path:`${prefix}-${name}.png`});
    const data=await frame.evaluate(()=>{
      const g=document.querySelector('canvas').getContext('2d');
      const title=g.getImageData(260,158,280,58).data;
      let red=0,navy=0;
      for(let i=0;i<title.length;i+=4){
        if(title[i]===217&&title[i+1]===62&&title[i+2]===51)red++;
        if(title[i]===33&&title[i+1]===61&&title[i+2]===88)navy++;
      }
      return {time:performance.now(),red,navy};
    });
    log.frames.push({name,...data});return data;
  }
  await wait(400);await shot('start');
  if(mode!=='live'){
    await page.touchscreen.tap(757,36);await wait(100);await shot('mute');await page.mouse.click(757,36);
    await page.mouse.click(400,485);await page.mouse.move(340,312);await page.mouse.down();await wait(680);await shot('ascent');await page.mouse.up();
    await wait(340);await shot('release');
    await page.mouse.click(698,38);await wait(480);await shot('pause');
    await page.mouse.click(401,311);await wait(360);await shot('resume');
    await page.mouse.click(697,38);await wait(400);await page.mouse.click(399,390);await wait(360);await shot('restart');
    await wait(23200);await shot('nightfall');await wait(1040);const loss=await shot('loss');assert(loss.navy>200);
    await page.mouse.click(402,433);
  }else await page.mouse.click(400,485);
  await page.mouse.move(361,295);
  const start=await frame.evaluate(()=>window.events.filter(e=>e.type==='pointerdown').at(-1).at);
  let ms=0,down=false;
  for(const {action} of steps){
    if(down!==(action.kind==='hold')){
      down=!down;
      if(down)await page.mouse.down();else await page.mouse.up();
    }
    const end=ms+action.ticks*20;
    if(mode==='live'){
      const remaining=await frame.evaluate(deadline=>deadline-performance.now(),start+end);
      if(remaining>0)await wait(remaining);
    }else{
      for(const point of [900,1960,2200,2480,6000,7800,8450,11000,15300,16800,20500,21780,24000]) if(ms<point&&point<=end){
        await wait(point-ms);ms=point;await shot(`t${point}`);
      }
      await wait(end-ms);
    }
    ms=end;
  }
  if(down)await page.mouse.up();
  if(mode!=='live'&&ms>=24000) {await wait(300);await shot('throw');ms+=300;}
  await wait(25400-ms);
  const end=await shot('finish');
  log.events=await frame.evaluate(()=>window.events);log.deliveryTitleVisible=end.red>200;
  if(log.deliveryTitleVisible){
    await page.mouse.click(400,438);await wait(250);await shot('replay');
  }
  log.events=await frame.evaluate(()=>window.events);
  assert.equal(log.errors.length,0);assert.equal(log.network.length,0);
  if(route==='miss'&&tag==='V1')assert(end.navy>200&&!log.deliveryTitleVisible,'expected the original missed flight to time out');
  else assert(log.deliveryTitleVisible,'route did not display delivered title');
}finally{
  writeFileSync(`${prefix}.json`,JSON.stringify(log,null,2));
  console.log(log.tag,log.mode,log.events.length,log.frames.at(-1),log.deliveryTitleVisible,log.errors);
  await browser.close();
}
