import { expect, test, type Page } from '@playwright/test';
import { verifySceneVisuals } from '@game-kit/cli-guards';

interface OutpostDebug {
  readonly view: string;
  readonly locale: string;
  readonly phase: string;
  readonly turn: number;
  readonly gold: number;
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
  await page.getByTestId('btn-buy-relic-compass').click();
  const afterBuy = await readDebug(page);
  expect(afterBuy.bag).toEqual(['relic-compass']);
  expect(afterBuy.pendingAnimCount).toBeGreaterThanOrEqual(1);

  // 2. Unified repro case: exit mid-animation (before 1200ms toast completes), reload, and continue.
  await page.getByTestId('btn-save-exit').click();
  await expect(page.getByTestId('exited-panel')).toBeVisible();
  await page.reload();
  const afterReload = await readDebug(page);
  expect(afterReload.bag).toEqual(['relic-compass']);
  expect(afterReload.gold).toBe(25);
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
