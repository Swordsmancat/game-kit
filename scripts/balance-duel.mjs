import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import { discoverWorkspaceAliases } from './workspaceAliases.mjs';

const { values } = parseArgs({ options: { verify: { type: 'boolean' } } });
const repo = resolve(import.meta.dirname, '..');
const source = join(import.meta.dirname, 'balance-duel');
const output = join(repo, 'test-results/balance-duel');
const entry = join(output, 'index.html');
const html = readFileSync(join(source, 'index.html'), 'utf8');
const { outputFiles } = await build({ entryPoints: [join(source, 'page.mjs')], alias: discoverWorkspaceAliases(repo),
  bundle: true, write: false, format: 'iife', platform: 'browser', target: 'es2022', charset: 'utf8', minify: true });
mkdirSync(output, { recursive: true });
writeFileSync(entry, html.replace('</main>', () => `</main>\n<script>${outputFiles[0].text}</script>`));
const url = pathToFileURL(entry).href;
console.log(url);
if (values.verify) {
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? 'msedge' });
  try {
    const page = await browser.newPage({ viewport: { width: 1120, height: 840 }, offline: true });
    page.setDefaultTimeout(3000);
    const errors = [], observations = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', request => { if (!request.url().startsWith('file:')) errors.push(request.url()); });
    const observe = async (name, a, b, counter) => {
      const fixed = await page.locator('#fixed strong').innerText();
      const variable = await page.locator('#variable strong').innerText();
      const risk = await page.locator('#variable .danger').innerText();
      assert.deepEqual([fixed, variable, risk], [`${a}% 击杀`, `${b}% 击杀`, `反击 ${counter}%`], name);
      assert(await page.locator('#report').isVisible());
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      observations.push({ name, url: page.url(), fixed, variable, risk, chance: await page.locator('#chance').innerText() });
    };
    await page.goto(url);
    await observe('同均值', 100, 50, 50);
    await page.screenshot({ path: join(output, 'opening.png'), fullPage: true });
    await page.click('#threshold');
    await observe('血量反转', 0, 50, 50);
    await page.click('#tie');
    await observe('敌方先手', 0, 0, 100);
    await page.selectOption('[name=sameTick]', 'attack-first');
    await observe('我方先手', 100, 75, 25);
    await page.click('#stun');
    await observe('未杀但打断', 0, 0, 50);
    await page.click('#pity');
    await observe('保证前一抽', 0, 75, 25);
    await page.fill('[name=misses]', '3');
    await observe('保证抽', 0, 100, 0);
    await page.selectOption('[name=mode]', 'prd');
    await page.fill('[name=misses]', '0');
    await observe('PRD 重置', 0, 30.21, 69.79);
    await page.selectOption('[name=mode]', 'bag');
    await page.selectOption('[name=bag]', 'high');
    await page.reload();
    await observe('换袋并重载', 0, 100, 0);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.click('#tuning summary');
    await page.fill('[name=counterTick]', '7');
    await page.fill('[name=comboPercent]', '150');
    await page.fill('[name=hp]', '23');
    await page.click('#distribution summary');
    await observe('逐击取整', 100, 50, 50);
    assert.match(await page.locator('#totals').innerText(), /22 点/);
    await page.screenshot({ path: join(output, 'mobile.png'), fullPage: true });
    await page.fill('[name=hp]', '0');
    assert(await page.locator('#error').isVisible());
    assert(await page.locator('#report').isHidden());
    await page.click('#reset');
    await observe('恢复例题', 100, 50, 50);
    assert.deepEqual(errors, []);
    writeFileSync(join(output, 'verification.json'), JSON.stringify(observations, null, 2));
    console.log(`离线交互通过 ${observations.length} 组。`);
  } finally {
    await browser.close();
  }
}
