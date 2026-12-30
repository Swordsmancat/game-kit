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
  const results=await page.evaluate(()=>fixture.run());
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify(results));
  for(const {scores:[input,,clean]} of results.results){
    for(const key of ['line','stroke','diagonal','seam'])assert.equal(clean[key],0,key);
    assert(clean.dots<input.dots && clean.rough<input.rough && clean.backsteps<input.backsteps);
  }
  mkdirSync(out,{recursive:true});
  writeFileSync(join(out,'fixture.json'),JSON.stringify(results,null,2)+'\n');
}finally{await browser.close();}
