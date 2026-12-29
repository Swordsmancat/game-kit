// npm run verify:pixel-environment -- [--model hall.glb] [--sdk candidate/manifest.json] [--out NEW_DIR]
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { verifyStage } from './verify-environment-stage.mjs';

const {values} = parseArgs({ options:{ model:{type:'string'}, sdk:{type:'string'}, out:{type:'string'},
  scenes:{type:'string'}, port:{type:'string',default:'5286'} } });
const root=resolve(import.meta.dirname,'..');
const pipeline=join(root,'tools/asset-pipelines');
const base=join(root,'test-results/pixel-environment');
mkdirSync(base,{recursive:true});
const dir = values.out ? resolve(values.out) : mkdtempSync(join(base,'check-'));
if (values.out) mkdirSync(dir);
const scenes = values.scenes ? resolve(values.scenes) : dir;
const names = values.model ? ['bridge','court'] : ['bridge'];
const file = (...parts) => join(dir,...parts);
const read = path => JSON.parse(readFileSync(path,'utf8'));
const python = process.platform==='win32'?'python':'python3';
const render = (name,out,...args) => execFileSync(python,['-B',join(pipeline,'pixel-b/render.py'),
  '--environment',name,'--out',file(out),...args],{stdio:['ignore','pipe','inherit']});
console.log('Pixel B evidence',dir);
const report={scenes:{},sdk:values.sdk??null};
for (const name of names) {
  const args = name==='court' ? ['--model',resolve(values.model)] : [];
  if (!values.scenes) {
    render(name,name,...args);
    render(name,name+'-hidden',...args,'--lamp','hidden');
    render(name,name+'-restored',...args,'--lamp','edge');
  }
  const edge=join(scenes,name), moved=join(scenes,name+'-hidden');
  const scene=read(join(edge,'scene.json'));
  for(const layer of ['scene.json','look.json','projection.json',...Object.values(scene.files)]) {
    assert(readFileSync(join(edge,layer)).equals(readFileSync(join(edge+'-restored',layer))),`Restore mismatch: ${name}/${layer}`);
  }
  const before=read(join(edge,'projection.json')), after=read(join(moved,'projection.json'));
  assert(before.west.clear>0 && before.west.flatPixels>0 && before.fixed.clear>0);
  assert.equal(after.west.clear,0); assert.equal(after.west.flatPixels,0);
  assert.equal(after.fixed.flatPixels,before.fixed.flatPixels);
  assert(name==='bridge'? after.west.behindQuay>0 : after.west.behindLowWall>0);
  execFileSync(python,['-B','-c',`
import numpy as np, sys
from PIL import Image
from pathlib import Path
before, after = [np.asarray(Image.open(Path(p)/'pool-lamps.png')) for p in sys.argv[1:]]
assert before[:,:,0].any() and not after[:,:,0].any()
assert before[:,:,1].any() and np.array_equal(before[:,:,1],after[:,:,1])
`,edge,moved]);
  report.scenes[name]={width:scene.width,height:scene.height,projected:before.west.flatPixels,
    hidden:after.west.flatPixels,fixed:before.fixed.flatPixels,restored:true};
  console.log(name,report.scenes[name]);
}
const url=`http://127.0.0.1:${values.port}/`;
const server=spawn(process.execPath,[join(pipeline,'pixel-studio/serve.mjs'),'--port',values.port,
  ...names.flatMap(name=>['--environment',join(scenes,name,'scene.json')])],{stdio:['ignore','pipe','inherit']});
