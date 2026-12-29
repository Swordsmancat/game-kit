import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

assert.equal(process.argv.length, 3, '用法：node experiments/semantic-selectors/night-edits/studio.mjs <OUT>');
const out = resolve(process.argv[2]);
const edge = join(out, 'edge');
mkdirSync(edge, { recursive:true });
const root = resolve(import.meta.dirname, '../../..');
const tools = join(root, 'tools/asset-pipelines');
const renderer = join(tools, 'pixel-b');
const hall = join(root, '.local/hd-pixel/sculta/vesper');
const models = { book:'shop', normal:'academy', wide:'wide' };
const titles = { base:'本轮原稿', glass:'只改玻璃色', entry:'只增强入口暖光', warm:'玻璃稿上增强入口暖光', side:'续改窗侧与窗台' };
const review = (key, round) => join(out, key, round, 'review.json');
const report = { channel:'msedge', frames:[], screenshots:[], errors:[] };

async function serve(key, stem, run) {
  // Studio requires a nonzero port. Trust only this child's own listening announcement.
  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  const closed = once(probe, 'close');
  probe.close();
  await closed;
  const url = `http://127.0.0.1:${port}/`;
  const server = spawn(process.execPath, [join(tools, 'pixel-studio/serve.mjs'), '--port', String(port),
    '--model', join(key === 'book' ? renderer : hall, stem + '.glb'),
    '--recipe', join(renderer, key === 'book' ? 'shop.json' : 'hall.json'), '--review', review(key, 'single')],
  { windowsHide:true, stdio:['ignore','pipe','inherit'], env:{ ...process.env, PYTHONDONTWRITEBYTECODE:'1' } });
  const stopped = new Promise(done => server.once('close', done));
  let timer;
  try {
    await new Promise((ready, fail) => {
      timer = setTimeout(() => fail(new Error(`${key} 调色台启动超时`)), 30000);
      server.once('error', fail);
      server.once('exit', code => fail(new Error(`${key} 调色台提前退出 ${code}`)));
      let log = '';
      server.stdout.setEncoding('utf8').on('data', text => {
        log += text;
        if (log.includes(url)) ready();
      });
    });
    clearTimeout(timer);
    await run(url);
  } finally {
    clearTimeout(timer);
    if (server.pid && server.exitCode === null && server.signalCode === null) {
      // The preview renderer is a Python subprocess of this Studio instance.
      if (process.platform === 'win32') execFileSync('taskkill.exe', ['/PID', String(server.pid), '/T', '/F'], { windowsHide:true });
      else server.kill();
    }
    await stopped;
  }
}

