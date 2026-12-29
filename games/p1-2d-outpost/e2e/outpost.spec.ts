import { expect, test, type Page } from '@playwright/test';
import { verifySceneVisuals } from '@game-kit/cli-guards';
import { createMemoryStorage } from '@game-kit/core';
import { CORE_SHOP_ITEMS } from '../src/core/contentCatalog';
import { createInitialOutpostState } from '../src/core/outpostState';
import { createOutpostSaveStore } from '../src/core/saveMigration';
import { RUN_SAVE_STORAGE_KEY } from '../src/gameConfig';

interface OutpostDebug {
  readonly view: string;
  readonly locale: string;
  readonly phase: string;
  readonly turn: number;
  readonly gold: number;
  readonly hull: number;
  readonly bag: readonly string[];
  readonly pendingAnimCount: number;
  readonly modalOpen: boolean;
  readonly gameIntentHits: number;
  readonly modalIntentHits: number;
  readonly metaCompletedRuns: number;
  readonly metaTokens: number;
  readonly stressTick: number;
}

async function readDebug(page: Page): Promise<OutpostDebug> {
  const text = await page.getByTestId('outpost-debug').textContent();
  if (!text) throw new Error('Missing outpost-debug');
  return JSON.parse(text) as OutpostDebug;
}

test('P1 2D slice: full loop, mid-animation save/exit, modal exclusivity, long-text/i18n, stress canvas, and workbench repro', async ({ page }) => {
  await page.goto('/');
  const readyVisuals = await verifySceneVisuals(page, {
    requiredTestIds: ['outpost-title', 'btn-open-merchant', 'btn-lang'],
  });
  expect(readyVisuals.sceneReady).toBe(true);
  expect(readyVisuals.occludedTestIds).toEqual([]);

  // 1. Opening choice -> buy item -> rapid duplicate click protection.
  await page.getByTestId('btn-open-merchant').click();
  const compass = page.getByTestId('btn-buy-relic-compass');
  const price = Number(/\((\d+)g\)/u.exec(await compass.innerText())?.[1]);
  const beforeBuy = await readDebug(page);
  await expect.poll(() => compass.locator('img').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByTestId('btn-buy-ember-flask')).toBeDisabled();
  await compass.click();
  const afterBuy = await readDebug(page);
  expect(afterBuy.bag).toEqual(['relic-compass']);
  expect(afterBuy.gold).toBe(beforeBuy.gold - price);
  expect(afterBuy.pendingAnimCount).toBeGreaterThanOrEqual(1);

  // 2. Unified repro case: exit mid-animation (before 1200ms toast completes), reload, and continue.
  await page.getByTestId('btn-save-exit').click();
  await expect(page.getByTestId('exited-panel')).toBeVisible();
  await page.reload();
  const afterReload = await readDebug(page);
  expect(afterReload.bag).toEqual(['relic-compass']);
  expect(afterReload.gold).toBe(afterBuy.gold);
  await expect(page.getByTestId('btn-buy-relic-compass')).toBeDisabled();

  // 3. Language toggle + long-text mode must not occlude primary controls.
  await page.getByTestId('btn-lang').click();
  await page.getByTestId('btn-longtext').click();
  await expect(page.getByTestId('long-text-banner')).toBeVisible();
  const longTextCheck = await verifySceneVisuals(page, {
    requiredTestIds: ['btn-harvest', 'btn-open-modal', 'btn-save-exit'],
  });
  expect(longTextCheck.occludedTestIds).toEqual([]);

  // 4. Exclusive modal steals Enter from gameplay; Escape closes modal and restores gameplay focus.
  const beforeModal = await readDebug(page);
  await page.getByTestId('btn-open-modal').click();
  await expect(page.getByTestId('exclusive-modal')).toBeVisible();
  await page.keyboard.press('Enter');
  const duringModal = await readDebug(page);
  expect(duringModal.modalIntentHits).toBe(beforeModal.modalIntentHits + 1);
  expect(duringModal.gameIntentHits).toBe(beforeModal.gameIntentHits);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('exclusive-modal')).toHaveCount(0);
  await page.keyboard.press('Enter');
  const afterModal = await readDebug(page);
  expect(afterModal.gameIntentHits).toBe(beforeModal.gameIntentHits + 1);

  // 5. Animation skip button clears pending animations immediately.
  await page.getByTestId('btn-buy-ember-flask').click();
  await page.getByTestId('btn-skip-anim').click();
  expect((await readDebug(page)).pendingAnimCount).toBe(0);

  // 6. Multi-turn decisions -> event -> settle -> reload -> restart keeps permanent meta progress.
  await page.getByTestId('btn-harvest').click();
  await page.getByTestId('btn-scout').click();
  await expect(page.getByTestId('event-actions')).toBeVisible();
  await page.getByTestId('btn-event-accept').click();
  await page.getByTestId('btn-fortify').click();
  await page.getByTestId('btn-harvest').click();
  const settled = await readDebug(page);
  expect(settled.phase).toBe('settled');
  expect(settled.metaCompletedRuns).toBe(1);
  expect(settled.metaTokens).toBeGreaterThan(0);

  // Reload mid-settlement must not duplicate meta reward; restart preserves meta profile.
  await page.reload();
  const reloadedSettled = await readDebug(page);
  expect(reloadedSettled.phase).toBe('settled');
  expect(reloadedSettled.metaCompletedRuns).toBe(1);
  await page.getByTestId('btn-restart').click();
  const restarted = await readDebug(page);
  expect(restarted.phase).toBe('opening');
  expect(restarted.bag).toEqual([]);
  expect(restarted.metaCompletedRuns).toBe(1);

  // 7. Realtime 2D stress scene renders non-black canvas and advances ticks.
  await page.getByTestId('btn-toggle-stress').click();
  await expect(page.getByTestId('stress-canvas')).toBeVisible();
  await page.waitForTimeout(150);
  const stressVisuals = await verifySceneVisuals(page, {
    canvasSelector: '[data-testid="stress-canvas"]',
    requiredTestIds: ['btn-stress-pause'],
  });
  expect(stressVisuals.blackCanvas).toBe(false);
  expect(stressVisuals.occludedTestIds).toEqual([]);
  await page.screenshot({ path: 'test-results/p1-2d-stress.png' });

  // 8. Dev workbench repro surface jumps straight into target scene with ok: true.
  await page.goto('/?repro=outpost-buy');
  await expect(page.getByTestId('repro-inspector')).toBeVisible();
  const summary = JSON.parse((await page.getByTestId('repro-summary').textContent()) ?? '{}') as { ok: boolean };
  expect(summary.ok).toBe(true);
  await expect(page.getByTestId('repro-scene-bag')).toContainText('relic-compass');

  // 9. Dev workbench human console & parameter tuning surface shares adapter and records repro.
  await page.goto('/?console=outpost');
  await expect(page.getByTestId('dev-console-surface')).toBeVisible();
  await page.getByTestId('tune-input-shop.relic-compass.cost').fill('12');
  await page.getByTestId('tune-apply-shop.relic-compass.cost').click();
  await page.getByTestId('console-reset-session').click();
  await page.getByTestId('console-action-choose_opening').click();
  await page.getByTestId('console-action-buy_item').click();
  const consoleState = JSON.parse((await page.getByTestId('console-state').textContent()) ?? '{}') as {
    gold?: number;
    bag?: string[];
  };
  expect(consoleState.gold).toBe(28);
  expect(consoleState.bag).toEqual(['relic-compass']);
});

