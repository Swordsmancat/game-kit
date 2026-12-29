// Opt-in real Edge integration. No build, dev server, or player profile required.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { captureStaticDelivery as capture } from '../scripts/play-evidence/static-delivery.mjs';
import { compareStaticDelivery } from '../scripts/play-evidence/static-package.mjs';

const channel = process.env.E2E_CHANNEL ?? 'msedge';
const browser = await chromium.launch(channel === 'bundled' ? {} : { channel });
const captureStaticDelivery = (directory, driver) => capture(directory, driver, { browser, channel });
const root = mkdtempSync(join(tmpdir(), 'static-edge-'));
const write = (file, text) => writeFileSync(join(root, file), text);
const html = `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">
  <button data-testid="local">Local</button><button data-testid="lazy">Lazy</button>
  <output data-testid="score"></output><script type="module" src="./app.js"></script>`;
const route = id => ({ id,
  async play({ click, text }) {
    await click(id);
    return { score: await text('score') };
  },
  verify: result => result.score === '42',
});
try {
  write('index.html', html);
  write('app.js', `const score = document.querySelector('output');
    document.querySelector('[data-testid=local]').onclick = () => score.value = '42';
    document.querySelector('[data-testid=lazy]').onclick = async () => score.value = (await import('./lazy.js')).value;`);
  write('lazy.js', `export const value = '42';`);
  const first = await captureStaticDelivery(root, route('local'));
  assert.deepEqual(first.loaded, ['app.js', 'index.html']);
  const second = await captureStaticDelivery(root, route('lazy'));
  assert.deepEqual(second.loaded, ['app.js', 'index.html', 'lazy.js']);
  assert.deepEqual(compareStaticDelivery(first, second), { bundle: 'same', loaded: 'changed', route: 'changed', result: 'same' });
  write('lazy.js', `export const value = '43';`);
  const third = await captureStaticDelivery(root, route('local'));
  assert.deepEqual(compareStaticDelivery(first, third), { bundle: 'changed', loaded: 'same', route: 'same', result: 'same' });
  await assert.rejects(captureStaticDelivery(root, route('lazy')), /判据未通过/);
  await assert.rejects(captureStaticDelivery(root, { ...route('local'), async play({ click }) {
    await click('local');
    return { score: '42' };
  } }), /操作后观察/);
  write('index.html', html + '<script>window.__GAME_KIT_DEV__ = {}</script>');
  await assert.rejects(captureStaticDelivery(root, route('local')), /开发桥/);
  write('index.html', html + '<img src="https://blocked.invalid/offsite.png">');
  await assert.rejects(captureStaticDelivery(root, route('local')), /越界/);
  write('index.html', html + '<img src="missing.png">');
  await assert.rejects(captureStaticDelivery(root, route('local')), /产物缺失/);
  write('index.html', html + '<script>throw Error("broken boot")</script>');
  await assert.rejects(captureStaticDelivery(root, route('local')), /未处理异常/);
  write('index.html', html);
  await assert.rejects(captureStaticDelivery(root, { ...route('local'), async verify() {
    write('lazy.js', 'export const value = 0;');
    return true;
  } }), /验收期间成品目录发生变更/);
  console.log('Static release checks passed', first.browser);
} finally {
  await browser.close();
  rmSync(root, { recursive: true, force: true });
}