// Decode native canvas snapshots and formal PNGs losslessly, including alpha and hidden RGB.
function compare(frames) {
  const result = execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-B', '-c', `
import json, sys
from PIL import Image
results = []
for item in json.load(sys.stdin):
    actual, expected = [Image.open(item[k]).convert('RGBA') for k in ('actual', 'expected')]
    record = {'size':actual.size, 'expectedSize':expected.size}
    if actual.size == expected.size:
        a, b = actual.tobytes(), expected.tobytes()
        record['differentPixels'] = 0
        if a != b:
            for index, (x, y) in enumerate(zip(actual.getdata(), expected.getdata())):
                if x != y:
                    if not record['differentPixels']:
                        record['firstDifference'] = {'xy':[index % actual.width, index // actual.width], 'actual':x, 'expected':y}
                    record['differentPixels'] += 1
    results.append(record)
print(json.dumps(results))
`], { cwd:out, input:JSON.stringify(frames), encoding:'utf8' });
  const results = JSON.parse(result);
  frames.forEach((frame, i) => Object.assign(frame, results[i]));
  for (const frame of frames) assert.equal(frame.differentPixels, 0, JSON.stringify(frame));
}

async function exercise(browser, key, stem, url) {
  const page = await browser.newPage({ viewport:{ width:1360, height:920 } });
  page.setDefaultTimeout(45000);
  page.on('pageerror', error => report.errors.push(`${key} ${error.message}`));
  page.on('console', msg => { if (msg.type() === 'error') report.errors.push(`${key} ${msg.text()}`); });
  const start = report.frames.length;
  const click = id => page.locator('#' + id).click();
  const variant = id => page.locator('#variants button').filter({ hasText:titles[id] });
  const idle = () => page.locator('#png:enabled').waitFor();
  const shot = async name => {
    const file = `studio-${key}-${name}.png`;
    await page.screenshot({ path:join(edge, file) });
    report.screenshots.push(file);
  };
  const load = async (model, round) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click('load')]);
    await chooser.setFiles(review(model, round));
  };
  let step = '启动';
  async function check(action, round, id, period = 'night') {
    step = action;
    await variant(id).and(page.locator('[aria-pressed=true]')).waitFor();
    await idle();
    if (await page.locator('#' + period).getAttribute('aria-pressed') !== 'true') await click(period);
    const density = page.locator('#density');
    const current = Number(await density.inputValue());
    for (const d of [current, current === 24 ? 16 : 24]) {
      if (d !== current) await density.selectOption(String(d));
      await idle();
      const actual = `edge/studio-${key}-${action}-${period}-${d}.png`;
      const expected = `${key}/${round}/${id}/${stem}-${period}-${d}.png`;
      const data = await page.locator('#sprite:visible').evaluate(canvas => canvas.toDataURL('image/png'));
      writeFileSync(join(out, actual), Buffer.from(data.split(',')[1], 'base64'));
      report.frames.push({ key, action, round, id, period, density:d, actual, expected });
      if (d === 24 && ['base','glass','entry','restored','warm','side'].includes(action)) await shot(action);
    }
  }
  try {
    await page.goto(url);
    // Loading a review only populates the list. Explicitly choose its approved lit base.
    for (const id of ['base','glass','entry']) {
      step = id;
      await variant(id).click();
      await check(id, 'single', id);
    }
    await check('day', 'single', 'entry', 'day');
    for (const [action, button, id] of [['undo','undo','glass'], ['redo','redo','entry'],
      ['undo-again','undo','glass'], ['restored','undo','base']]) {
      await click(button);
      await check(action, 'single', id);
    }
    await click('redo');
    await check('resume', 'single', 'glass');
    const continuations = [['follow','warm']];
    if (key !== 'book') continuations.push(['window','side']);
    for (const [round, id] of continuations) {
      step = round;
      await load(key, round);
      await variant(id).waitFor();
      await check(`${round}-base`, round, 'base');
      await variant(id).click();
      await check(id, round, id);
      await click('undo');
      await check(`${round}-undo`, round, 'base');
      await click('redo');
      await check(`${round}-redo`, round, id);
    }
    if (key === 'wide') {
      step = '原窗误导入';
      await load('normal', 'window');
      const rejection = page.locator('#notice').filter({ hasText:/^未导入：STALE · 此改稿使用了不同的模型或材质配方。$/ });
      await rejection.waitFor();
      report.rejection = { review:'normal/window', target:key, message:await rejection.innerText() };
      await shot('stale');
      await check('after-stale', 'window', 'side');
    }
    compare(report.frames.slice(start));
    assert.deepEqual(report.errors, []);
  } catch (error) {
    if (!page.isClosed()) {
      await shot('failure');
      report.status = await page.locator('#busy:visible, #notice:visible').allTextContents();
    }
    throw new Error(`${key} ${step} ${JSON.stringify(report.status)} ${error.message}`, { cause:error });
  } finally {
    await page.close();
  }
}

let browser;
try {
  browser = await chromium.launch({ channel:'msedge' });
  report.version = browser.version();
  for (const [key, stem] of Object.entries(models)) await serve(key, stem, url => exercise(browser, key, stem, url));
  report.ok = true;
  console.log(`Edge 调色台核对通过，共 ${report.frames.length} 帧，原窗稿已被宽窗拒绝。`);
} catch (error) {
  report.ok = false;
  report.errors.push(error.message);
  throw error;
} finally {
  writeFileSync(join(edge, 'studio.json'), JSON.stringify(report, null, 2) + '\n');
  await browser?.close();
}
