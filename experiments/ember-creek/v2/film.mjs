import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { resolve,join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out=resolve(import.meta.dirname,'../../../test-results/ember-creek-v2');
const browser=await chromium.launch({channel:process.env.E2E_CHANNEL??'msedge'});
try {
  const page=await browser.newPage({viewport:{width:1728,height:972}});
  const url=pathToFileURL(join(out,'index.html')).href;
  for(const [view,duration] of [['tour',14.8],['fixed',6.1]]){
    await page.goto(`${url}?review&still&${view}`);
    await page.waitForSelector('canvas[data-state]');
    // Start from the first presented frame. Only the canvas enters the recording.
    const capture=page.evaluate(async duration=>{
      const canvas=document.querySelector('canvas'),stream=canvas.captureStream(30),chunks=[];
      const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:10_000_000});
      recorder.ondataavailable=e=>chunks.push(e.data);
      const end=new Promise(done=>{recorder.onstop=done;});
      recorder.start();
      const start=performance.now();
      while(JSON.parse(canvas.dataset.state).elapsed<duration){
        const time=await new Promise(requestAnimationFrame);
        if(time-start>duration*2000+2000)throw Error('Recording exceeded expected play time');
      }
      recorder.stop();await end;stream.getTracks().forEach(track=>track.stop());
      const reader=new FileReader(),result=new Promise(done=>reader.onload=()=>done(reader.result));
      reader.readAsDataURL(new Blob(chunks));return (await result).split(',')[1];
    },duration);
    await page.keyboard.press('Space');
    const file=join(out,view+'.webm');writeFileSync(file,Buffer.from(await capture,'base64'));console.log(file);
  }
} finally {await browser.close();}
