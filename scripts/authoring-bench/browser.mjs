import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { discoverWorkspaceAliases } from '../workspaceAliases.mjs';
import { root } from './projects.mjs';

async function visible(locator) {
  await locator.waitFor({ state: 'visible' });
  assert.ok(await locator.evaluate(node => node.checkVisibility({ opacityProperty: true, visibilityProperty: true })));
  return (await locator.innerText()).trim();
}

async function shop(page, task) {
  const ui = id => page.getByTestId(id);
  const click = id => ui(`btn-${id}`).click();
  const cost = task === 'price' ? 12 : 15;
  await click('open-merchant');
  const dial = ui('btn-buy-lunar-dial');
  assert.equal(await dial.count(), 0);
  assert.ok(await ui('btn-buy-ember-flask').isDisabled());
  const button = ui('btn-buy-relic-compass');
  const label = await visible(button);
  assert.ok(label.includes(`(${cost}g)`), label);
  await button.click();
  assert.equal(await visible(ui('stat-gold')), `Gold ${40 - cost}`);
  await click('save-exit');
  await page.reload();
  assert.equal(await visible(ui('stat-gold')), `Gold ${40 - cost}`);
  assert.equal(await visible(ui('stat-bag')), 'Bag (1): relic-compass');
  assert.ok(await button.isDisabled());
  await click('settle');
  await click('restart');
  await click('open-merchant');
  assert.ok((await visible(button)).includes(`(${cost}g)`));
  if (task === 'unlock') {
    assert.ok((await visible(dial)).includes('月影盘'));
    assert.ok(await dial.isDisabled());
    await click('lang');
    assert.ok((await visible(dial)).includes('Lunar Dial (19g)'));
    await button.click();
    await dial.click();
    assert.equal(await visible(ui('stat-gold')), 'Gold 6');
    assert.equal(await visible(ui('stat-bag')), 'Bag (2): relic-compass, lunar-dial');
    assert.ok(await dial.isDisabled());
  }
  await page.goto('/?repro=outpost-buy');
  assert.equal(JSON.parse(await ui('repro-summary').textContent()).ok, true, 'Built-in repro checkpoint');
  return { label, savedGold: 40 - cost, restart: true, repro: true };
}

async function harbor(page, task) {
  const fire = lane => page.locator(`#lane-${lane}`).click();
  const snapshot = () => page.evaluate(() => window.beaconSnapshot());
  await fire(1);
  const text = page.locator('#feedback');
  const feedback = await visible(text);
  assert.equal(feedback, `潮矛 · ${task === 'ui' ? '直击' : '命中'} 100`);
  const color = await text.evaluate(node => getComputedStyle(node).color);
  assert.equal(color, task === 'ui' ? 'rgb(137, 252, 242)' : 'rgb(255, 207, 104)');
  const first = await snapshot();
  assert.equal(first.enemies[0].hp, 80);
  assert.equal(first.enemies.some(entry => entry.id === 'reinforcement'), task === 'level');
  await fire(1);
  const second = await snapshot();
  assert.equal(second.enemies.filter(ship => ship.enemy === 'shard').length, task === 'enemy' ? 2 : 0);
  await page.locator('#restart').click();
  assert.equal((await snapshot()).turn, 0);
  await fire(0);
  assert.equal(await visible(text), '空过一潮');
  await page.reload();
  await fire(1);
  assert.equal(await visible(text), feedback);
  assert.deepEqual((await snapshot()).enemies, first.enemies);
  return { feedback, color, restart: true };
}

async function tide(page) {
  const at = id => page.locator(`#${id}`);
  async function state(west, east, status) {
    assert.equal(await visible(at('west')), String(west));
    assert.equal(await visible(at('east')), String(east));
    assert.equal(await visible(at('status')), status);
    for (const side of ['left', 'right']) assert.equal(await at(side).isDisabled(), status !== '蓄潮');
  }
  await state(0, 0, '蓄潮');
  const results = {};
  for (const [route, expected] of Object.entries({
    LLL: [[2, 0], [6, 0], [8, 0, '失败']],
    RLRL: [[0, 2], [3, 3], [4, 4], [6, 5, '失败']],
    LRLR: [[2, 0], [3, 3], [4, 4], [5, 6, '成功']],
    LRRL: [[2, 0], [3, 3], [3, 5], [5, 6, '成功']],
  })) {
    await at('reset').click();
    await state(0, 0, '蓄潮');
    for (const [i, [west, east, status = '蓄潮']] of expected.entries()) {
      await at(route[i] === 'L' ? 'left' : 'right').click();
      await state(west, east, status);
    }
    results[route] = expected.at(-1)[2];
  }
  await page.reload();
  await state(0, 0, '蓄潮');
  await at('right').click();
  await state(0, 2, '蓄潮');
  await at('reset').click();
  await state(0, 0, '蓄潮');
  return { results, restart: true };
}

export async function checkBrowser(task, project, cacheDir) {
  const server = await createServer({
    root: project, configFile: false, cacheDir, logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, hmr: false, fs: { allow: [root] } },
    resolve: { alias: discoverWorkspaceAliases(root) },
  });
  let browser;
  try {
    await server.listen();
    const channel = process.env.E2E_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'bundled');
    browser = await chromium.launch(channel === 'bundled' ? {} : { channel });
    const page = await browser.newPage({ baseURL: server.resolvedUrls.local[0] });
    const errors = [];
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/');
    const run = task === 'blank' ? tide : task === 'price' || task === 'unlock' ? shop : harbor;
    const result = await run(page, task);
    assert.deepEqual(errors, [], 'Uncaught page errors');
    return result;
  } finally {
    await browser?.close();
    await server.close();
  }
}
