// End-to-end check: neither a transient selection nor a lighting preset may corrupt a saved look.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const root = resolve(import.meta.dirname, '..');
const tools = join(root, 'tools/asset-pipelines');
const renderer = join(tools, 'pixel-b');
const python = process.platform === 'win32' ? 'python' : 'python3';
const output = join(root, 'test-results/pixel-studio');
mkdirSync(output, { recursive:true });
const dir = mkdtempSync(join(output, 'review-'));
const file = (...path) => join(dir, ...path);
const port = process.env.STUDIO_TEST_PORT ?? '5278';
const url = `http://127.0.0.1:${port}/`;
const channel = process.env.E2E_CHANNEL ?? 'msedge';
function render(...args) {
  execFileSync(python, ['-B', join(renderer, 'render.py'), ...args], { stdio:['ignore', 'pipe', 'inherit'] });
}
render('--select', join(renderer, 'shop-night.json'), '--out', file('preview'));
render('--edits', file('preview/selection.json'), '--out', file('review'));
const servers = [];
async function launchStudio(address, ...args) {
  const server = spawn(process.execPath, [join(tools, 'pixel-studio/serve.mjs'), '--port', new URL(address).port, ...args],
    { stdio:['ignore','pipe','inherit'] });
  servers.push(server);
  await new Promise((ready, fail) => {
    server.once('exit', code => fail(new Error(`Studio exited: ${code}`)));
    server.once('error', fail);
    server.stdout.on('data', text => { if (text.toString().includes(address)) ready(); });
  });
}
let browser;
try {
  await launchStudio(url,'--review', file('review/review.json'));
  browser = await chromium.launch(channel === 'bundled' ? {} : { channel });
  const page = await browser.newPage({ viewport:{ width:1312, height:860 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error' || /GL_INVALID|Shader Error/.test(msg.text())) errors.push(msg.text()); });
  const click = id => page.click('#'+id);
  const shot = name => page.screenshot({ path:file(name+'.png') });
  const idle = () => page.waitForSelector('#save:enabled');
  const save = async (name, id = 'save') => {
    const pending = page.waitForEvent('download');
    await click(id);
    await (await pending).saveAs(file(name));
  };
  const read = name => JSON.parse(readFileSync(file(name),'utf8'));
  const upload = async name => {
    await page.setInputFiles('#file', file(name));
    await page.getByText('已导入配方，可撤销。').waitFor();
  };
  const fits = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.goto(url);
  await page.waitForSelector('#variants button');
  await idle();
  await click('night');
  await save('original.png','png');
  await click('allLights');
  const allOn = () => page.waitForSelector('#receivers button[aria-pressed=true]:last-child');
  await allOn();
  await save('activated.png','png');
  await click('undo');
  await save('restored.png','png');
  await page.locator('#variants button').nth(1).click();
  await allOn();
  await idle();
  await shot('night');
  await page.selectOption('#part','@night-glass');
  await click('isolate');
  await save('lit.png','png');
  await click('day');
  await idle();
  assert(await page.isDisabled('#isolate'));
  await save('day.png','png');
  await click('night');
  await idle();
  await click('isolate');
  await page.locator('#glassLight-brightness').press('ArrowRight');
  await save('glass.json');
  const original = read('review/lit/look.json');
  const edited = read('glass.json');
  const other = look => look.selections.filter(s => s.id !== 'night-glass');
  assert.deepEqual(other(edited), other(original));
  assert.equal(edited.selections.find(s => s.id === 'night-glass').style.night.brightness, 1.01);
  await click('reset');
  await upload('glass.json');
  await allOn();
  await save('glass.png','png');
  await page.setViewportSize({width:390,height:844});
  await page.selectOption('#density','16');
  await save('small.png','png');
  await fits(); await shot('night-narrow');
  render('--look', file('glass.json'), '--out', file('replay'));
  execFileSync(python, ['-c', `
from PIL import Image
for actual, expected in [('original','review/base/shop-night-24'),('restored','original'),
    ('activated','review/lit/shop-night-24'),('lit','activated'),('day','review/base/shop-day-24'),
    ('glass','replay/shop-night-24'),('small','replay/shop-night-16')]:
    a, b = (Image.open(path+'.png').convert('RGBA') for path in (actual, expected))
    assert a.size == b.size and a.tobytes() == b.tobytes(), (actual, expected)
assert Image.open('glass.png').tobytes() != Image.open('lit.png').tobytes()
`], { cwd:dir });

  // Move an interpolated selection onto the original palette, then edit one ink.
  await page.setViewportSize({width:1312,height:860});
  await page.selectOption('#part','@night-glass');
  await click('rampPreset');
  await page.waitForSelector('#glassLight-brightness:disabled');
  await idle();
  await save('cyan.json');
  const cyan = read('cyan.json');
  const glassStyle = look => look.selections.find(s => s.id === 'night-glass').style;
  assert.deepEqual(other(cyan), other(original));
  assert.equal(glassStyle(cyan).night.ramp[61], 46);
  await click('undo');
  await save('free.json');
  assert.deepEqual(read('free.json'), edited);
  await click('redo');
  await idle();
  await click('nightRamps');
  await page.waitForSelector('#nightRamps:enabled');
  await idle();
  await save('bounded.json');
  const bounded = read('bounded.json');
  assert.equal(bounded.selections.filter(s => s.style.night?.ramp).length, 3);
  assert.deepEqual(bounded.palette, original.palette);
  await page.locator('#ramps summary').click();
  await page.selectOption('#rampSource','61');
  await page.locator('#rampSwatches button').nth(0).click();
  await page.locator('#rampTo').filter({hasText:/^0 ·/}).waitFor();
  await save('custom.json');
  const custom = read('custom.json');
  const expected = structuredClone(bounded);
  glassStyle(expected).night.ramp[61] = 0;
  assert.deepEqual(custom, expected);
  await shot('ramp');
  await click('isolate');
  await save('custom.png','png');
  await click('isolate');
  await click('rampReset');
  await page.waitForSelector('#rampReset', {state:'hidden'});
  await save('cleared.json');
  assert.deepEqual(glassStyle(read('cleared.json')), {});
  assert.deepEqual(other(read('cleared.json')), other(bounded));
  await upload('custom.json');
  await page.reload();
  await page.waitForSelector('#variants button');
  await click('night');
  await idle();
  await save('custom-24.png','png');
  const broken = structuredClone(custom);
  glassStyle(broken).night.ramp[61] = 64;
  await page.setInputFiles('#file', {name:'broken.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(broken))});
  await page.getByText(/^未导入：.*ramp/).waitFor();
  await save('kept.json');
  assert.deepEqual(read('kept.json'), custom);
  await page.setViewportSize({width:390,height:844});
  await page.locator('#ramps summary').click();
  await fits(); await shot('ramp-narrow');
  render('--look', file('custom.json'), '--out', file('mapped-replay'));
  execFileSync(python, ['-B', '-c', `
import json
from PIL import Image
palette = {tuple(bytes.fromhex(s[1:])) for s in json.load(open('custom.json', encoding='utf8'))['palette']}
for path, density in [('custom',16),('custom-24',24)]:
    actual = Image.open(path+'.png').convert('RGBA')
    expected = Image.open(f'mapped-replay/shop-night-{density}.png').convert('RGBA')
    assert actual.size == expected.size and actual.tobytes() == expected.tobytes(), path
    assert all(rgb[:3] in palette for n, rgb in actual.getcolors(65) if rgb[3]), path
    assert Image.open(f'mapped-replay/shop-day-{density}.png').tobytes() == Image.open(f'review/lit/shop-day-{density}.png').tobytes()
`], {cwd:dir});

  await page.click('[data-tab=world]');
  await page.waitForSelector('#scene canvas');
  await click('woodland');
  await fits(); await shot('woodland-narrow');
  await page.setViewportSize({width:1312,height:860});
  await page.waitForFunction(() => document.querySelector('#scene canvas').width === 960);
  await shot('woodland');
  await save('woodland.png','png');
  await page.locator('#woodlandSettings-brassHighlight').press('Home');
  await save('matte.png','png');
  assert(!readFileSync(file('matte.png')).equals(readFileSync(file('woodland.png'))), 'Ring highlight did not change');
  await page.selectOption('#presets','night');
  await save('world.json');
  const world = read('world.json');
  assert.equal(world.kind, 'pixel-world/woodland-v1');
  assert.equal(world.brassHighlight, 0);
  assert.equal(world.lighting.daylight, .03);
  await click('compare'); await click('compare');
  await click('classic');
  await save('classic.json');
  assert.deepEqual(read('classic.json'), world.lighting);
  await upload('world.json');
  await page.reload();
  await page.waitForSelector('#woodland[aria-pressed=true]');
  await save('reload.json');
  assert.deepEqual(read('reload.json'), world);
  await page.setInputFiles('#file', {name:'invalid.json', mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({ ...world.lighting, brassHighlight:0 }))});
  await page.getByText(/^未导入：/).waitFor();
  await save('rejected.json');
  assert.deepEqual(read('rejected.json'), world);
  await click('reset');
  await click('passage');
  await page.waitForSelector('#crownCutout[aria-pressed=true]');
  await shot('through');
  const image = () => page.locator('#scene canvas').screenshot();
  const through = await image();
  await click('crownCutout');
  assert(!through.equals(await image()),'Foreground foliage did not cover the actor');
  await click('undo');
  assert(through.equals(await image()),'Undo lost the pose or lighting');
  await page.selectOption('#cue','143');
  const wide = await image();
  await click('wideRing');
  assert(!wide.equals(await image()),'Secondary ring thickness did not change');
  await save('passage.json');
  const passage = read('passage.json');
  assert.equal(passage.kind,'pixel-world/woodland-v2');
  assert.equal(passage.crownCutout,true);
  assert.equal(passage.wideRing,false);
  await page.selectOption('#presets','sunset');
  await click('compare'); await click('compare');
  assert.equal(await page.inputValue('#cue'),'143');
  await save('retuned.json');
  assert.deepEqual(read('retuned.json'), { ...passage, lighting:read('retuned.json').lighting });
  assert.notDeepEqual(read('retuned.json').lighting,passage.lighting);
  await click('woodland');await upload('passage.json');await page.reload();
  await page.waitForSelector('#crownCutout[aria-pressed=true]');
  await save('passage-restored.json');assert.deepEqual(read('passage-restored.json'),passage);
  await page.selectOption('#cue','0');await click('play');
  await page.waitForFunction(()=>document.querySelector('#cue').value!=='0');
  await click('play');
  await page.setViewportSize({width:390,height:844});await fits();await shot('through-narrow');

  const clockUrl = `http://127.0.0.1:${Number(port)+1}/`;
  await launchStudio(clockUrl,'--clock');
  await page.goto(clockUrl);
  await page.waitForSelector('#streetCanvas:visible');await idle();await fits();await shot('street-narrow');
  await page.setViewportSize({width:1312,height:860});
  const clockImage = () => page.locator('#streetCanvas').screenshot();
  await shot('street');
  const open = await clockImage();
  const switchPower = async (key, on) => {
    const selector = `[data-circuit="power-${key}"]`;
    await page.click(selector);
    await page.waitForSelector(`${selector}[aria-pressed=${on}]`);await idle();
  };
  await switchPower('middle',false);
  assert(!open.equals(await clockImage()));
  await switchPower('middle',true);
  assert(open.equals(await clockImage()));
  await page.selectOption('#part','@glass-middle');
  await page.waitForSelector('#rampPreset:visible');
  await click('rampPreset');await page.waitForSelector('#rampReset:visible');await idle();
  const mint = await clockImage();
  assert(!mint.equals(open));
  await click('storeHours');
  await page.waitForSelector('[data-circuit="power-entry"][aria-pressed=false]');await idle();
  await page.waitForSelector('#ramps',{state:'hidden'});
  await shot('shut');assert(!mint.equals(await clockImage()));
  await save('clock-shut.json');await save('closed.png','png');
  await click('storeHours');
  await page.waitForSelector('[data-circuit="power-entry"][aria-pressed=true]');await idle();
  assert(mint.equals(await clockImage()),'The glass ramp was lost on reopening');
  await save('clock.json');await click('isolate');await save('street-night-24.png','png');await click('isolate');
  await click('streetView');await save('clock-night-24.png','png');
  await click('streetView');await page.selectOption('#density','16');await save('street-night-16.png','png');
  await click('day');await save('street-day-16.png','png');await click('night');
  await click('reset');await upload('clock.json');await idle();
  await save('restored-clock.json');assert.deepEqual(read('restored-clock.json'),read('clock.json'));
  render('--clock','--street','--look',file('clock.json'),'--out',file('street-replay'));
  execFileSync(python,['-B','-c',`
from PIL import Image
for name in ('street-night-24','clock-night-24','street-night-16','street-day-16'):
    a,b = [Image.open(folder+name+'.png').convert('RGBA') for folder in ('','street-replay/')]
    assert a.size == b.size and a.tobytes()==b.tobytes(), name
`],{cwd:dir});
  assert.deepEqual(errors, []);
  console.log('Pixel Studio: review, night masks, PNG and CLI parity, glass edits, palette ramps, undo, W3, passage, circuit shutdown, presets, reload, invalid import and narrow layout passed.', dir);
} finally {
  for (const server of servers) server.kill();
  await browser?.close();
}
