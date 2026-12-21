import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { bundleGame } from '../field-trial/stage.mjs';

const folder = resolve('test-results/otter-bend');
mkdirSync(folder, { recursive: true });
const game = join(folder, 'index.html');
const html = await bundleGame('experiments/otter-bend');
writeFileSync(game, html);
if (process.argv.includes('--build')) {
  console.log(game);
  process.exit(0);
}
const routes = ['RR', 'RRLU', 'DDULL', 'RRLDLRR', 'LLUDRUUL', 'RDDULDDR', 'RRLDDDURRRLD', 'RRRUDDULLDDRL'];
const labels = { L: '左', R: '右', U: '上', D: '下' };
const keys = { L: 'ArrowLeft', R: 'ArrowRight', U: 'ArrowUp', D: 'ArrowDown' };
const browser = await chromium.launch({ channel: 'msedge' });
const log = { sha256: createHash('sha256').update(html).digest('hex'), browser: browser.version(),
  errors: [], requests: [], inputs: [], wins: [], evidence: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 780 }, hasTouch: true });
  page.on('pageerror', e => log.errors.push(String(e)));
  page.on('request', r => { if (r.url() !== pathToFileURL(game).href) log.requests.push(r.url()); });
  await page.goto(pathToFileURL(game).href);
  const info = page.locator('#info');
  const button = name => page.getByRole('button', { name, exact: true });
  const shot = async name => {
    await page.screenshot({ path: join(folder, `${name}.png`) });
    log.evidence.push({ name, message: await info.innerText(), viewport: page.viewportSize() });
  };
  async function hit(name) {
    await button(name).click({ timeout: 2500 });
    log.inputs.push(name);
  }
  async function step(d, mode = 'mouse', frames = false) {
    const target = button(`向${labels[d]}跳`);
    await target.waitFor({ timeout: 2200 });
    if (mode === 'keyboard') await page.keyboard.press(keys[d]);
    else if (mode === 'touch') await target.tap();
    else {
      // Alternate center and off-center pointer positions within a visible landing area.
      const box = await target.boundingBox();
      await page.mouse.click(box.x + box.width * (log.inputs.length % 2 ? 0.66 : 0.38), box.y + box.height * 0.48);
    }
    log.inputs.push({ d, mode });
    if (frames) {
      await page.waitForTimeout(115); await shot('leap');
      await page.waitForTimeout(100); await shot('bridge');
      await page.waitForTimeout(180); await shot('pursuit');
    }
    await page.waitForSelector('#targets button, #primary:visible', { timeout: 3000 });
  }
  const expect = async text => assert.match(await info.innerText(), text);
  await shot('arrival');
  await hit('玩法'); await shot('rules'); await hit('回到河边');
  await hit('关闭声音'); await hit('开启声音');
  await page.keyboard.press('ArrowUp');
  await expect(/一起回家/);
  for (const [i, route] of routes.entries()) {
    assert.equal(await page.locator('#number').innerText(), String(i+1).padStart(2,'0'));
    if (i === 1) {
      await step('R'); await step('U'); await expect(/小獭还没到/); await shot('alone');
      for (const d of 'DRLU') await step(d);
      await expect(/一起到家/); await shot('recovered');
      await hit('重来'); await step('R');
      await button('向右跳').hover(); await shot('choice');
      await step('L');
      await expect(/桥接不上/); await shot('wrong');
      await hit('收回木卷'); await hit('提示'); await expect(/向右跳/);
      await hit('重来');
      await page.setViewportSize({ width: 390, height: 844 });
      await shot('portrait');
    }
    if (i === 2) {
      await step('D', 'touch'); await shot('vertical-choice'); await step('L', 'touch'); await expect(/桥接不上/);
      await hit('撤回'); await hit('提示'); await expect(/向下跳/); await hit('重来');
    }
    if (i === 3) await page.setViewportSize({ width: 1000, height: 660 });
    if (i === 4) {
      await shot('crossroads');
      await step('L'); await step('L'); await step('U'); await shot('middle');
      await page.keyboard.press('z'); await expect(/已跳 2 次/); await page.keyboard.press('r');
    }
    if (i === 6) {
      await page.setViewportSize({ width: 375, height: 710 }); await shot('many-stones');
    }
    if (i === 7) await page.setViewportSize({ width: 1280, height: 800 });
    for (let j = 0; j < route.length; j++) {
      await step(route[j], i === 1 || i === 2 || i === 6 ? 'touch' : i === 3 ? 'keyboard' : 'mouse', !i && j === 1);
      if (i === 6 && j === 8) await shot('vertical-link');
    }
    await expect(/到家啦|回家啦/);
    const message = await info.innerText();
    assert.ok(message.includes(`用了 ${route.length} 跳`));
    log.wins.push({ level: i+1, route, message });
    console.log(i+1, route, message.replaceAll('\n', ' '));
    await shot(`home-${i+1}`);
    if (i < routes.length - 1) await hit('下一湾');
  }
  await hit('重游河湾');
  assert.match(await page.locator('dialog').innerText(), /8 \/ 8/);
  await shot('ending');
  await page.locator('#levels button').first().click();
  await step('R'); await expect(/木卷往身后铺/);
  assert.deepEqual(log.errors, []); assert.deepEqual(log.requests, []);
} finally {
  writeFileSync(join(folder, 'edge.json'), JSON.stringify(log, null, 2));
  console.log(log.sha256, log.errors, log.requests);
  await browser.close();
}
