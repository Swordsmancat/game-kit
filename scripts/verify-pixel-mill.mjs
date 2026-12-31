import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { discoverWorkspaceAliases } from './workspaceAliases.mjs';
import { millFrameDifference } from './millFrameDifference.mjs';

const root = resolve(import.meta.dirname,'..');
const dir = join(root,'packages/plugin-pixel-world/example/mill');
const out = join(root,'test-results/pixel-mill');
mkdirSync(out,{recursive:true});
const bundle = await build({
  entryPoints:[join(dir,'preview.ts')],
  bundle:true,write:false,format:'iife',target:'es2022',minify:true,alias:discoverWorkspaceAliases(root),
});
const notice = readFileSync(join(root,'node_modules/three/LICENSE'),'utf8');
const html = readFileSync(join(dir,'index.html'),'utf8').replace('<script type="module" src="./preview.ts"></script>',
  () => `<script>/*! ${notice} */\n${bundle.outputFiles[0].text.replaceAll('</script','<\\/script')}</script>`);
const file = join(out,'index.html');
writeFileSync(file,html);
const channel = process.env.E2E_CHANNEL ?? 'msedge';
const browser = await chromium.launch(channel==='bundled' ? {} : {channel});
const report = {browser:browser.version(),channel,shots:{},errors:[]};
try {
  const page = await browser.newPage({viewport:{width:1510,height:1030}});
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if (m.type()==='error'||/Shader Error|GL_INVALID/.test(m.text())) report.errors.push(m.text());});
  await page.goto(pathToFileURL(file).href+'?paused');
  const canvas = page.locator('#river canvas');
  const click = id=>page.locator('#'+id).click();
  const mode = key=>page.click(`[data-mode=${key}]`);
  const weather = sky=>page.click(`[data-sky=${sky}]`);
  const advance = n=>page.evaluate(count=>{
    const step = document.getElementById('step');
    for (let i=0;i<count;i++) step.click();
  },n);
  report.comparisons = {};
  async function compare(label,a,b,changed=false) {
    report.comparisons[label] = await millFrameDifference(page,label,a,b,changed);
  }
  async function capture(name) {
    const image = await canvas.screenshot(name ? {path:join(out,name+'.png')} : {});
    assert.deepEqual(report.errors,[]);
    if (name) report.shots[name] = createHash('sha256').update(image).digest('hex');
    return image;
  }
  const current = await capture('after');
  await advance(12);
  const normalPush = await capture('default-push');
  await click('try');
  await page.locator('[data-mode=crafted][aria-pressed=true]').waitFor();
  await compare('default-vs-crafted',current,await capture());
  await page.screenshot({path:join(out,'controls.png')});
  for (const key of ['original','trees','water','both','painted']) {
    await mode(key);
    const previous = await capture(key);
    await compare(key+'-vs-crafted',previous,current,true);
    await page.keyboard.press('6');
    await compare('return-'+key,current,await capture());
  }
  assert.equal(new Set(Object.values(report.shots)).size,7);
  for (const sky of ['sun','rain','night']) {
    await weather(sky);
    await capture(sky);
  }
  assert.equal(new Set(Object.values(report.shots)).size,10);
  for (const value of ['1','2','3']) {
    await page.selectOption('#density',value);
    const lit = await capture('night-'+value);
    await canvas.click({position:{x:668,y:474}});
    assert.equal(await page.inputValue('#lamp'),'wheel');
    assert.equal(await page.textContent('#switch'),'点灯');
    await compare('off-'+value,lit,await capture(),true);
    await click('switch');
    await compare('restore-'+value,lit,await capture());
  }
  await weather('after');
  await canvas.click({position:{x:720,y:631}});
  assert.equal(await page.textContent('output'),'水纹已触发');
  const hit = await capture('touch');
  await compare('touch',hit,current,true);
  await mode('original');
  await mode('crafted');
  await compare('retain-contact',hit,await capture());
  // Let the click expand while another vane enters the stream. Both views
  // must recover their own waterline without losing the shared click.
  await advance(23);
  const flowing = await capture('touch-flow');
  await mode('painted');
  const circular = await capture('touch-before');
  await mode('crafted');
  await compare('retain-flow',flowing,await capture());
  await mode('painted');
  await compare('retain-circles',circular,await capture());
  await mode('crafted');
  await advance(7);
  const expired = await capture();
  await click('home');
  await advance(30);
  await compare('expired-contact',expired,await capture());
  await advance(33);
  const leaf = await capture('leaf');
  await compare('fall',leaf,current,true);
  async function paired(name) {
    const image = await capture(name);
    await page.keyboard.press('5');
    await compare(name+'-vs-previous',image,await capture(name+'-before'),true);
    await page.keyboard.press('6');
    await compare('paused-'+name,image,await capture());
    return image;
  }
  await mode('painted');
  await capture('leaf-before');
  await mode('crafted');
  await compare('paused-leaf',leaf,await capture());
  await click('home');
  await advance(4);
  const entry = await paired('entry');
  await advance(8);
  const push = await paired('push');
  await compare('push',entry,push,true);
  await compare('default-push-vs-crafted',normalPush,push);
  await advance(6);
  await compare('drain',entry,await paired('drain'),true);
  await advance(5);
  await compare('manual-ring',flowing,await capture(),true);
  const box = await canvas.boundingBox();
  assert.equal(box.width,1440);
  async function turn(dx,dy) {
    await click('home');
    await page.mouse.move(box.x+690,box.y+330);
    await page.mouse.down();
    await page.mouse.move(box.x+690+dx,box.y+330+dy,{steps:8});
    await page.mouse.up();
  }
  await turn(120,5);
  await paired('bank');
  await turn(-95,36);
  const turned = await paired('turn');
  await compare('turn',current,turned,true);
  await canvas.hover();
  await page.mouse.wheel(0,-270);
  await compare('zoom',turned,await capture('near'),true);
  await click('home');
  await compare('home',current,await capture());
  await click('pause');
  const moving = await capture('playing');
  await compare('playback',moving,await capture('later'),true);
  await click('pause');
  await page.setViewportSize({width:390,height:780});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:join(out,'mobile.png')});
  assert.deepEqual(report.errors,[]);
  writeFileSync(join(out,'verification.json'),JSON.stringify(report,null,2));
  console.log('Mill study passed. '+file);
} finally { await browser.close(); }
