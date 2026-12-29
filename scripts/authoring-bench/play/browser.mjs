import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

export async function withPage(project, scratch, run) {
  const server = await createServer({
    root: project, cacheDir: join(scratch, 'vite'), configFile: false, logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, hmr: false, fs: { allow: [project] } },
    optimizeDeps: { noDiscovery: true },
  });
  let browser;
  try {
    await server.listen();
    const channel = process.env.E2E_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'bundled');
    browser = await chromium.launch(channel === 'bundled' ? {} : { channel });
    const page = await browser.newPage({ baseURL: server.resolvedUrls.local[0] });
    page.setDefaultTimeout(3500);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
    const result = await run(page);
    assert.deepEqual(errors, [], 'Uncaught errors or missing resources');
    return result;
  } finally {
    await browser?.close();
    await server.close();
  }
}

export async function frame(page, directory, name) {
  const path = join(directory, `${name}.png`);
  await page.screenshot({ path, animations: 'disabled' });
  return path;
}

// Hit-test in viewport coordinates before dispatch. Locator.click can scroll a
// clipped action into view, so send an actual mouse event at the observed point.
export async function inspect(page, selectors) {
  return page.evaluate(selectors => Object.fromEntries(selectors.map(selector => {
    const node = document.querySelector(selector);
    if (!node) throw new Error(`Missing ${selector}`);
    const { width, height, left, top, right, bottom } = node.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const visible = node.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && width > 0 && height > 0 &&
      left >= -0.5 && top >= -0.5 && right <= innerWidth + 0.5 && bottom <= innerHeight + 0.5;
    const hit = (x, y) => {
      const target = document.elementFromPoint(x, y);
      return node.contains(target) ? selector : target?.closest('button, .report, [id]')?.id || target?.className || null;
    };
    const samples = [[.5, .5], [.25, .3], [.75, .7]].map(([u, v]) => hit(left + width * u, top + height * v));
    return [selector, { x, y, width, height, visible, samples, text: node.textContent.trim(),
      disabled: node.disabled, size: parseFloat(getComputedStyle(node).fontSize) }];
  })), selectors);
}

export function checkButton(selector, box) {
  assert.ok(box.visible && box.width >= 36 && box.height >= 32, `${selector} off-screen or too small`);
  assert.ok(box.samples.every(target => target === selector), `${selector} intercepted by ${box.samples.join(', ')}`);
}

export async function click(page, selector) {
  const box = (await inspect(page, [selector]))[selector];
  checkButton(selector, box);
  assert.equal(box.disabled, false, `${selector} is disabled`);
  await page.mouse.click(box.x, box.y);
}
