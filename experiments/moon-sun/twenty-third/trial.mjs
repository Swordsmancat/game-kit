import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium} from '@playwright/test';
import {join} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {launch,bundle} from '../build.mjs';
import {out} from './hook.mjs';

const browser=await chromium.launch(launch);
try {
  const page=await browser.newPage();
  const errors=[];
  page.on('console',m=>{if(m.type()==='error'||/INVALID_|Shader Error|GL_ERROR|CONTEXT_LOST/.test(m.text()))errors.push(m.text());});
  const code=await build({...bundle,entryPoints:[join(import.meta.dirname,'fixture.ts')],globalName:'fixture'});
  await page.addScriptTag({content:code.outputFiles[0].text});
  const report=await page.evaluate(()=>fixture.run());
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify(report));
  assert.deepEqual(report.run.map(row=>row.age),[1,2,3,1,1,1,1]);
  assert.equal(report.reset,1);
  for(const r of report.run){
    assert.equal(r.straight,255);assert.equal(r.rod,255);assert.equal(r.emitter,255);
    assert.equal(r.short,report.run[0].short,'no history penalty on a regular short stroke');
  }
  for(const i of [0,2])assert(report.run[i].bump<128 && report.run[i].inward>128,'supported step moves inward');
  for(const i of [1,3,4,5,6])assert.equal(report.run[i].inward,0,'new or unmatched step must not move');
  for(const shape of report.shapes){
    for(const key of ['halfPlane','stair','line','wide'])assert.equal(shape[key],0,key);
    assert(shape.smallBefore>0 && shape.smallAfter<shape.smallBefore);
  }
  mkdirSync(out,{recursive:true});
  writeFileSync(join(out,'fixture.json'),JSON.stringify(report,null,2)+'\n');
}finally{await browser.close();}
