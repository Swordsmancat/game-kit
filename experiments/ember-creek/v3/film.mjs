import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { resolve,join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const out=resolve(import.meta.dirname,'../../../test-results/ember-creek-v3');
const browser=await chromium.launch({channel:process.env.E2E_CHANNEL??'msedge'});
try {
  const page=await browser.newPage({viewport:{width:1880,height:800}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(pathToFileURL(join(out,'index.html')).href+'?review&still');
  await page.waitForSelector('canvas[data-state]');
  await page.keyboard.press('u');
  await page.waitForFunction(()=>document.querySelector('canvas').soundtrack?.active);
  const capture=page.evaluate(async ()=>{
    const c=document.querySelector('canvas'),chunks=[],stream=c.captureStream(30);
    const sound=c.soundtrack.getAudioTracks()[0];stream.addTrack(sound);
    const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9,opus',videoBitsPerSecond:14_000_000,audioBitsPerSecond:192000});
    const end=new Promise(done=>{recorder.onstop=done;});
    recorder.ondataavailable=e=>chunks.push(e.data);
    const cues=[[.24,'approach'],[2.39,'stand'],[3.22,'brace'],[3.46,'reach'],[3.62,'contact'],[3.93,'broken'],[4.77,'reflection'],[5.51,'look'],[6.39,'eave'],[7.43,'reveal'],[9.58,'ford'],[10.54,'crossing'],[11.93,'embers'],[13.3,'arrival'],[15.56,'camp']];
    const frames=[],states={},images={};
    await new Promise(resolve=>window.addEventListener('keydown',resolve,{once:true}));
    recorder.start();
    const start=performance.now();
    for(;;){
      const time=await new Promise(requestAnimationFrame),s=JSON.parse(c.dataset.state);
      frames.push(s.elapsed);
      if(cues.length&&s.elapsed>=cues[0][0]){
        const [,name]=cues.shift();
        states[name]=s;images[name]=c.toDataURL('image/png').split(',')[1];
      }
      if(s.elapsed>=16.8)break;
      if(time-start>24000)throw Error('Paused during recording');
    }
    recorder.stop();await end;stream.getVideoTracks()[0].stop();
    const reader=new FileReader(),result=new Promise(done=>{reader.onload=()=>done(reader.result);});
    reader.readAsDataURL(new Blob(chunks));
    return {images,states,frames,video:(await result).split(',')[1]};
  });
  await page.keyboard.press('p');
  const {images,states,frames,video}=await capture;
  writeFileSync(join(out,'tour.webm'),Buffer.from(video,'base64'));
  for(const [name,data] of Object.entries(images))writeFileSync(join(out,name+'.png'),Buffer.from(data,'base64'));
  const {approach,stand,brace,reach,contact,broken,reflection,look,eave,reveal,ford,crossing,arrival,camp}=states;
  assert.ok(approach.moving&&stand.sit===0&&brace.sit>0&&reach.contacts===0);
  assert.equal(contact.contacts,1);assert.equal(reflection.contacts,1);assert.equal(look.contacts,1);
  for(const s of [stand,brace,reach,contact,broken,reflection,look]){
    assert.deepEqual(s.pose,stand.pose);assert.ok(s.light.y>1&&s.sound&&!s.fire);
  }
  assert.ok(reflection.gaze===0&&look.gaze===1&&eave.gaze===1);
  assert.ok(Math.abs(reveal.light.x)<1&&Math.abs(reveal.light.y)<1&&reveal.sit===1);
  assert.ok(ford.contacts>1&&crossing.contacts>ford.contacts&&!crossing.fire);
  assert.ok(arrival.fire&&camp.sit===1&&camp.fire&&!camp.moving&&camp.contacts===arrival.contacts);
  assert.ok(Math.hypot(camp.foot.x-3.22,camp.foot.z+1.04)<.01);
  assert.ok(Object.values(states).every(s=>s.night===approach.night));
  assert.deepEqual(errors,[]);
  const intervals=frames.slice(1).map((v,i)=>v-frames[i]).sort((a,b)=>a-b);
  const record={frames:frames.length,medianMs:1000*intervals[Math.floor(intervals.length/2)],maxMs:1000*intervals.at(-1)};
  console.log(record,'Water contacts',camp.contacts,'Toe at',contact.latestContact);
  writeFileSync(join(out,'sequence.json'),JSON.stringify({record,states,errors},null,2));
} finally {await browser.close();}
const encode=spawnSync(process.env.FFMPEG??'ffmpeg',['-loglevel','error','-y','-i',join(out,'tour.webm'),'-vf','fps=30,scale=1880:800:flags=neighbor,format=yuv420p','-c:v','libx264','-crf','15','-preset','fast','-c:a','aac','-b:a','192k','-af','afade=t=out:st=16.05:d=0.7','-movflags','+faststart',join(out,'tour.mp4')],{stdio:'inherit'});
if(encode.error)throw encode.error;
assert.equal(encode.status,0);