test('expanded RTL convoy still exposes both actions and live parameters on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/?pseudo=rtl');
  for (const id of ['open-merchant', 'lang', 'harvest', 'scout']) await page.getByTestId(`btn-${id}`).click();
  const preview = page.getByTestId('event-preview');
  await expect(preview).toHaveAttribute('dir', 'rtl');
  await expect(preview).toHaveAttribute('data-message', 'ok');
  await expect(preview).toContainText('-4');
  await expect(preview).toContainText('18');
  await expect(preview).toContainText('~~~');
  const audit = await verifySceneVisuals(page, { requiredTestIds: ['btn-event-accept', 'btn-event-decline'] });
  expect(audit.occludedTestIds).toEqual([]);
  await page.screenshot({ path: 'test-results/convoy-rtl.png' });
  await page.getByTestId('btn-event-accept').click();
  expect((await readDebug(page)).hull).toBe(3);
});

test('action timing and inspection preserve the normal inputs and resulting balances', async ({ browser }) => {
  const results = [];
  for (const trace of [false, true]) {
    const page = await browser.newPage();
    try {
      await page.goto(trace ? '/?traceActions=1&inspectValues=1' : '/');
      for (const id of ['open-merchant', 'harvest', 'scout', 'event-decline']) await page.getByTestId(`btn-${id}`).click();
      const { turn, gold, hull, bag, gameIntentHits } = await readDebug(page);
      results.push({ turn, gold, hull, bag, gameIntentHits });
      const phases = await page.evaluate(() => performance.getEntriesByType('measure')
        .filter(item => item.name.startsWith('game-kit:4:resolve_event:')).map(item => (item as PerformanceMeasure).detail.phase));
      expect(phases).toEqual(trace ? ['rules', 'save', 'feedback', 'projection'] : []);
    } finally { await page.close(); }
  }
  expect(results[0]).toEqual(results[1]);
});

