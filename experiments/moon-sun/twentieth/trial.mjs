import {build} from 'esbuild';
import {chromium} from '@playwright/test';
import {join} from 'node:path';
import {writeFileSync} from 'node:fs';
import {launch,bundle} from '../build.mjs';
import {shaderHash} from './build.mjs';
import {out} from './hook.mjs';

const browser=await chromium.launch(launch);
try {
  const page=await browser.newPage();
  const errors=[];
  page.on('console',m=>{if(m.type()==='error'||/INVALID_|Shader Error|GL_ERROR|CONTEXT_LOST/.test(m.text()))errors.push(m.text());});
  const code=await build({...bundle,entryPoints:[join(import.meta.dirname,'fixture.ts')],globalName:'fixture'});
  await page.addScriptTag({content:code.outputFiles[0].text});
  const {frames,...meta}=await page.evaluate(()=>fixture.run());
  if(errors.length)throw Error(errors.join('\n'));
  writeFileSync(join(out,'fixture-input.json'),JSON.stringify({shaderHash,...meta}));
  writeFileSync(join(out,'fixture.rgba'),Buffer.concat(frames.map(frame=>Buffer.from(frame,'base64'))));
}finally{await browser.close();}