let browser;
try {
  await new Promise((ready,fail)=>{
    server.once('error',fail); server.once('exit',code=>fail(new Error(`Studio exited ${code}`)));
    server.stdout.on('data',chunk=>{if(String(chunk).includes(url))ready();});
  });
  const channel=process.env.E2E_CHANNEL??'msedge';
  browser=await chromium.launch({...(channel==='bundled'?{}:{channel}),args:['--enable-precise-memory-info']});
  report.browser=browser.version();
  report.stage=await verifyStage(browser,url,dir,names,values.sdk,scenes);
  const page=await browser.newPage({viewport:{width:1440,height:960}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const click=id=>page.click('#'+id);
  const save=async (id,name)=>{
    const pending=page.waitForEvent('download'); await click(id); await (await pending).saveAs(file(name));
  };
  const ready=async()=>{
    await page.waitForSelector('#environmentCanvas');await page.waitForSelector('#busy',{state:'hidden'});
    if(await page.getAttribute('#envPlay','aria-pressed')==='true')await click('envPlay');
    await click('envRestart');
  };
  const pixels=()=>page.locator('#environmentCanvas').evaluate(c=>c.toDataURL());
  await page.goto(url+'#environment'); await ready();
  for(const [i,name] of names.entries()) {
    if(i) {await page.selectOption('#environmentScene',String(i));await ready();}
    const first=await pixels();
    await click('envStep');assert.notEqual(await pixels(),first);
    await page.click('[data-env-mode=original]'); const original=await pixels();
    await page.click('[data-env-mode=water]');const water=await pixels();assert.notEqual(original,water);
    await page.click('[data-env-mode=full]');assert.notEqual(await pixels(),water);
    for(const sky of ['sun','rain','after','night']) {
      await page.click(`[data-env-sky=${sky}]`);
      assert.equal(await page.getAttribute('#environmentCanvas','data-sky'),sky);
    }
    await click('envRestart');assert.equal(await pixels(),first);
    await page.click('[data-env-lamp="0"]');assert.notEqual(await pixels(),first);
    await page.click('[data-env-lamp="0"]');assert.equal(await pixels(),first);
    await page.screenshot({path:file(name+'-studio.png')});
  }
  const selected=names.at(-1);
  const first=await pixels();
  await page.locator('#envWater-wave').press('Home');
  await page.selectOption('#envDirection','-1');
  await page.click('[data-env-toggle=rain]');
  const edited=await pixels();assert.notEqual(edited,first);
  await click('compare');assert.equal(await pixels(),first); await click('compare');assert.equal(await pixels(),edited);
  await save('save','edited.json'); await save('png','edited.png');
  const look=read(file('edited.json'));
  assert.equal(look.wave,0);assert.equal(look.direction,-1);assert.equal(look.rain,false);
  await click('reset');assert.equal(await pixels(),first);
  await page.setInputFiles('#file',file('edited.json'));
  await page.getByText('已导入配方，可撤销。').waitFor();assert.equal(await pixels(),edited);
  await click('undo');assert.equal(await pixels(),first);await click('redo');assert.equal(await pixels(),edited);
  await page.setInputFiles('#file',{name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...look,wind:7}))});
  await page.locator('#notice').filter({hasText:'未导入'}).waitFor();assert.equal(await pixels(),edited);
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:file('narrow.png'),fullPage:true});
  assert.deepEqual(errors,[]);
  const source=join(scenes,selected,'scene.json');
  render(source,'repacked','--look',file('edited.json'));
  const packed=read(file('repacked/scene.json'));
  assert.deepEqual(packed,{...read(source),look});
  writeFileSync(file('bad.json'),JSON.stringify({...look,wind:7}));
  assert.throws(()=>execFileSync(python,['-B',join(pipeline,'pixel-b/render.py'),'--environment',source,
    '--look',file('bad.json'),'--out',file('invalid')],{stdio:'pipe'}),/wind/);
  const pixelChecks=execFileSync(python,['-B','-c',`
from pathlib import Path
from PIL import Image
import json, numpy as np, sys
root, sources = map(Path,sys.argv[1:3])
result = {}
for name in sys.argv[3:]:
    src = sources/name
    scene = json.loads((src/'scene.json').read_text('utf8'))
    def rgb(path): return np.asarray(Image.open(path).convert('RGB'))
    water = np.zeros((scene['height'],scene['width']),bool)
    water[scene['pool']['top']:] = rgb(src/'pool-bed.png')[:,:,0]>0
    for sky in ('sun','rain','after','night'):
        a,b,c = [rgb(root/f'{name}-{sky}-{k}.png') for k in 'ABC']
        assert np.array_equal(a,rgb(src/(sky+'.png')))
        assert np.array_equal(a[~water],b[~water]), (name,sky,'out-of-pool changes')
        assert np.any(a[water]!=b[water]), (name,sky,'water unchanged')
        result[name+'-'+sky] = [int((a!=b).any(2).sum()),int((b!=c).any(2).sum())]
for png in (root/'repacked').glob('*.png'):
    assert np.array_equal(np.asarray(Image.open(png)),np.asarray(Image.open(sources/sys.argv[-1]/png.name))),png.name
print(json.dumps(result))
`,dir,scenes,...names]);
  report.pixelChanges=JSON.parse(pixelChecks);
  report.studio={edited:look,reimport:true,undo:true,redo:true,narrow:true,invalidRejected:true};
  writeFileSync(file('verification.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
} finally {
  await browser?.close(); server.kill();
}
