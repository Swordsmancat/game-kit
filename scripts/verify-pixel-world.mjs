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
const js = await build({entryPoints:[join(dir,'preview.ts')], bundle:true, alias, write:false, minify:true, format:'iife', target:'es2022'});
const notice = readFileSync(join(root,'node_modules/three/LICENSE'),'utf8');
const html = readFileSync(join(dir,'index.html'),'utf8').replace('<script type="module" src="./preview.ts"></script>',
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
  assert.equal(await page.inputValue('#style'),'classic');
  assert(!await page.isVisible('#cutout') && !await page.isVisible('#wideRing'));
  assert(!await page.isVisible('#brass'));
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
  // Switch through the shipped control. Keep the clock frozen during every edit/restore pair.
  await page.setViewportSize({width:1240,height:835});
  await page.selectOption('#style','woodland');
  await page.waitForURL(url=>url.searchParams.get('style')==='woodland');
  await page.waitForFunction(()=>document.querySelector('output').value || document.getElementById('error').textContent);
  assert.equal(await page.locator('#error').innerText(),'');
  await hit('pause');
  const woodland=await shot('woodland-day');
  const brass=page.locator('#brass');
  await brass.press('Home');
  assert(!woodland.equals(await shot('woodland-muted')),'Copper-ring highlights did not respond');
  await brass.press('End');
  assert(woodland.equals(await canvas.screenshot()),'Highlight restore changed the pose');
  for (const value of ['1','-1']) {
    await page.selectOption('#brush',value);
    await page.mouse.click(x,y);
    assert(!woodland.equals(await canvas.screenshot()),`Woodland brush ${value} did not change pixels`);
    await hit('undo');
    assert(woodland.equals(await canvas.screenshot()),'Replant or indirect light changed after restoration');
  }
  await sun.press('Home');
  assert(!woodland.equals(await shot('woodland-night')));
  assert(!await page.isVisible('#cutout') && !await page.isVisible('#wideRing'));
  await page.selectOption('#style','passage');
  await page.waitForURL(url=>url.searchParams.get('style')==='passage');
  await page.waitForFunction(()=>document.querySelector('output').value || document.getElementById('error').textContent);
  assert.equal(await page.locator('#error').innerText(),'');
  assert.equal(await page.inputValue('#cue'),'46');
  const sameScene=await canvas.elementHandle();
  const passage=await shot('passage-clear');
  await hit('cutout');
  assert(!passage.equals(await shot('passage-base')),'Crown toggle did not open the sightline');
  await hit('cutout');
  assert(passage.equals(await canvas.screenshot()),'Crown restore changed the pose');
  await sun.press('Home');
  const night=await shot('passage-night');
  assert(!night.equals(passage));
  await hit('cutout');
  assert(!night.equals(await shot('passage-night-base')));
  await hit('cutout');
  await sun.press('End');
  await page.selectOption('#cue','143');
  const wide=await shot('passage-wide');
  await hit('wideRing');
  assert(!wide.equals(await shot('passage-thin')),'Secondary line did not change');
  await hit('wideRing');
  assert(wide.equals(await canvas.screenshot()),'Secondary line did not restore');
  assert(await sameScene.evaluate(c=>c.isConnected && document.querySelector('canvas')===c));
  await page.selectOption('#cue','0');
  const start=await canvas.screenshot();
  await page.keyboard.down('KeyD');
  await page.waitForSelector('#free[aria-pressed="true"]');
  await page.evaluate(async()=>{for(let i=0;i<7;i++)await new Promise(requestAnimationFrame);});
  await page.keyboard.up('KeyD');
  await hit('pause');
  assert(!start.equals(await shot('passage-free')));
  await hit('free');
  assert(start.equals(await canvas.screenshot()),'Free control did not return to the same cue');
  await hit('replay');
  await page.waitForFunction(()=>/^F[1-9]/.test(document.querySelector('output').value));
  await hit('home');
  assert.equal(await page.inputValue('#cue'),'46');
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:join(out,'passage-narrow.png')});
  assert(await page.evaluate(()=> document.documentElement.scrollWidth<=innerWidth));
  await page.setViewportSize({width:1240,height:835});
  await page.selectOption('#style','classic');
  await page.waitForURL(pathToFileURL(file).href);
  await page.waitForSelector('#scene canvas');
  assert(!await page.isVisible('#brass'));
  await hit('ember');
  await page.waitForSelector('#directed[aria-pressed=true]');
  await page.selectOption('#cue','98');
  const swing=await shot('ember-swing');
  await hit('medium');
  assert(!swing.equals(await canvas.screenshot()),'Density did not change the held pose');
  await page.keyboard.press('r');
  assert(swing.equals(await canvas.screenshot()),'Changing density moved the held pose');
  await hit('ember');
  assert(!swing.equals(await canvas.screenshot()),'Changing woodland style had no effect');
  await hit('ember');
  assert(swing.equals(await canvas.screenshot()),'Switching woodland style lost the shot');
  await hit('directed');
  assert(!swing.equals(await shot('ember-original-camera')), 'Switching the swing shot did not change framing');
  await hit('directed');
  assert(swing.equals(await canvas.screenshot()), 'Returning to directed view lost the swing pose');
  await page.keyboard.press('KeyE');
  assert(!swing.equals(await canvas.screenshot()), 'Turning during a hold had no effect');
  await canvas.hover();
  await page.mouse.wheel(0,120);
  await page.waitForFunction(()=>document.querySelector('output').value.includes('102 px/m'));
  await hit('pause');
  await page.waitForFunction(()=>document.querySelector('output').value.startsWith('F143'));
  assert.match(await page.locator('output').innerText(),/102 px\/m/,'Automatic shot took back zoom');
  await page.selectOption('#cue','98');
  assert(swing.equals(await canvas.screenshot()),'Seeking back did not restore contact');
  await page.selectOption('#cue','143');
  await shot('ember-reveal');
  await page.selectOption('#style','pond');
  await page.waitForSelector('#sound:visible');
  await page.waitForFunction(()=>document.querySelector('output').value.includes('触水'));
  await hit('home');
  const shore=await shot('ember-bank');
  await hit('replay');
  await page.waitForFunction(()=>/2\.[2-9]\d s · 触水 1 次/.test(document.querySelector('output').value));
  await hit('pause');
  const ripple=await shot('ember-contact');
  for (const size of ['low','medium','high']) {
    await hit(size);
    assert.equal(ripple.equals(await canvas.screenshot()),size==='high',`Changing to ${size} lost the water clock`);
    assert.match(await page.innerText('output'),/触水 1 次/);
  }
  await hit('glints');
  assert(!ripple.equals(await shot('ember-without-glints')),'Pond reflection did not respond');
  await hit('glints');
  assert(ripple.equals(await canvas.screenshot()),'Reflection switch disturbed a paused wave');
  await hit('lights');
  assert(!ripple.equals(await canvas.screenshot()),'Switching all lamps off had no effect');
  await hit('lights');
  assert(ripple.equals(await canvas.screenshot()),'Lighting switch disturbed a paused wave');
  await hit('home');
  assert(shore.equals(await canvas.screenshot()),'Replay retained the previous contact');
  await hit('free');
  await page.waitForFunction(()=>/自由行走.*[23]\.\d+ s/.test(document.querySelector('output').value));
  assert.match(await page.locator('output').innerText(),/触水 0 次/,'Walking sequence ran after cancellation');
  await hit('home');
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:join(out,'ember-narrow.png')});
  assert(await page.evaluate(()=> document.documentElement.scrollWidth<=innerWidth));
  await page.setViewportSize({width:1500,height:1120});
  await page.goto(pathToFileURL(file).href+'?style=pond');
  await page.waitForFunction(()=>document.querySelector('output').value.startsWith('F72') || document.querySelector('#error').textContent);
  assert.equal(await page.innerText('#error'),'');
  const pool=await canvas.boundingBox();
  assert.deepEqual([pool.width,pool.height],[1440,810]);
  const clip={x:Math.round(pool.x),y:Math.round(pool.y),width:1440,height:810};
  const capture=name=>page.screenshot({clip,path:name && join(out,`pond-${name}.png`)});
  const hd=await capture('1440');
  await page.screenshot({path:join(out,'hd-controls.png')});
  assert.match(await page.innerText('output'),/99 px\/m/);
  const originalSurface=await canvas.elementHandle();
  await hit('full');
  await page.waitForFunction(()=>document.fullscreenElement===document.getElementById('scene'));
  await page.keyboard.press('r');
  assert.match(await page.innerText('output'),/F72 .* 33 px\/m/);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.fullscreenElement);
  await hit('high');
  assert(hd.equals(await capture()),'Leaving fullscreen changed the held view');
  const editions=new Set();
  for (const [id,size] of [['low',480],['medium',960],['high',1440]]) {
    await hit(id);
    const image=await capture(size===1440 ? undefined : size);
    assert.equal(image.equals(hd),size===1440);
    editions.add(image.toString('base64'));
    assert.match(await page.innerText('output'),new RegExp(`F72 .* ${33*size/480} px/m`));
    for (const [lamp,dx,dy] of [['pond-west',353,552],['pond-north',866,75],['pond-east',1112,174],['ranger',572,352]]) {
      await page.mouse.click(clip.x+dx,clip.y+dy);
      assert.equal(await page.inputValue('#local'),lamp,`${id} lamp ${lamp}`);
    }
  }
  assert.equal(editions.size,3);
  await hit('power');
  assert(!hd.equals(await capture()),'Extinguishing the hand lamp did not change the image');
  await hit('power');
  assert(hd.equals(await capture()));
  await hit('ember');
  const variant=await capture('ember-1440');
  assert(!hd.equals(variant));
  await hit('ember');
  assert(hd.equals(await capture()),'Restoring HD lost the original frame');
  await page.keyboard.press('c');
  assert(!hd.equals(await capture()),'Comparison did not change the pond');
  await page.keyboard.press('c');
  assert(hd.equals(await capture()),'Comparison lost the opening pose or brush selection');
  await hit('paintToggle');
  const base=await shot('pond-first');
  await hit('eleven');
  const interim=await shot('pond-eleven');
  assert(!base.equals(interim));
  await hit('all');
  const painted=await shot('pond-twelfth');
  assert(!painted.equals(interim));
  assert(!painted.equals(base));
  for (const id of ['clusters','water','palette','canopy','ink','priority','blocks','lines','materials']) {
    await hit(id);
    assert(!painted.equals(await canvas.screenshot()),`No change when disabling ${id}`);
    await hit(id);
  }
  await hit('original');
  assert(base.equals(await canvas.screenshot()),'Returning to the eighth preset changed the pond');
  await hit('paintToggle');
  assert(hd.equals(await capture()),'Brush restoration changed the original pose');
  for (const sky of ['sun','rain','after','night']) {
    await page.click(`[data-sky=${sky}]`);
    assert.equal(hd.equals(await capture()),sky==='night',sky);
  }
  await page.locator('#tint').fill('#37afff');
  await page.locator('#gain').press('End');
  const tinted=await capture();
  assert(!tinted.equals(hd));
  await hit('lights');
  assert(await page.isDisabled('#gain'));
  await hit('medium');
  await hit('high');
  await hit('lights');
  assert(tinted.equals(await capture()),'Light settings lost on density change');
  await page.selectOption('#cue','98');
  assert.match(await page.innerText('output'),/F98/);
  await hit('reset');
  assert(hd.equals(await capture()));
  assert(await originalSurface.evaluate(c=>c.isConnected && document.querySelector('canvas')===c));
  await page.mouse.move(clip.x+320,clip.y+270);
  await page.mouse.down();
  await page.mouse.move(clip.x+440,clip.y+290,{steps:4});
  await page.mouse.up();
  const turned=await capture();
  assert(!hd.equals(turned),'Dragging the pond did not turn the camera');
  await page.mouse.wheel(0,-100);
  await page.waitForFunction(()=>document.querySelector('output').value.includes('105 px/m'));
  const zoomed=await capture();
  assert(!zoomed.equals(turned));
  await hit('medium');
  assert.match(await page.innerText('output'),/F72 .* 70 px\/m/);
  await hit('high');
  assert(zoomed.equals(await capture()),'Changing density lost manual framing');
  await hit('home');
  assert(hd.equals(await capture()),'Resetting the camera did not restore F72');
  await page.selectOption('#route','wade');
  await page.selectOption('#cue','54');
  assert.match(await page.innerText('output'),/2.25 s · 触水 1 次/);
  await hit('ember');
  await hit('home');
  await hit('free');
  await page.keyboard.down('KeyD');
  await page.waitForFunction(()=>document.querySelector('output').value.includes('自由行走') && parseFloat(document.querySelector('output').value.split(' · ')[1])>.3);
  await page.keyboard.up('KeyD');
  await hit('swing');
  await hit('pause');
  assert.match(await page.innerText('output'),/自由行走/);
  await page.setViewportSize({width:320,height:790});
  await hit('paintToggle');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  report.hdPond={frame:72,densities:editions.size,lightsPerDensity:4,weather:4,brushes:9};
  await page.setViewportSize({width:1240,height:835});
  await page.goto('about:blank');

  // Isolate the camera and actual depth occlusion from the moving character and leaves.
  const probe = await build({stdin:{resolveDir:root, contents:`
    export { createGameHost } from '@game-kit/core';
    export { createPixelWorldPlugin, PIXEL_WORLD_SERVICE, createPixelWorld, createPixelTerrain,
      applyPixelWorldLook, validatePixelWoodlandLook, validatePixelWoodlandLookV2, woodlandTag,
      createPixelCrownCutout, createPixelGrove, PIXEL_CROWN_FOCUS_LIMIT } from '@game-kit/plugin-pixel-world';
    export { createGroveWorld } from './packages/plugin-pixel-world/example/grove';
    export { createPassageWorld } from './packages/plugin-pixel-world/example/passage';
    export { createPondWorld } from './packages/plugin-pixel-world/example/pond';
    export { brokenDial } from './packages/plugin-pixel-world/example/hd/art';
    export { createPixelWeather, applyPixelWeather } from '@game-kit/plugin-pixel-world';
    export { preparePond } from './packages/plugin-pixel-world/example/hd/prepare';
    export { BoxGeometry, Mesh, Vector3, Ray, GLSL3, OrthographicCamera, PlaneGeometry,
      ShaderMaterial, WebGLRenderTarget } from 'three';`},alias,bundle:true,write:false,format:'iife',globalName:'api'});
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
  report.woodland=await page.evaluate(verifyWoodland);
  report.passage=await page.evaluate(verifyPassage);
  report.ember=await page.evaluate(verifyEmber);
  assert.deepEqual(errors,[]);
  console.log('Pixel world: camera, picking, shadows, lights, poses, terrain, woodland, passage, looks and disposal passed.', file);
} finally {
  writeFileSync(join(out,'verification.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
}

function verifyWoodland() {
  const host=document.querySelector('div');
  const check=(ok,reason)=>{if(!ok) throw new Error(reason);};
  function rejects(action) {
    try { action(); } catch(e) { if(e instanceof TypeError || e instanceof RangeError) return; throw e; }
    throw new Error('Invalid style or lighting was accepted');
  }
  const lighting={kind:'pixel-world/v1',daylight:.83,turn:0,height:1,bands:5,ink:.87,rays:.3,
    sunTint:'#ffffff',sunPower:1,skyTint:'#ffffff',skyPower:1,lampTint:'#ffffff',lampPower:1,exposure:1,saturation:1};
  const look={kind:'pixel-world/woodland-v1',lighting,brassHighlight:1};
  api.validatePixelWoodlandLook(look);
  const passage={...look,kind:'pixel-world/woodland-v2',crownCutout:true,wideRing:false};
  api.validatePixelWoodlandLookV2(passage);
  rejects(()=>api.validatePixelWoodlandLook({...look,wideRing:false}));
  rejects(()=>api.validatePixelWoodlandLook({...look,crownCutout:true}));
  for (const bad of [look, {...passage,wideRing:1}, {...passage,crownCutout:'true'}, {...passage,wideRing:undefined},
    {...passage,crownCutout:undefined}, {...passage,brassHighlight:2}, {...passage,lighting:{...lighting,rays:-1}},
    {...passage,focus:[]}, {...passage,lighting:{...lighting,crownCutout:true}}]) {
    rejects(()=>api.validatePixelWoodlandLookV2(bad));
  }
  for (const bad of [lighting,{...look,tag:'stone'},{...look,brassHighlight:-1},{...look,brassHighlight:NaN},
    {...look,lighting:{...lighting,brassHighlight:1}},{...look,lighting:{...lighting,bands:.5}}]) {
    rejects(()=>api.validatePixelWoodlandLook(bad));
  }
  rejects(()=>api.createPixelWorld({host,woodland:{brassHighlight:2}}));
  rejects(()=>api.createPixelWorld({host,woodland:{style:'missing'}}));
  rejects(()=>api.createPixelWorld({host,woodland:{},atmosphere:{glsl:''}}));
  check(!host.childElementCount,'Invalid setup left a canvas behind');

  function capture(world,draw) {
    const gl=world.canvas.getContext('webgl2'), {width,height}=world.canvas;
    const data=new Uint8Array(width*height*4);
    draw();
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data);
    check(!gl.getError(),'WebGL readback error');
    return data;
  }
  const delta=(a,b)=>{
    let n=0;
    for(let i=0;i<a.length;i+=4) if(a[i]!==b[i] || a[i+1]!==b[i+1] || a[i+2]!==b[i+2]) n++;
    return n;
  };
  const {world,grove}=api.createGroveWorld(host,'woodland',look.brassHighlight);
  const style=world.woodland;
  api.applyPixelWorldLook(world.lighting,look.lighting);
  style.setBrassHighlight(.5);
  rejects(()=>style.setBrassHighlight(Infinity));
  rejects(()=>api.applyPixelWorldLook(world.lighting,{...lighting,daylight:0,brassHighlight:.5}));
  check(style.brassHighlight===.5 && world.lighting.daylight===.83,'Invalid edits changed the current selection');
  const rings=[];
  world.scene.traverse(m=>{if(m.material?.defines?.SURFACE_TAG===api.woodlandTag.brassRing) rings.push(m);});
  check(rings.length===3 && rings.every(m=>m.geometry.type==='TorusGeometry'),'Incorrect dial tags');
  check(rings.some(m=>m.geometry.parameters.tube===.028),'Woodland-v1 changed its secondary ring');
  world.scene.traverse(m=>check(!m.geometry?.attributes.crownMask,'Woodland-v1 allocated a sightline mask'));
  // A physical counterexample to colour-based selection: with only the rings hidden,
  // ordinary brass, stone and the moving actor still render but must not respond.
  const draws=[];
  for (const turn of [0,-.77]) {
    world.view.yaw=.47+turn;
    grove.ranger.update(.25,false,.25);
    const snapshot=value=>{style.setBrassHighlight(value);return capture(world,()=>grove.draw(.25));};
    const original=snapshot(1), muted=snapshot(0), changed=delta(original,muted);
    check(changed>0 && !delta(original,snapshot(1)),'Ring highlight failed to change or restore');
    for(const ring of rings) ring.visible=false;
    check(!delta(snapshot(0),snapshot(1)),'Highlight leaked beyond the rings');
    for(const ring of rings) ring.visible=true;
    draws.push({turn,changed});
  }

  let moved=0;
  const originalRoots=[];
  for (const edit of [0,.68,0]) {
    if (edit) grove.sculpt(-4,2,edit);
    else if (originalRoots.length) grove.sculpt();
    const {terrain}=grove, hit={};
    const {color,normal}=terrain.mesh.geometry.attributes;
    let count=0;
    world.scene.traverse(mesh=>{
      const slope=mesh.geometry?.attributes.rootSlope;
      if (!slope) return;
      for(let j=0;j<mesh.count;j++) {
        const matrix=mesh.instanceMatrix.array, i=j*16;
        const x=matrix[i+12], y=matrix[i+13], z=matrix[i+14];
        check(Math.abs(y-terrain.heightAt(x,z,hit))<.0001,'Root detached from terrain');
        const {firstVertex,u,v}=hit;
        for (let c=0;c<3;c++) {
          const k=firstVertex*3+c, t=color.array;
          const expected=(1-u-v)*t[k]+u*t[k+3]+v*t[k+6];
          check(Math.abs(mesh.instanceColor.array[j*3+c]-expected)<.0001,'Stale grass tint');
          check(Math.abs(slope.getComponent(j,c)-normal.array[k])<.0041,'Stale grass normal');
        }
        const root=originalRoots[count++];
        if(!root) originalRoots.push({x,y,z});
        else {
          check(x===root.x && z===root.z && (edit || y===root.y),'Seeded planting did not restore');
          if(edit && y!==root.y) moved++;
        }
      }
    });
    check(count>0 && count===originalRoots.length,'Missing planting');
  }
  check(moved>0,'No roots followed the edit');
  world.dispose(); world.dispose();
  check(!host.childElementCount,'Woodland disposal left a canvas');

  // No terrain or plants in either render pass. Only the sampled patch under an
  // unmarked receiver can explain a colour change when the invisible ground rises.
  const options={host,width:80,height:60,shadowSize:128,lighting:{rays:0}};
  const field=api.createPixelWorld({...options,woodland:{}});
  const terrain=api.createPixelTerrain({columns:2,rows:2,originX:-2,originZ:-2,cellSize:4,
    heights:[0,0,0,0],topColor:(_x,_z,h)=>h>0 ? 0xff0000 : 0x00ff00},field.paint);
  field.woodland.planting(terrain);
  terrain.mesh.visible=false;
  const block=new api.Mesh(new api.BoxGeometry(2,2,2),field.paint({color:0x909090}));
  block.position.y=1;
  field.scene.add(terrain.mesh,block);
  const read=()=>capture(field,()=>field.render(0));
  const start=read();
  let bounce=0;
  for (const height of [1,0]) {
    for (let j=0;j<4;j++) terrain.setHeight(j%2,j>>1,height);
    terrain.rebuild();
    const pixels=delta(start,read());
    if(height) bounce=pixels;
    else check(!pixels,'Restored bounce differs');
  }
  check(bounce>0,'Stale or missing terrain bounce');

  // One ordinary summer tree and a custom red tree share a batch. A camera-only
  // opening must not recolour either tree or depend on its surface tag.
  block.visible=false;
  Object.assign(field.view,{x:0,y:2.5,z:0,yaw:0,elevation:.58,pixelsPerMetre:10});
  const sites={seed:916,trees:[{x:-1.5,z:0},{x:1.5,z:0,color:0xcd5b35}],density:0,
    bounds:{minX:-2,maxX:2,minZ:-2,maxZ:2},heightAt:terrain.heightAt};
  const regular=api.createPixelGrove(sites,field.paint,field.woodland.planting(terrain));
  const sight=api.createPixelCrownCutout(field,terrain);
  const masked=api.createPixelGrove(sites,field.paint,sight.planting);
  field.scene.add(regular,masked);
  masked.visible=false;
  const untouched=read();
  regular.visible=false;masked.visible=true;
  check(!delta(untouched,read()),'Opt-in changed colours before focus');
  const left={foot:{x:-1.5,y:0,z:-3}}, right={foot:{x:1.5,y:0,z:-3}};
  sight.setFocus([left]);
  const opened=read();
  sight.setFocus([left,right]);
  const both=read();
  check(delta(untouched,opened)>0 && delta(opened,both)>0,'Missing focus or custom-colour crown');
  sight.setFocus([{foot:{x:-1.5,y:6*Math.tan(.58),z:3}}]);
  check(!delta(untouched,read()),'Removed leaves behind a focus');
  const outside={x:-7,y:0,z:-3};
  sight.setFocus([{foot:outside}]);
  check(!delta(untouched,read()),'A removed focus still affects the picture');
  sight.setFocus([{foot:outside,bladeTip:{x:-1.5,y:1,z:-3}}]);
  const bladeOnly=delta(untouched,read());
  check(bladeOnly>0,'Weapon endpoint did not open a sightline');
  rejects(()=>sight.setFocus(Array(api.PIXEL_CROWN_FOCUS_LIMIT+1).fill(left)));
  sight.clear();
  check(!delta(untouched,read()),'Clear did not restore all crowns');
  let released=0;
  sight.planting.cutoutMaterial.addEventListener('dispose',()=>released++);
  field.scene.remove(masked);
  masked.traverse(m=>{if(m.isMesh)m.geometry.dispose();});
  sight.dispose();sight.dispose();
  field.dispose();
  check(released===1,'Double release or leak after early sightline disposal');

  const tint={value:.1};
  const custom=api.createPixelWorld({...options,atmosphere:{uniforms:{tint},glsl:`
    uniform float tint;
    float transmission(vec3 p){return 1.;}
    vec3 bounce(vec3 p,vec3 n){return vec3(tint,0.,0.);}
    vec3 aerial(vec3 rgb,float depth){return rgb;}`}});
  const receiver=new api.Mesh(new api.BoxGeometry(2,2,2),custom.paint({color:0x888888}));
  custom.scene.add(receiver);
  const before=capture(custom,()=>custom.render(0));
  tint.value=.8;
  check(!custom.woodland && delta(before,capture(custom,()=>custom.render(0)))>0,'Custom atmosphere was replaced');
  custom.dispose();
  check(!host.childElementCount,'Leaked renderer');
  return {draws,roots:originalRoots.length,moved,bounce,bladeOnly};
}

// Compare four draws of the same clock and view to isolate how a passing wave
// changes the reflected light, separately from its own visible foam.
function verifyEmber() {
  const host=document.querySelector('div');
  host.style.cssText='width:480px;height:270px';
  const brush={value:511};
  const {world,grove}=api.createPondWorld(host,1,api.brokenDial,1,{style:'ember',ripples:true,brush});
  api.applyPixelWeather(world,api.createPixelWeather('night'),grove.pond);
  api.preparePond({world,grove},brush);
  world.setDensity(3);
  const {view,canvas}=world, {pond,water,fixtures}=grove;
  const gl=canvas.getContext('webgl2');
  const lamp=fixtures.find(f=>f.id==='pond-north').light;
  const level=water.position.y, yaw=-.57, elevation=.79;
  const span=(lamp.y-level)/Math.tan(elevation);
  const x=lamp.x+span*Math.sin(yaw), z=lamp.z+span*Math.cos(yaw);
  Object.assign(view,{x,y:level,z,yaw,elevation,pixelsPerMetre:64});
  const hit={x:x-.34,z,time:0,strength:1};
  function capture(time,reflection,wave) {
    pond.clearContacts();
    pond.apply({enabled:true,weather:'night',reflection,wetness:0,rain:0});
    if (wave && !pond.contact(hit)) throw new Error('Rejected a submerged contact');
    grove.draw(time);
    const data=new Uint8Array(canvas.width*canvas.height*4);
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
    if (gl.getError()) throw new Error('Ember readback failed');
    return data;
  }
  function count(time) {
    const dry=capture(time,0,false), lit=capture(time,1,false);
    const foam=capture(time,0,true), both=capture(time,1,true);
    let wave=0, disturbed=0;
    for (let i=0;i<dry.length;i+=4) {
      if (Math.abs(foam[i+1]-dry[i+1])>3) wave++;
      if (Math.abs((lit[i]-dry[i])-(both[i]-foam[i]))>6) disturbed++;
    }
    return {wave,disturbed};
  }
  try {
    const first=count(.18);
    view.yaw+=.09;
    const turned=count(.28), settled=count(1.26);
    if (!first.wave || !first.disturbed || !turned.wave || !turned.disturbed || settled.wave || settled.disturbed) {
      throw new Error(`Unexpected lamp ripple: ${JSON.stringify({first,turned,settled})}`);
    }
    return {first,turned,settled};
  } finally { world.dispose(); }
}

function verifyPassage() {
  const check=(ok,reason)=>{if(!ok) throw new Error(reason);};
  const host=document.querySelector('div');
  host.style.cssText='width:960px;height:540px';
  const {world,grove}=api.createPassageWorld(host);
  const {scene,view,canvas,lighting}=world, actor=grove.ranger.root;
  const gl=canvas.getContext('webgl2'), trees=[], walls=[], rings=[];
  const pending=new Set();
  function watch(resource) {
    if(pending.has(resource)) return;
    pending.add(resource);
    resource.addEventListener('dispose',()=>pending.delete(resource));
  }
  scene.traverse(m=>{
    if(!m.isMesh) return;
    watch(m.geometry); watch(m.material);
    if(m.isInstancedMesh) watch(m);
    if(m.geometry.attributes.crownMask) trees.push(m);
    if(m.geometry.type==='TorusGeometry') rings.push(m);
    if(m.isInstancedMesh && m.geometry.type==='BoxGeometry' && m.geometry.attributes.surfaceTag) walls.push(m);
  });
  const ring=rings.find(m=>m.geometry.parameters.radius===1.05);
  check(trees.length===2 && walls.length>=2 && ring.geometry.parameters.tube===.028,'Missing dense set or incorrect default ring');
  const stable=rings.filter(m=>m!==ring).map(m=>[m,m.geometry]);
  const original=ring.geometry;
  // Pack the actual solar texels without drawing a second version of the world.
  const probe=new api.ShaderMaterial({glslVersion:api.GLSL3,uniforms:{caster:{value:null}},
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform highp sampler2D caster;
      out vec4 packedDepth;
      void main(){
        uint d=floatBitsToUint(texelFetch(caster,ivec2(gl_FragCoord.xy),0).r);
        packedDepth=vec4(uvec4(d,d>>8u,d>>16u,d>>24u)&255u)/255.;
      }`});
  const quad=new api.Mesh(new api.PlaneGeometry(2,2),probe), camera=new api.OrthographicCamera();
  quad.frustumCulled=false;
  const out=new api.WebGLRenderTarget(1,1,{depthBuffer:false});
  let renderer,map,hide='',surface,logical=false;
  function read({width,height}) {
    const bytes=new Uint8Array(width*height*4);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    return new Uint32Array(bytes.buffer);
  }
  function depth() {
    out.setSize(map.width,map.height);
    probe.uniforms.caster.value=map.depthTexture;
    renderer.setRenderTarget(out);
    renderer.render(quad,camera);
    const data=read(out);
    renderer.setRenderTarget(null);
    return data;
  }
  const sunPass=()=>ring.material.uniforms.solarPass.value;
  scene.onBeforeRender=r=>{
    const sun=sunPass();
    if(sun) {renderer=r;map=r.getRenderTarget();}
    const omit=sun?'':hide;
    actor.visible=!omit.includes('actor');
    for (const m of trees) m.visible=!(sun ? hide==='casters' : omit.includes('trees'));
    for (const m of walls) m.visible=!omit.includes('walls');
    ring.visible=omit!=='ring';
  };
  scene.onAfterRender=r=>{if(logical && !sunPass()) surface=read(r.getRenderTarget());};
  function shot(frame,omit='',turn=0) {
    hide=omit;
    const p=grove.stage(frame);
    view.yaw+=turn;
    grove.ranger.update(p.time,p.moving,p.attack);
    grove.draw(p.time);
    return logical ? surface : read(canvas);
  }
  function delta(a,b) {
    let n=0;
    for(let i=0;i<a.length;i++) if(a[i]!==b[i]) n++;
    return n;
  }
  function components(a,b) {
    const changed=new Set();
    for(let i=0;i<a.length;i++) if(a[i]!==b[i]) changed.add(i);
    const w=482; // 480 logical columns and two hidden guard texels
    let count=0;
    while(changed.size) {
      count++;
      const queue=[changed.values().next().value];
      changed.delete(queue[0]);
      for(let j=0;j<queue.length;j++) {
        for(const d of [1,-1,w,-w,w+1,w-1,-w+1,-w-1]) if(changed.delete(queue[j]+d)) queue.push(queue[j]+d);
      }
    }
    return count;
  }
  const set=(crownCutout,wideRing=false)=>grove.setEffects({crownCutout,wideRing});
  const checks=[];
  for(const daylight of [.83,0]) {
    lighting.daylight=daylight; lighting.rays=.30;
    lighting.sun.set(-.89,.37+daylight*.8,.53-daylight*.98);
    const base=shot(46), baseDepth=depth();
    const covered=delta(base,shot(46,'actor'));
    const open=delta(shot(46,'trees'),shot(46,'trees actor'));
    set(true);
    const clear=shot(46), drift=delta(baseDepth,depth());
    const revealed=delta(clear,shot(46,'actor'));
    const changed=delta(base,clear);
    check(open>0 && covered<.1*open && revealed>.96*open && changed<.06*base.length,'Missing or non-local actor rescue');
    const castPixels=delta(clear,shot(46,'casters')), casterTexels=delta(baseDepth,depth());
    check(!drift && castPixels>0 && casterTexels>0,'Crown cutout changed shadows or caster control was empty');
    const pier=omit=>shot(72,omit,-1.99);
    const behind=delta(pier(''),pier('actor'));
    const exposed=delta(pier('walls'),pier('walls actor'));
    const noTrees=delta(pier('trees'),pier('trees actor'));
    check(behind>0 && behind<.3*exposed && Math.abs(noTrees-behind)<40,'Stone pier lost occlusion');
    for(const f of [0,28,143]) {
      const on=shot(f);
      set(false);
      check(!delta(on,shot(f)),`Unobstructed F${f} changed`);
      set(true);
    }
    check(!delta(clear,shot(46)),'Camera return changed the sightline');
    set(false);
    check(!delta(base,shot(46)),'Clearing focus did not restore F46');
    checks.push({daylight,covered,open,revealed,changed,shadow:{drift,castPixels,casterTexels},stone:{behind,exposed,noTrees}});
  }
  // Compare the camera's pre-light attachment, not colour after the wider
  // tube casts its own shadow. The actor and all animation clocks are fixed.
  logical=true;
  const angles=[];
  for(let i=-12;i<=12;i++) {
    const turn=i*.013, hidden=shot(143,'ring',turn);
    const thin=components(shot(143,'',turn),hidden);
    angles.push({turn,thin,hidden});
  }
  set(false,true);
  check(!pending.has(original) && ring.geometry.parameters.tube===.037 && stable.every(([m,g])=>m.geometry===g),'Wrong ring replaced or stale geometry');
  const wideGeometry=ring.geometry;
  watch(wideGeometry);
  const turns=angles.map(({turn,thin,hidden})=>({turn,thin,wide:components(shot(143,'',turn),hidden)}));
  check(turns.every(t=>t.thin && t.wide) && turns.filter(t=>t.wide===1).length>turns.filter(t=>t.thin===1).length,
    'Wider secondary line did not improve single-component coverage');
  logical=false;
  const wide=shot(143);
  set(true,true);
  check(ring.geometry===wideGeometry && !delta(wide,shot(143)),'Cutout changed the wide ring or the unblocked frame');
  set(true,false);
  check(!pending.has(wideGeometry) && ring.geometry.parameters.tube===.028 && delta(wide,shot(143))>0,'Width undo failed');
  watch(ring.geometry);
  for(const m of actor.children) if(m.isSkinnedMesh) watch(m.skeleton.boneTexture);
  check(!gl.getError(),'Passage GL error');
  quad.geometry.dispose();probe.dispose();out.dispose();
  world.dispose();world.dispose();
  check(!pending.size && !scene.children.length && !host.childElementCount,'Passage leaked scene resources');
  return {checks,turns,remaining:pending.size};
}
