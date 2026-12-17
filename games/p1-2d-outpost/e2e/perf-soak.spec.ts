import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { verifySceneVisuals } from '@game-kit/cli-guards';

test('P2 2D peak scene sampling and 20-switch soak report', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('btn-open-merchant').click();

  // 20 round-trip switches between Strategy and Realtime Stress scene
  const switchLatenciesMs: number[] = [];
  for (let i = 0; i < 20; i += 1) {
    const t0 = Date.now();
    await page.getByTestId('btn-toggle-stress').click();
    await expect(page.getByTestId('stress-canvas')).toBeVisible();
    await page.getByTestId('btn-toggle-stress').click();
    await expect(page.getByTestId('btn-harvest')).toBeVisible();
    switchLatenciesMs.push(Date.now() - t0);
  }

  // Enter peak stress scene (120 sprites + collisions + UI) and sample frame intervals
  await page.getByTestId('btn-toggle-stress').click();
  await expect(page.getByTestId('stress-canvas')).toBeVisible();

  const visuals = await verifySceneVisuals(page, {
    canvasSelector: '[data-testid="stress-canvas"]',
    requiredTestIds: ['btn-stress-pause'],
  });
  expect(visuals.blackCanvas).toBe(false);
  expect(visuals.occludedTestIds).toEqual([]);

  const frameIntervals = await page.evaluate(async () => {
    const samples: number[] = [];
    await new Promise<void>((resolve) => {
      let last = performance.now();
      const step = (now: number) => {
        samples.push(now - last);
        last = now;
        if (samples.length >= 60) {
          resolve();
        } else {
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    });
    return samples;
  });

  const sorted = [...frameIntervals].sort((a, b) => a - b);
  const p95 = sorted[Math.floor(0.95 * (sorted.length - 1))] ?? 0;
  const p99 = sorted[Math.floor(0.99 * (sorted.length - 1))] ?? 0;
  const spikesOver50Ms = frameIntervals.filter((dt) => dt > 50).length;

  const debug = JSON.parse((await page.getByTestId('outpost-debug').textContent()) ?? '{}') as {
    gameVersion?: string;
    contentVersion?: string;
    saveFormatVersion?: number;
  };
  const report = {
    game: 'p1-2d-outpost',
    gameVersion: debug.gameVersion ?? 'unknown',
    contentVersion: debug.contentVersion ?? 'unknown',
    saveFormatVersion: debug.saveFormatVersion ?? 0,
    viewport: '1280x720',
    switchesCompleted: switchLatenciesMs.length,
    maxSwitchLatencyMs: Math.max(...switchLatenciesMs),
    framesSampled: frameIntervals.length,
    frameIntervalP95Ms: Number(p95.toFixed(2)),
    frameIntervalP99Ms: Number(p99.toFixed(2)),
    spikesOver50Ms,
    blackCanvas: visuals.blackCanvas,
  };

  mkdirSync(join(process.cwd(), 'test-results'), { recursive: true });
  writeFileSync(join(process.cwd(), 'test-results', 'p2-2d-perf-report.json'), JSON.stringify(report, null, 2));
  expect(report.switchesCompleted).toBe(20);
});
