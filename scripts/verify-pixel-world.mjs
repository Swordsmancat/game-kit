// One self-contained, offline build of the public example. Exercise the controls as shipped.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { discoverWorkspaceAliases } from './workspaceAliases.mjs';

const root = resolve(import.meta.dirname, '..');
const dir = join(root, 'packages/plugin-pixel-world/example');
const out = join(root, 'test-results/pixel-world');
mkdirSync(out, { recursive:true });
const alias = discoverWorkspaceAliases(root);
const js = await build({entryPoints:[join(dir,'main.ts')], bundle:true, alias, write:false, minify:true, format:'iife', target:'es2022'});
const notice = readFileSync(join(root,'node_modules/three/LICENSE'),'utf8');
const html = readFileSync(join(dir,'index.html'),'utf8').replace('<script type="module" src="./main.ts"></script>',
  () => `<script>/*! ${notice} */\n${js.outputFiles[0].text.replaceAll('</script','<\\/script')}</script>`);
const file = join(out,'index.html');
writeFileSync(file,html);
const channel = process.env.E2E_CHANNEL ?? 'msedge';
const browser = await chromium.launch({...(channel==='bundled' ? {} : {channel})});
const errors=[];
const report = {browser:browser.version(), channel, errors};
try {
  const page = await browser.newPage({viewport:{width:1240,height:835}});
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  page.on('console',m=>{if(m.type()==='error' || /INVALID_|GL_INVALID|Shader Error/.test(m.text())){console.error(m.text());errors.push(m.text());}});
  await page.goto(pathToFileURL(file).href);
  await page.waitForFunction(()=> document.querySelector('output').value || document.getElementById('error').textContent);
  assert.equal(await page.locator('#error').innerText(),'');
  const canvas = page.locator('canvas');
  const shot = name=>canvas.screenshot({path:join(out,name+'.png')});
  const hit = id=>page.locator(`#${id}`).click();
  await hit('pause');
  const day=await shot('day');
  assert.deepEqual(errors,[]);
  await page.screenshot({path:join(out,'controls.png')});
  for(const key of ['rays','wind','lights']) {
    await hit(key);
    const changed=await shot('without-'+key);
    assert(!day.equals(changed),`No visible ${key} response`);
    await hit(key);
    assert(day.equals(await canvas.screenshot()),`Restoring ${key} changed the frozen pose`);
  }
  const sun=page.locator('#sun');
  await sun.press('Home');
  assert(!day.equals(await shot('night')));
  await hit('swing');
  for(let i=0; i<6; i++) {
    const previous=await page.locator('output').innerText();
    await hit('step');
    await page.waitForFunction(old=>document.querySelector('output').innerText!==old,previous);
    if(i===2)await shot('anticipation');
  }
  const slash = await shot('sweep');
  await hit('home');
  const origin = await canvas.screenshot();
  assert(!slash.equals(origin),'Blade swing is missing');
  const rect = await canvas.boundingBox();
  const x=rect.x+rect.width*.63,y=rect.y+rect.height*.65;
  for(const value of ['1','-1']) {
    await page.selectOption('#brush',value);
    await page.mouse.click(x,y);
    assert.notEqual(await page.locator('#hint').innerText(),'选择笔刷后点地面修改高差');
    assert(!origin.equals(await canvas.screenshot()),`Terrain brush ${value} did not change pixels`);
    await hit('undo');
    assert(origin.equals(await canvas.screenshot()),'Terrain reset changed an unrelated pixel');
  }
  await page.selectOption('#brush','0');
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-125,y+26,{steps:3});await page.mouse.up();
  assert(!origin.equals(await shot('rotated')));
  await hit('home');
  await hit('pause');
  await page.keyboard.down('KeyA');
  await page.evaluate(async()=>{for(let i=0;i<7;i++)await new Promise(requestAnimationFrame);});
  await page.keyboard.up('KeyA');
  await hit('pause');
  await shot('moved');
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:join(out,'narrow.png')});
  assert(await page.evaluate(()=> document.documentElement.scrollWidth<=innerWidth));
  await page.goto('about:blank');

  // Isolate the camera and actual depth occlusion from the moving character and leaves.
  const probe = await build({stdin:{resolveDir:root, contents:`
    export { createGameHost } from '@game-kit/core';
    export { createPixelWorldPlugin, PIXEL_WORLD_SERVICE } from '@game-kit/plugin-pixel-world';
    export { BoxGeometry, Mesh, Vector3, Ray } from 'three';`},alias,bundle:true,write:false,format:'iife',globalName:'api'});
  await page.setContent('<div style="width:320px;height:240px"></div>');
  await page.addScriptTag({content:probe.outputFiles[0].text});
  report.readback=await page.evaluate(async()=>{
    const host = api.createGameHost({appId:'projection-proof',storage:null});
    const mount = document.querySelector('div');
    host.use(api.createPixelWorldPlugin({host:mount,width:80,height:60,shadowSize:256,
      view:{x:0,y:0,z:0,yaw:Math.PI/4,elevation:.57,pixelsPerMetre:8},lighting:{rays:0,ink:0}}));
    await host.start();
    const world=host.require(api.PIXEL_WORLD_SERVICE);
    const gl=world.canvas.getContext('webgl2');
    const block=new api.Mesh(new api.BoxGeometry(2,2,2),world.paint({color:0xff5522,emissive:1}));
    world.scene.add(block);
    const {width:w,height:h}=world.canvas;
    const bytes = new Uint8Array(w*h*4);
    function capture(){
      world.render(0);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      let count=0, total=0;
      for(let i=0;i<w*h;i++) if(bytes[i*4]>248 && bytes[i*4+1]<95){count++;total+=i%w;}
      return {count,center:total/count};
    }
    const steps=[];
    for(let i=-3;i<=3;i++) {
      world.view.x = i*Math.SQRT1_2/32;
      world.view.z = -world.view.x;
      steps.push(capture());
    }
    const ray = new api.Ray(), box=world.canvas.getBoundingClientRect();
    world.ray(box.left+box.width/2,box.top+box.height/2,ray);
    const pickDistance=ray.distanceToPoint(new api.Vector3(world.view.x,0,world.view.z));
    const floor=new api.Mesh(new api.BoxGeometry(14,.1,14),world.paint({color:0xc4b89a}));
    floor.position.y=-1.05;world.scene.add(floor);
    world.lighting.sun.set(-1,.8,0);capture();const left=bytes.slice();
    world.lighting.sun.x=1;capture();
    let shadows=0;
    for(let i=0;i<w*h;i++)if(Math.abs(left[4*i]-bytes[4*i])>35)shadows++;
    const error=gl.getError();
    await host.dispose();
    return {steps,pickDistance,shadows,error,canvases:mount.childElementCount};
  });
  const {steps,pickDistance,shadows,error,canvases}=report.readback;
  assert(steps[0].count>0 && steps.every((s,i)=>s.count===steps[0].count && Math.abs(s.center-steps[0].center+i)<.001),'Camera crawl at fractional grid crossings');
  assert(pickDistance<.09,'Picking does not include the display offset');
  assert(shadows>100,'No projected shadow on the ground');
  assert.equal(error,0);assert.equal(canvases,0);assert.deepEqual(errors,[]);
  console.log('Pixel world: camera, picking, shadow, lights, rays, wind, poses, terrain, resize and disposal passed.', file);
} finally {
  writeFileSync(join(out,'verification.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
