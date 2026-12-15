import { expect, test } from '@playwright/test';
import { seedInitialSettings, waitVisualsReady } from '@game-kit/cli-guards';
import { SETTINGS_STORAGE_KEY } from '../src/gameConfig';

test('boots starter game, dispatches pure core actions, persists settings, and passes visual readiness', async ({ page }) => {
  await seedInitialSettings(page, SETTINGS_STORAGE_KEY, { language: 'zh-CN' });
  await page.goto('/');

  await expect(page.getByTestId('starter-title')).toHaveText('Game Kit 启动模板');
  await expect(page.getByTestId('stat-turn')).toHaveText('第 1 回合');

  await page.getByTestId('btn-roll').click();
  await expect(page.getByTestId('stat-turn')).toHaveText('第 2 回合');
  await expect(page.getByTestId('stat-score')).not.toHaveText('积分 0');

  // Toggle language and verify persistence across reload
  await page.getByTestId('btn-lang').click();
  await expect(page.getByTestId('starter-title')).toHaveText('Game Kit Starter');
  await page.reload();
  await expect(page.getByTestId('starter-title')).toHaveText('Game Kit Starter');

  await waitVisualsReady(page);
  await page.screenshot({ path: 'test-results/smoke.png' });
});
