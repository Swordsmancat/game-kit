import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

// Measure browser cadence independently from work submitted by the game.
const entry = resolve(process.argv[2] ?? 'test-results/pixel-combat/index.html');
const viewport = { width: 1280, height: 848 };
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage({ viewport });
  const report = { browser: browser.version(), viewport, scenes: {} };
  await page.addInitScript(() => {
    let draws = 0, uploads = 0, pixels = 0, callbackMs = 0;
    const gl = WebGL2RenderingContext.prototype;
    for (const key of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
      const draw = gl[key];
      gl[key] = function (...args) { draws++; return draw.apply(this, args) };
    }
    for (const key of ['texImage2D', 'texSubImage2D']) {
      const upload = gl[key];
      gl[key] = function (...args) {
        const source = args.at(-1);
        if (source instanceof HTMLCanvasElement) { uploads++; pixels += source.width * source.height }
        return upload.apply(this, args);
      };
    }
    const raf = requestAnimationFrame.bind(window);
    window.requestAnimationFrame = fn => raf(now => {
      const start = performance.now();
      fn(now);
      callbackMs += performance.now() - start;
    });
    window.sampleFrames = async () => {
      const intervals = [], costs = [];
      for (let i = 0; i < 4; i++) await new Promise(raf);
      let last = await new Promise(raf);
      draws = uploads = pixels = callbackMs = 0;
      for (let i = 0; i < 24; i++) {
        const now = await new Promise(raf);
        intervals.push(now - last);
        costs.push(callbackMs);
        callbackMs = 0;
        last = now;
      }
      const stats = values => {
        values.sort((a, b) => a - b);
        return { median: +values[12].toFixed(2), p95: +values[22].toFixed(2) };
      };
      return { frames: intervals.length, intervalMs: stats(intervals), callbackMs: stats(costs),
        draws, canvasUploads: uploads, canvasPixels: pixels, tick: Number(document.querySelector('canvas')?.dataset.tick ?? 0) };
    };
  });
  const sample = () => page.evaluate(() => window.sampleFrames());
  await page.goto('about:blank');
  report.blank = await sample();
  await page.goto(pathToFileURL(entry).href);
  for (const scene of ['kiln', 'tide']) {
    if (scene === 'tide') await page.keyboard.press('m');
    const canvas = page.locator(`canvas[data-scene="${scene}"]`);
    await canvas.waitFor();
    await page.locator('main canvas:not([data-scene])').waitFor({state:'detached'});
    await page.keyboard.press('Enter');
    const active = await sample();
    assert(active.draws > 0 && active.canvasUploads > 0 && active.tick > 0);
    await page.keyboard.press('Space');
    const paused = await sample();
    assert.equal(await canvas.getAttribute('data-paused'), 'true');
    await page.setViewportSize({ width: 960, height: 636 });
    await page.waitForFunction(() => document.querySelector('canvas').width === 960);
    assert.equal(Number(await canvas.getAttribute('data-tick')), paused.tick);
    await page.keyboard.press('Period');
    await page.waitForFunction(t => Number(document.querySelector('canvas').dataset.tick) === t + 1, paused.tick);
    await page.keyboard.press('Space');
    await page.waitForFunction(t => Number(document.querySelector('canvas').dataset.tick) > t + 1, paused.tick);
    await page.setViewportSize(viewport);
    await page.waitForFunction(() => document.querySelector('canvas').width === 1280);
    report.scenes[scene] = { active, paused };
  }
  console.log(JSON.stringify(report, null, 2));
} finally { await browser.close() }
