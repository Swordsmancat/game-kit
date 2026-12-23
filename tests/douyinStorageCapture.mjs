// Opt-in: node tests/douyinStorageCapture.mjs (system Edge, or E2E_CHANNEL=bundled).
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

// Install before the normal web entry starts. Only the save slot is faulted;
// inspection uses the native getter and never seeds or repairs the player's save.
function observeSlot({ key, fault }) {
  const { getItem, setItem } = Storage.prototype;
  const probe = window.slotProbe = { fault, calls: [], peek: () => getItem.call(localStorage, key) };
  Storage.prototype.getItem = function (name) {
    if (this === localStorage && name === key) {
      if (probe.fault === 'first-read' || probe.fault === 'read') {
        if (probe.fault === 'first-read') probe.fault = null;
        probe.calls.push('read failed');
        throw new DOMException('Slot unavailable', 'SecurityError');
      }
      probe.calls.push('read');
    }
    return getItem.call(this, name);
  };
  Storage.prototype.setItem = function (name, value) {
    if (this === localStorage && name === key) {
      if (probe.fault === 'write') {
        probe.calls.push('write failed');
        throw new DOMException('Slot full', 'QuotaExceededError');
      }
      probe.calls.push('write');
    }
    return setItem.call(this, name, value);
  };
}

function assertReadOnly(snapshot, raw, expected = 'read') {
  assert.deepEqual(snapshot, { raw, calls: [expected] });
}

function assertRound(before, after) {
  const prev = JSON.parse(before).state;
  const next = JSON.parse(after).state;
  const { lastRoll } = next;
  assert.ok(Number.isInteger(lastRoll) && lastRoll >= 1 && lastRoll <= 6);
  const score = prev.score + lastRoll * 100;
  assert.deepEqual(next, {
    ...prev, round: prev.round + 1, energy: prev.energy - 1, lastRoll, score, bestScore: Math.max(prev.bestScore, score),
  });
}

async function exercise(context, url) {
  const errors = [];
  let page;
  const inspect = () => page.evaluate(() => ({
    raw: window.slotProbe.peek(), calls: window.slotProbe.calls.splice(0),
  }));
  async function boot(fault = null) {
    await page?.close();
    page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(error));
    await page.addInitScript(observeSlot, { key: 'gk_douyin_run_state_v1', fault });
    await page.goto(url);
    await page.waitForFunction(() => window.slotProbe.calls.length > 0);
    return inspect();
  }
  // The viewport matches the template's 540 x 960 design canvas at DPR 1.
  const centers = { play: 446, ad: 533, sidebar: 613, reset: 772 };
  async function click(button) {
    await page.locator('#game-canvas').click({ position: { x: 270, y: centers[button] } });
    return inspect();
  }

  const fresh = await boot();
  assert.ok(fresh.calls.includes('write'), 'An empty slot should get an initial save');
  const first = await click('play');
  assertRound(fresh.raw, first.raw);
  const progress = await click('play');
  assertRound(first.raw, progress.raw);

  // Only the very first read fails. An automatic save could now overwrite the old slot.
  assertReadOnly(await boot('first-read'), progress.raw, 'read failed');
  assertReadOnly(await click('play'), progress.raw);
  const resumed = await click('play');
  assertRound(progress.raw, resumed.raw);

  assertReadOnly(await boot('read'), resumed.raw, 'read failed');
  for (const button of ['play', 'ad', 'sidebar', 'reset']) {
    assertReadOnly(await click(button), resumed.raw, 'read failed');
  }
  await page.evaluate(() => { window.slotProbe.fault = null; });
  assertReadOnly(await click('sidebar'), resumed.raw);
  // The next tap invokes the template's own Web sidebar-return simulation.
  const claimed = await click('sidebar');
  const prev = JSON.parse(resumed.raw).state;
  assert.equal(prev.sidebarRewardClaimed, false);
  assert.deepEqual(JSON.parse(claimed.raw).state, {
    ...prev, sidebarRewardClaimed: true, score: prev.score + 200,
    bestScore: Math.max(prev.bestScore, prev.score + 200), energy: prev.energy + 2,
  });
  assert.equal((await click('sidebar')).raw, claimed.raw, 'Repeat visits must not double the reward');

  assertReadOnly(await boot('write'), claimed.raw);
  const full = await click('play');
  assert.ok(full.calls.includes('write failed'), 'The round must reach the failing storage write');
  assert.equal(full.raw, claimed.raw);
  assertReadOnly(await boot(), claimed.raw);
  const restarted = await click('play');
  assertRound(claimed.raw, restarted.raw);
  assert.deepEqual(errors, []);
  console.log('Douyin Web storage: transient and persistent read failures, sidebar return, quota failure and restart passed');
}

const server = await createServer({
  root: join(import.meta.dirname, '../templates/douyin-game'),
  server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error',
});
const channel = process.env.E2E_CHANNEL ?? 'msedge';
let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    ...(channel === 'bundled' ? {} : { channel }), headless: true, args: ['--enable-webgl', '--use-gl=angle'],
  });
  const context = await browser.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 1 });
  await exercise(context, server.resolvedUrls.local[0]);
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
