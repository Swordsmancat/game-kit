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
  for(const {changed,rough,dots,samples} of report.results){
    for(const [key,count] of Object.entries(changed))assert.equal(count,0,key);
    assert(rough.after<rough.before);
    assert.equal(dots.input,64);
    assert.equal(dots.remaining,0);
    assert.equal(dots.slopeRemaining,0);
    assert(samples.similar.every(value=>value>0 && value<255));
    for(const name of ['contrasting','emissive'])assert.deepEqual(samples[name],[255,255],name);
    for(const name of ['long','thin'])assert.equal(samples[name][0],255,name);
  }
  mkdirSync(out,{recursive:true});
  writeFileSync(join(out,'fixture.json'),JSON.stringify(report,null,2)+'\n');
}finally{await browser.close();}
