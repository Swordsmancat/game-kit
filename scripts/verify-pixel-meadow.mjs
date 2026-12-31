import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { discoverWorkspaceAliases } from './workspaceAliases.mjs';

const root = resolve(import.meta.dirname,'..');
const dir = join(root,'packages/plugin-pixel-world/example/meadow');
const water = process.argv.includes('--water');
const out = join(root,water ? 'test-results/pixel-water' : 'test-results/pixel-meadow');
mkdirSync(out,{recursive:true});
const bundle = await build({entryPoints:[join(dir,'preview.ts')],bundle:true,write:false,format:'iife',
  target:'es2022',minify:true,alias:discoverWorkspaceAliases(root)});
const notice = readFileSync(join(root,'node_modules/three/LICENSE'),'utf8');
const html = readFileSync(join(dir,'index.html'),'utf8').replace('<script type="module" src="./preview.ts"></script>',
  () => `<script>/*! ${notice} */\n${bundle.outputFiles[0].text.replaceAll('</script','<\\/script')}</script>`);
const file = join(out,'index.html');
writeFileSync(file,water ? html.replace('<body>','<body data-water>') : html);
const channel = process.env.E2E_CHANNEL ?? 'msedge';
const browser = await chromium.launch(channel === 'bundled' ? {} : {channel});
const errors = [];
const shots = {};
try {
  const page = await browser.newPage({viewport:{width:1360,height:920}});
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => {console.error(e); errors.push(e.message);});
  page.on('console', m => {
    if (m.type()==='error' || /INVALID_|GL_INVALID|Shader Error/.test(m.text())) {
      console.error(m.text()); errors.push(m.text());
    }
  });
  await page.goto(pathToFileURL(file).href+'?paused');
  const stage = page.locator('#stage');
  const click = id => page.locator('#'+id).click();
  const frame = () => page.locator('output').innerText();
  async function shot(name) {
    const pixels = await stage.screenshot({path:join(out,name+'.png')});
    shots[name] = {frame:await frame(),sha256:createHash('sha256').update(pixels).digest('hex')};
    return pixels;
  }
  await page.waitForFunction(() => document.querySelector('output').value || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').innerText(),'');
  const trial = await shot('trial');
  assert.deepEqual(errors,[]);
  await page.screenshot({path:join(out,'controls.png')});
  const still = await frame();
  await page.keyboard.press('a');
  const base = await shot('original');
  assert(!base.equals(trial),'Both treatments have the same frame');
  const switches = water ? ['mirror','refraction','ripples','contact'] : ['tree','stone','grass'];
  let plain = base;
  if (water) {
    await click('mirror');
    await click('mirror');
    plain = await shot('depth');
    assert(!base.equals(plain),'Calm water did not replace the stock pond');
    await click('a');
  }
  for (const item of switches) {
    await click(item);
    const single = await shot('only-'+item);
    assert(!base.equals(single) && !trial.equals(single),item+' did not change independently');
    if (item==='grass') {
      await click('roots');
      assert(!single.equals(await shot('blade-light')),'Root and per-pixel shading are identical');
      await click('roots');
      assert(single.equals(await stage.screenshot()),'Root lighting failed to restore');
    }
    await click(item);
    assert(plain.equals(await stage.screenshot()),'Disabling '+item+' failed to restore the base colour');
    await click('a');
  }
  await click('all');
  assert.equal(await frame(),still);
  assert(trial.equals(await stage.screenshot()),'Switching variants moved the frozen frame');
  const combinations = new Set([(water ? shots.depth : shots.original).sha256,shots.trial.sha256,
    ...switches.map(key=>shots['only-'+key].sha256)]);
  for (const item of switches) {
    await click(item);
    const pair = await shot('without-'+item);
    combinations.add(createHash('sha256').update(pair).digest('hex'));
    await click(item);
    assert(trial.equals(await stage.screenshot()),'Restoring '+item+' changed the trial');
  }
  if (water) {
    for (let i=0;i<switches.length;i++) for (let j=i+1;j<switches.length;j++) {
      await click(switches[i]);
      await click(switches[j]);
      combinations.add(createHash('sha256').update(await stage.screenshot()).digest('hex'));
      await click('all');
    }
  }
  assert.equal(combinations.size,2**switches.length,'Some combinations are visually identical');
  const box = await stage.boundingBox();
  assert.equal(box.width,1280);
  const crop = fraction => page.screenshot({clip:{x:box.x+box.width*fraction,y:box.y+80,width:440,height:530}});
  const right = await crop(.57);
  await click('a');
  const left = await crop(.04);
  await page.keyboard.press('c');
  assert(left.equals(await crop(.04)) && right.equals(await crop(.57)),'Split sides do not match the independent frames');
  await shot('pair');
  await page.mouse.move(box.x+box.width*.5,box.y+290);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width*.23,box.y+290,{steps:4});
  await page.mouse.up();
  assert(Number(await page.inputValue('#split'))<30);
  await page.keyboard.press('b');
  if (water) {
    await stage.click({position:{x:985,y:542}});
    const ripple = await shot('touch');
    assert(!trial.equals(ripple),'Water ignored a click');
    await click('a');
    assert(!base.equals(await stage.screenshot()),'Original pond lost the same contact');
    await click('b');
    assert(ripple.equals(await stage.screenshot()),'Switching cleared the ripple');
    for (let i=0;i<9;i++) await click('step');
    await shot('ring');
    await click('home');
    assert(trial.equals(await stage.screenshot()),'Contact survived reset');
    await stage.click({position:{x:904,y:261}});
    assert(trial.equals(await stage.screenshot()),'Stone produced a water hit');
    const advance = count => page.evaluate(n=>{
      const step = document.getElementById('step');
      for (let i=0;i<n;i++) step.click();
    },count);
    for (let i=1;i<=5;i++) {
      await advance(6);
      await shot('water-'+i*6);
    }
    const calm = await stage.screenshot();
    await click('home');
    await stage.click({position:{x:985,y:542}});
    await advance(30);
    assert(calm.equals(await stage.screenshot()),'Water retained the impulse past the end of both rings');
    await click('home');
  }
  await click('step');
  assert.notEqual(await frame(),still);
  const step = await stage.screenshot();
  assert(!step.equals(trial),'Wind did not change the displayed image');
  await page.locator('#sun').press('Home');
  const dusk = await shot('reverse-sun');
  assert(!step.equals(dusk),'Sun direction did not change lighting');
  await page.mouse.move(box.x+260,box.y+310);
  await page.mouse.down();
  await page.mouse.move(box.x+646,box.y+337,{steps:6});
  await page.mouse.up();
  const back = await shot('back');
  assert(!back.equals(dusk),'Drag did not rotate the camera');
  await click('a');
  await click('b');
  assert(back.equals(await stage.screenshot()),'Back view changed on round trip');
  await click('home');
  assert(trial.equals(await stage.screenshot()),'Home failed to restore the original light and camera');
  await page.mouse.move(box.x+600,box.y+315);
  await page.mouse.down();
  await page.mouse.move(box.x+394,box.y+315,{steps:4});
  await page.mouse.up();
  const side = await shot('side');
  assert(!side.equals(trial));
  await page.mouse.wheel(0,-245);
  await page.waitForFunction(degrees => document.querySelector('output').value.includes(degrees),water ? '100°' : '98°');
  assert(!side.equals(await shot('near')),'Scroll zoom did not change framing');
  await click('home');
  assert(trial.equals(await stage.screenshot()),'Home failed to restore zoom');
  await page.mouse.move(box.x+590,box.y+315);
  await page.mouse.down();
  await page.mouse.move(box.x+798,box.y+315,{steps:4});
  await page.mouse.up();
  const other = await shot('opposite');
  const feature = water ? 'mirror' : 'tree';
  await click(feature);
  assert(!other.equals(await stage.screenshot()),'Opposite view did not respond to '+feature);
  await click(feature);
  assert(other.equals(await stage.screenshot()),'Opposite view did not return');
  await click('home');
  await click('orbit');
  await page.waitForFunction(() => parseInt(document.querySelector('output').value.slice(1))>=36);
  await click('pause');
  const turning = await shot('orbit');
  assert(!turning.equals(trial));
  await click('home');
  // Measure each single view separately. The split performs two draws plus a copy.
  const timing = await page.evaluate(async water => {
    const gl = document.querySelector('#stage canvas:not(#before)').getContext('webgl2');
    const gpu = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    if (!gpu) return {renderer,method:'GPU timer unavailable'};
    const step = document.querySelector('#step');
    const samples = water ? {a:[],b:[],noMirror:[]} : {a:[],b:[]};
    const order = Object.keys(samples);
    for (const mode of [...order,...order.reverse()]) {
      document.getElementById(mode==='a' ? 'a' : 'all').click();
      if (mode==='noMirror') document.getElementById('mirror').click();
      document.getElementById('home').click();
      for (let i=0;i<6;i++) step.click();
      gl.getParameter(gpu.GPU_DISJOINT_EXT);
      for (let n=0;n<12;n++) {
        const q = gl.createQuery();
        gl.beginQuery(gpu.TIME_ELAPSED_EXT,q);
        step.click();
        gl.endQuery(gpu.TIME_ELAPSED_EXT);
        for (let i=0;i<60 && !gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE);i++) await new Promise(requestAnimationFrame);
        if (!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE) || gl.getParameter(gpu.GPU_DISJOINT_EXT)) throw Error('Invalid GPU sample');
        samples[mode].push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);
        gl.deleteQuery(q);
      }
    }
    const median = {}, p95 = {};
    for (const mode of order) {
      const values = samples[mode].toSorted((a,b)=>a-b);
      median[mode] = (values[11]+values[12])/2;
      p95[mode] = values[Math.ceil(.95*values.length)-1];
    }
    return {renderer,method:'EXT_disjoint_timer_query_webgl2',samples,median,p95};
  },water);
  console.log(timing.renderer,timing.method,timing.median,timing.p95);
  await click('b');
  await click('home');
  await page.setViewportSize({width:660,height:730});
  await shot('native');
  assert.equal((await stage.boundingBox()).width,640);
  await click('pair');
  await page.setViewportSize({width:390,height:780});
  await page.screenshot({path:join(out,'mobile.png')});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  writeFileSync(join(out,'verification.json'),JSON.stringify({browser:browser.version(),channel,shots,timing,errors},null,2));
  console.log((water ? 'Water' : 'Meadow')+' comparison passed. '+file);
} finally { await browser.close(); }
