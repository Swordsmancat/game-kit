import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { readFileSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { root,bundle } from '../build.mjs';

const out=join(root,'test-results/moon-sun-stroll');
const read=key=>JSON.parse(readFileSync(join(out,'art',key+'.json'),'utf8'));
const garden=read('garden'), chapel=read('chapel');
const {outputFiles}=await build({...bundle,format:'esm',entryPoints:[join(import.meta.dirname,'src/core/walk.ts')]});
const {Walk,skies}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const proof=[];
for(const sky of skies) {
  const g=new Walk(garden,chapel);g.sky=sky;
  const levels=new Set(),poses=new Set(),actions=[];
  const state=()=>`${sky} ${g.pos} ${g.nearby()?.action} room:${g.room} sitting:${g.sitting} watch:${g.watching}`;
  function step(dx=0,dy=0) {
    g.update(dx,dy);
    if(g.sitting<0) assert(g.ground.free(...g.pos),state());
    if(!g.room) levels.add(g.elevation);
    if(g.moving) poses.add(g.frame);
  }
  function tap(x,y) {
    g.tap(x,y);
    for(let n=0;n<1000;n++) {
      step();
      if(!g.path.length&&!g.crossing) {actions.push({tap:[x,y],at:[...g.pos],area:g.room?'hall':g.covered?'porch':'court',action:g.nearby()?.action});return;}
    }
    assert.fail(`route timeout ${state()}`);
  }
  assert(g.outside.free(...garden.spawn));
  for(const [x,y] of garden.lamps)assert(!g.outside.free(x,y));
  assert(!g.outside.free(736.5,250.5));assert(!g.outside.free(644,405));
  assert(!g.outside.free(501,402));assert(!g.outside.free(737,533));
  for(const [i,b] of garden.benches.entries()) {
    assert(g.outside.free(...b.approach),`approach ${i} ${b.approach}`);
    tap(b.center[0],b.center[1]-26);assert.equal(g.sitting,i,state());assert(!g.wet);assert(g.covered);
    if(i===0)g.act();else step(-1,1);
    assert.equal(g.sitting,-1);assert(g.outside.free(...g.pos));
  }
  tap(730,551);assert(g.watching,state());assert.equal(g.wet,sky==='rain'||sky==='night');
  tap(823,501);assert(g.watching,state());assert.equal(g.off,0);
  for(let i=0;i<42;i++)step(1,1);
  assert(!g.watching);assert(!g.room);
  for(let i=0;i<24;i++)step(-1,-1);
  step();assert(!g.moving);assert.equal(g.direction,5);
  if(sky!=='sun'){
    tap(822,382);assert.equal(g.off,2,state());g.act();assert.equal(g.off,0);
    tap(252,350);assert.equal(g.off,1,state());g.act();assert.equal(g.off,0);
    tap(97,317);assert(g.pos[0]<170,state());
    tap(736,445);assert(g.pos[0]>696,state());
  }
  tap(601,407);assert(g.room,state());assert.deepEqual(g.pos,chapel.spawn);
  for(let i=0;i<90;i++)step();assert(g.room);
  tap(384,181);assert.equal(g.rings,1,state());
  tap(123,323);assert(g.pos[0]<170,state());
  tap(648,324);assert(g.pos[0]>611,state());
  tap(...chapel.exit);assert(!g.room,state());assert.deepEqual(g.pos,garden.door);
  for(let i=0;i<90;i++)step();assert(!g.room);
  const descending=new Set();
  for(let i=0;i<60;i++) {step(1,1);descending.add(g.elevation);}
  for(let i=0;i<6;i++)assert(descending.has(i*.16),`step ${i},${state()}`);
  assert.equal(poses.size,8);
  tap(737,462);assert(!g.room&&g.pos[0]>730,state());
  const result={sky,levels:[...levels],poses:[...poses],descending:[...descending],actions};
  proof.push(result);console.log(sky,actions.length,'trips',result.descending);
}
writeFileSync(join(out,'proof/routes.json'),JSON.stringify(proof,null,2));
