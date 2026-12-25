// Real browser draw loop, normal controls, no bridge, injected state or external project.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { chromium } from '@playwright/test';
import { analyzeReadability } from '../scripts/play-evidence/readability.mjs';

const html = `<!doctype html><meta charset="utf-8"><title>Parcel run</title>
<style>body { margin: 0 } canvas { display: block; width: 320px; height: 180px }</style>
<canvas width="640" height="360"></canvas>
<label><input type="checkbox" id="observe">Observe projection</label>
<label><input type="checkbox" id="hold">Hold after launch</label>
<button>Launch</button><output></output><pre></pre>
<script type="module">
import { createProjectionSampler } from './projection.mjs';
const canvas = document.querySelector('canvas'), ctx = canvas.getContext('2d');
const button = document.querySelector('button'), result = document.querySelector('output');
button.onclick = () => {
  const observe = document.querySelector('#observe').checked;
  const hold = document.querySelector('#hold').checked;
  const gaps = [], costs = [];
  let sampler, origin, previous, x = 40, delivered = 0;
  button.disabled = true;
  const finish = () => {
    const track = sampler?.stop({ complete: delivered === 1 });
    document.querySelector('pre').textContent = JSON.stringify({ outcome: { delivered, x }, gaps, costs, track });
    result.value = 'Delivered: ' + delivered;
  };
  function draw(now) {
    if (previous !== undefined) gaps.push(now - previous);
    previous = now;
    if (origin === undefined) {
      origin = now;
      if (observe) sampler = createProjectionSampler({ viewport: { width: innerWidth, height: innerHeight }, originMs: now });
    }
    x += 20;
    if (x >= 520) delivered++;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#187749';
    ctx.fillRect(520, 160, 80, 40);
    ctx.fillStyle = '#172047';
    ctx.fillRect(x - 12, 168, 24, 24);
    ctx.fillStyle = '#b5350d';
    ctx.fillRect(x - 20, 130, 40, 20);
    const before = performance.now();
    sampler?.sample(now, () => ({
      cursor: { event: 'dispatch', elapsedMs: now - origin, paused: false, speed: 1 },
      targets: [{ id: 'parcel', x: x / 2, y: 90 }],
      labels: [{ id: 'marker', generation: 1, events: ['dispatch'], target: 'parcel',
        x: (x - 20) / 2, y: 65, width: 20, height: 10 }],
    }));
    costs.push(performance.now() - before);
    if (hold) {
      result.value = 'Held';
      button.disabled = false;
      button.textContent = 'End';
      button.onclick = finish;
      // A real navigation ends a held segment before any further frames can be drawn.
      window.addEventListener('pagehide', () => {
        sessionStorage.setItem('held', JSON.stringify(sampler?.stop({ complete: true })));
      }, { once: true });
    } else if (delivered) finish();
    else requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
};
</script>`;

const moduleSource = readFileSync(new URL('../scripts/play-evidence/projection.mjs', import.meta.url));
const server = createServer((request, response) => {
  if (request.url === '/') {
    response.writeHead(200, { 'Content-Type': 'text/html', 'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp' }).end(html);
  } else if (request.url === '/projection.mjs') response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(moduleSource);
  else response.writeHead(404).end();
});

function measurements({ gaps, costs }) {
  assert.equal(gaps.length, 23);
  assert.equal(costs.length, 24);
  assert.ok(gaps.every(ms => ms > 0) && costs.every(ms => Number.isFinite(ms) && ms >= 0));
  const mean = values => values.reduce((sum, n) => sum + n, 0) / values.length;
  return { frames: costs.length, meanGapMs: mean(gaps), maxGapMs: Math.max(...gaps),
    meanTapMs: mean(costs), maxTapMs: Math.max(...costs) };
}

const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL || 'msedge' });
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/`;
  const page = await browser.newPage({ viewport: { width: 500, height: 300 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const cdp = await page.context().newCDPSession(page);
  async function listeners() {
    let total = 0;
    for (const expression of ['document', 'window']) {
      const { result: { objectId } } = await cdp.send('Runtime.evaluate', { expression });
      const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId });
      total += listeners.filter(({ type }) => ['visibilitychange', 'pagehide', 'resize'].includes(type)).length;
      await cdp.send('Runtime.releaseObject', { objectId });
    }
    return total;
  }
  const read = async () => JSON.parse(await page.locator('pre').innerText());
  async function launch(observe, hold = false) {
    await page.goto(url);
    await page.getByLabel('Observe projection').setChecked(observe);
    await page.getByLabel('Hold after launch').setChecked(hold);
    const before = await listeners();
    await page.getByRole('button', { name: 'Launch' }).click();
    await page.getByText(hold ? 'Held' : 'Delivered: 1', { exact: true }).waitFor();
    return (await listeners()) - before;
  }
  assert.equal(await launch(false), 0);
  const baseline = await read();
  assert.equal(baseline.track, undefined);
  assert.equal(await launch(true), 0);
  const observed = await read();
  assert.deepEqual(observed.outcome, baseline.outcome);
  assert.deepEqual(observed.outcome, { delivered: 1, x: 520 });
  const { tracks: [track] } = analyzeReadability({ build: 'parcel', tracks: [{ id: 'courier', scene: 'handoff',
    mode: 'observed', expected: [{ id: 'dispatch', ms: 0, target: 'parcel' }], outcome: observed.outcome, ...observed.track }] });
  assert.equal(track.complete, true);
  assert.equal(track.summary.frames, 24);
  assert.equal(track.events[0].visibleFrames, 24);
  assert.equal(track.events[0].first[0].distancePx, 20);
  assert.equal(track.motion.maxScreen.screenPx, 10);
  assert.equal(track.motion.maxRelative.relativePx, 0);
  const off = measurements(baseline), on = measurements(observed);
  assert.ok(Math.abs(track.sampling.maxGapMs - on.maxGapMs) < 1e-6);
  console.log({ outcome: observed.outcome, off, on, deltaMeanTapMs: on.meanTapMs - off.meanTapMs });

  // Interrupt a stationary scene without invoking the projection callback again.
  const heldListeners = await launch(true, true);
  assert.ok(heldListeners > 1);
  await page.setViewportSize({ width: 480, height: 300 });
  await page.getByRole('button', { name: 'End' }).click();
  const resized = await read();
  assert.equal(resized.track.complete, false);
  assert.equal(resized.track.interruption, 'viewport-changed');
  await launch(true, true);
  await page.reload();
  const hidden = await page.evaluate(() => JSON.parse(sessionStorage.getItem('held')));
  assert.equal(hidden.complete, false);
  assert.equal(hidden.interruption, 'visibility-changed');
  assert.deepEqual(errors, []);
  console.log('Canvas projection: entry, listener cleanup, resize and navigation passed');
} finally {
  await browser.close();
  server.close();
}
