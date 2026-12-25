// Opt in: Node 22.18+, Playwright and Edge with current-tab capture. No game or save bridge.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { auditUiCraft, verifySceneVisuals } from '../packages/cli-guards/src/e2e.ts';
import { beginCapture } from '../scripts/play-evidence/tab.mjs';
import { runScript } from '../scripts/play-evidence/script.mjs';

const channel = process.env.E2E_CHANNEL || 'msedge';
const url = new URL('../.agents/skills/game-design/examples/snowline-supply.html', import.meta.url);
const root = 'test-results/snowline-supply';
mkdirSync(root, { recursive: true });
const out = mkdtempSync(join(root, 'edge-'));
console.log(out);
const browser = await chromium.launch({ ...(channel === 'bundled' ? {} : { channel }), args: ['--auto-accept-this-tab-capture'] });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(2500);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const get = id => page.getByTestId(id);
  const text = id => get(id).innerText();
  const click = id => get(id).click();
  await page.goto(url.href);

  // Check before Playwright can scroll a target into view. Center hit alone misses clipped rows.
  async function visible(...ids) {
    const report = await verifySceneVisuals(page, { readySelector: '#stock button', requiredTestIds: ids, settleMs: 0 });
    assert.deepEqual(report.occludedTestIds, [], `covered: ${report.occludedTestIds}`);
    const bounds = await page.evaluate(() => [...document.querySelectorAll('button, select, strong, [data-testid]')]
      .filter(el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      .filter(el => {
        const r = el.getBoundingClientRect();
        return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight || el.scrollWidth > el.clientWidth + 1;
      }).map(el => el.innerText));
    assert.deepEqual(bounds, [], 'offscreen or clipped text / control');
    const audit = await auditUiCraft(page, { requireThemeTokens: true, detectWebSlop: true });
    assert.deepEqual(audit.issues, []);
  }
  async function ledger(count, coupons, receipt) {
    const actual = await Promise.all(['shelf', 'balance', 'receipt'].map(text));
    assert.deepEqual(actual, [count, coupons, receipt]);
  }
  const empty = () => ledger('库存 2 / 2', '余券 2', '已领取: 无');
  const aOnly = () => ledger('库存 1 / 2', '余券 1', '已领取: A-17');
  const shot = name => page.screenshot({ path: join(out, `${name}.png`) });

  // Handwritten cut points, not computed from the game's page size or item list.
  for (const [size, first, last, description, stock] of [
    ['2', 2, 'B-04', '让山顶的孩子看见月坑。', '库存 1 / 2'],
    ['3', 3, 'C-09', '邮旗升起，记得查信。', '库存 2 / 3'],
    ['4', 3, 'D-23', '在雾里听见回站的方向。', '库存 3 / 4'],
    ['6', 3, 'F-08', '用来横渡断桥下的冰河。', '库存 5 / 6'],
    ['6', 3, 'F-08', 'Cross the river below the broken bridge before the ice begins to melt.', 'Stock 5 / 6'],
  ]) {
    const en = stock.startsWith('Stock');
    const paged = size === '4' || size === '6';
    if (en) await get('locale').selectOption('en');
    await get('size').selectOption(size);
    await click('reset');
    assert.equal(await page.locator('.row').count(), first);
    assert.equal(await get('next').isVisible(), paged);
    assert.equal(await get('detail').isVisible(), false);
    await visible('pick-A-17', 'view-B-04', 'receipt');
    await click('pick-A-17');
    assert.equal(await get('detail').isVisible(), false, 'reserving must not pin a description');
    if (paged) {
      await visible('next', 'slip');
      await click('next');
      assert.equal(await text('page'), '2 / 2');
      assert.equal(await page.locator('.row').count(), size === '4' ? 1 : 3);
      assert.equal(await get('next').isDisabled(), true);
    }
    await visible(`view-${last}`, `pick-${last}`, 'stamp');
    await click(`view-${last}`);
    assert.equal(await text('description'), `${last} — ${description}`);
    assert.equal(await text('slip'), `${en ? 'Drag' : '拖票'} A-17`);
    if (en) assert.equal(await page.locator('.row strong').last().innerText(), 'Emergency crossing rope for the mountain avalanche rescue team');
    await visible('stamp', 'cancel', 'slip', 'description', 'close', `pick-${last}`, ...(paged ? ['prev'] : []));
    await shot(`${size}-${en ? 'en' : 'zh'}`);
    await ledger(en ? 'Stock 6 / 6' : `库存 ${size} / ${size}`, en ? 'Coupons 2' : '余券 2', en ? 'Collected: None' : '已领取: 无');
    await click('close');
    assert.equal(await get('detail').isVisible(), false);
    await click(`view-${last}`);
    await get('stamp').dblclick();
    await ledger(stock, en ? 'Coupons 1' : '余券 1', en ? 'Collected: A-17' : '已领取: A-17');
    assert.equal(await get('stamp').isDisabled(), true);
    assert.equal(await get(`pick-${last}`).isEnabled(), true);
    if (paged) await click('prev');
    assert.equal(await get('pick-A-17').isDisabled(), true);
    if (paged) await click('next');
    await click(`pick-${last}`);
    await get('stamp').press('Enter');
    assert.equal(await text('receipt'), `${en ? 'Collected' : '已领取'}: A-17 + ${last}`);
    assert.equal(await text('balance'), en ? 'Coupons 0' : '余券 0');
    assert.equal(await get(`pick-${last}`).isDisabled(), true);
    await click(`view-${last}`);
    assert.equal(await text('description'), `${last} — ${description}`);
  }
  console.log('390×844: sparse, full page, first overflow, full shelf and long English passed.');

  await page.setViewportSize({ width: 1024, height: 720 });
  await get('locale').selectOption('zh-CN');
  await get('size').selectOption('2');
  await click('pick-A-17');
  await click('view-B-04');
  await click('cancel');
  await empty();
  assert.equal(await get('stamp').isDisabled(), true);
  // Real change of mind must differ from inspection. A hard-coded first-item claim fails here.
  await click('pick-A-17');
  await click('pick-B-04');
  await click('view-A-17');
  await click('stamp');
  await ledger('库存 1 / 2', '余券 1', '已领取: B-04');
  await click('reset');
  await click('pick-A-17');
  await click('view-B-04');
  await visible('slip', 'cancel', 'stamp', 'description');

  // Record trusted input, including the release AFTER refocusing, rather than firing synthetic DOM events.
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setFocusEmulationEnabled', { enabled: false });
  await page.evaluate(beginCapture, { automated: true, observationOnly: true, prefix: 0, browser: { channel, version: browser.version() } });
  async function center(id) {
    const rect = await get(id).boundingBox();
    return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) };
  }
  const ticket = await center('slip'), stamp = await center('stamp'), outside = await center('cancel');
  const grab = [{ move: ticket }, { mouseDown: 'left' }];
  const release = { mouseUp: 'left' };
  const contact = [{ touchStart: [{ ...ticket, id: 1 }] }, { touchMove: [{ ...stamp, id: 1 }] }];
  async function play(...actions) {
    await runScript(page, session, actions.map(action => ({ waitMs: 0, ...action })), errors);
    assert.deepEqual(errors, []);
  }
  for (const [start, end] of [
    [[...grab, { move: outside }], [release]],
    [[...grab, { move: stamp }], [{ press: 'Escape' }, release]],
    [[...grab, { move: stamp }], [{ blur: true }, { focus: true }]],
    [contact, [{ touchCancel: true }]],
  ]) {
    // Keep each gesture in one script so focus reset knows which button to release.
    const held = { testId: 'slip', text: '松手盖章 A-17', timeoutMs: 500 };
    await play(...start, { mark: 'holding', when: held }, ...end);
    await empty();
    assert.equal(await text('slip'), '拖票 A-17');
    assert.equal(await get('pick-A-17').getAttribute('aria-pressed'), 'true');
    assert.equal(await get('pick-B-04').isEnabled(), true);
  }
  await play(...contact, { touchEnd: true });
  await aOnly();
  assert.equal(await get('pick-A-17').isDisabled(), true);
  await click('pick-B-04');
  await play({ move: await center('slip') }, { mouseDown: 'left' }, { move: await center('stamp') }, release);
  await ledger('库存 0 / 2', '余券 0', '已领取: A-17 + B-04');
  const download = page.waitForEvent('download');
  const log = await page.evaluate(() => window.playEvidence.finish());
  await (await download).saveAs(join(out, 'gestures.webm'));
  writeFileSync(join(out, 'gestures.json'), JSON.stringify(log, null, 2));
  assert.equal(log.interrupted, undefined);
  assert.deepEqual(log.inputs.filter(e => e.window).map(e => e.type), ['blur', 'focus']);
  assert.deepEqual(log.inputs.filter(e => e.pointerType === 'touch' && e.type !== 'pointermove' && e.type !== 'click').map(e => e.type),
    ['pointerdown', 'pointercancel', 'pointerdown', 'pointerup']);
  assert.equal(log.inputs.filter(e => e.pointerType === 'mouse' && e.type === 'pointerup' && e.target === 'slip').length, 4);
  assert.deepEqual(errors, []);
  console.log(`${channel} ${browser.version()}: cancel, reselect, invalid drop, Escape, blur, touchCancel, single touch and mouse claims passed.`);
} finally {
  await browser.close();
}
