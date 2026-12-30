import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { resolve,join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Record the presented pixels at the native grid. Use the same controls as a visitor.
const out=resolve(import.meta.dirname,'../../test-results/ember-creek');
const browser=await chromium.launch({channel:process.env.E2E_CHANNEL??'msedge'});
try {
  const page=await browser.newPage({viewport:{width:1600,height:900}});
  await page.goto(pathToFileURL(join(out,'index.html')).href+'?review');
  await page.waitForSelector('canvas[data-state]');
  const capture=page.evaluate(async()=>{
    const canvas=document.querySelector('canvas');
    const stream=canvas.captureStream(30),chunks=[];
    const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:8_000_000});
    recorder.ondataavailable=e=>chunks.push(e.data);
    const end=new Promise(done=>{recorder.onstop=done;});
    recorder.start();
    const start=performance.now();
    let underway=false;
    for(;;){
      const t=await new Promise(requestAnimationFrame),state=JSON.parse(canvas.dataset.state);
      if(state.stop>=0) underway=true;
      if(underway && state.stop<0) break;
      if(t-start>26000) throw Error('Tour did not finish');
    }
    recorder.stop(); await end; stream.getTracks().forEach(track=>track.stop());
    const reader=new FileReader(),result=new Promise(done=>reader.onload=()=>done(reader.result));
    reader.readAsDataURL(new Blob(chunks));
    return (await result).split(',')[1];
  });
  await page.waitForFunction(()=>JSON.parse(document.querySelector('canvas').dataset.state).time>=3.4);
  await page.keyboard.press('p');
  writeFileSync(join(out,'tour.webm'),Buffer.from(await capture,'base64'));
} finally { await browser.close(); }