test('a stored tuned quote remains authoritative until the next run', async ({ browser, baseURL }) => {
  const { id, cost } = CORE_SHOP_ITEMS[0];
  const quote = cost === 13 ? 14 : 13;
  const storage = createMemoryStorage();
  const store = createOutpostSaveStore({ key: RUN_SAVE_STORAGE_KEY, getStorage: () => storage });
  const run = createInitialOutpostState(101, { overrides: { shopCostOverrides: { [id]: quote } } });
  expect(store.save(run)).toBe(true);
  const page = await browser.newPage({ baseURL, storageState: { cookies: [], origins: [{ origin: new URL(baseURL!).origin,
    localStorage: [{ name: RUN_SAVE_STORAGE_KEY, value: storage.getItem(RUN_SAVE_STORAGE_KEY)! }] }] } });
  try {
    await page.goto('/?inspectValues=1');
    const open = page.getByTestId('btn-open-merchant');
    await open.click();
    const button = page.getByTestId(`btn-buy-${id}`);
    await expect(button).toContainText(`(${quote}g)`);
    const gold = (await readDebug(page)).gold;
    const box = (await button.boundingBox())!;
    await page.keyboard.press('F8');
    await page.mouse.click(box.x + 8, box.y + 8);
    const report = page.getByTestId('value-inspection');
    await expect(report.locator('strong')).toContainText(`存档报价 ${quote}，新局默认 ${cost}`);
    await button.click();
    expect((await readDebug(page)).gold).toBe(gold - quote);
    await expect(report.locator('strong')).toContainText('(matched)');
    await report.screenshot({ path: 'test-results/saved-quote.png' });
    await page.getByTestId('btn-settle').click();
    await page.getByTestId('btn-restart').click();
    await open.click();
    await expect(button).toContainText(`(${cost}g)`);
    const fresh = (await readDebug(page)).gold;
    await button.click();
    expect((await readDebug(page)).gold).toBe(fresh - cost);
  } finally { await page.close(); }
});

for (const accept of [true, false]) {
  test(`inspection consumes no actions and checks ${accept ? 'accepted' : 'declined'} convoy`, async ({ page }) => {
    await page.goto('/?inspectValues=1');
    const button = (id: string) => page.getByTestId(`btn-${id}`);
    const report = page.getByTestId('value-inspection');
    await button('open-merchant').click();
    await page.reload();
    const compass = button('buy-relic-compass');
    const box = (await compass.boundingBox())!;
    await page.keyboard.press('F8');
    await page.mouse.click(box.x + 6, box.y + 6);
    await expect(report.locator('strong')).toContainText(`存档报价 ${CORE_SHOP_ITEMS[0].cost}，新局默认 ${CORE_SHOP_ITEMS[0].cost}`);
    await expect(report).toContainText('"origin": "save"');
    await expect(report).toContainText('shop.json#items/relic-compass/cost');
    expect((await readDebug(page)).bag).toEqual([]);
    await compass.click();
    await expect(report).toContainText('"status": "matched"');
    await button('skip-anim').click();
    await button('harvest').click();
    await button('scout').click();
    const preview = page.getByTestId('event-preview');
    await expect(preview).toContainText('+18 金币，船体 -4');
    if (accept) await page.screenshot({ path: 'test-results/convoy-before.png' });
    await button('lang').click();
    await expect(preview).toContainText('+18 gold, hull -4');
    const before = await readDebug(page);
    const spot = (await preview.boundingBox())!;
    await page.keyboard.press('F8');
    await page.mouse.click(spot.x + 4, spot.y + 4);
    await expect(report).toContainText('convoy-t2');
    await expect(report).toContainText('"pending"');
    await report.screenshot({ path: `test-results/convoy-${accept}.png` });
    await button(accept ? 'event-accept' : 'event-decline').click();
    const after = await readDebug(page);
    expect(after.hull).toBe(before.hull - (accept ? 4 : 0));
    expect(after.gold).toBe(before.gold + (accept ? 18 : 0));
    await expect(report.locator('strong')).toContainText(accept ? 'hull 7 → 3 (matched)' : 'hull 7 → 7 (unchanged)');
    if (accept) await report.screenshot({ path: 'test-results/convoy-settled.png' });
    await expect(report).toContainText(accept ? '"matched"' : '"unchanged"');
    await expect(report).not.toContainText('mismatch');
  });
}
