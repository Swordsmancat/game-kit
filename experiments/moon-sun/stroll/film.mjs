import { chromium } from '@playwright/test';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import { launch,root } from '../build.mjs';

// Capture the game canvas without the surrounding controls. No synthetic state,
// changes of playback rate, cuts, or edits to the simulation clock.
const out=join(root,'test-results/moon-sun-stroll');
const browser=await chromium.launch(launch);
const page=await browser.newPage({viewport:{width:1366,height:920}});
page.setDefaultTimeout(15000);
const wait=selector=>page.waitForSelector('canvas'+selector);
const tap=async (x,y)=>{
  const c=await page.locator('canvas').evaluate(el=>{
    const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height,...el.dataset.camera.split(',').map(Number)];
  });
  await page.mouse.click(c[0]+(x-c[4])*c[2]/c[6],c[1]+(y-c[5])*c[3]/c[7]);
};
const frames=n=>page.evaluate(async n=>{while(n-->0) await new Promise(requestAnimationFrame);},n);
try {
  await page.goto(pathToFileURL(join(out,'index.html')).href);await wait('[data-room=court]');
  const recording=await page.evaluateHandle(()=>{
    const canvas=document.querySelector('canvas');
    const stream=canvas.captureStream(30);
    const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:8500000});
    const chunks=[];recorder.ondataavailable=e=>chunks.push(e.data);
    const done=new Promise(resolve=>recorder.onstop=()=>{
      const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);
      reader.readAsDataURL(new Blob(chunks));
    });
    recorder.start();return {recorder,done};
  });
  await frames(54);await tap(730,566);await wait('[data-motion=watch]');
  await page.keyboard.press('3');await frames(163);await page.keyboard.press('2');await frames(14);
  await tap(822,380);await wait('[data-off="2"]');await frames(64);
  await page.keyboard.press('e');await wait('[data-off="0"]');await frames(57);
  await tap(858,245);await wait('[data-motion=sit]');await frames(112);
  await page.keyboard.press('1');await frames(32);await tap(602,407);await wait('[data-motion=walk]');
  await frames(205);await page.keyboard.press('2');await wait('[data-height="0.80"]');await frames(29);
  const data=await recording.evaluate(({recorder,done})=>{recorder.stop();return done;});
  const clip=Buffer.from(data,'base64');writeFileSync(join(out,'stroll.webm'),clip);
  console.log('Captured',clip.length,'bytes from the outdoor route.');
} finally {await browser.close();}
