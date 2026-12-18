import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const OUT_DIR = resolve(import.meta.dirname, '../test-results/phase3-contact-sheet');

test('verifies live gameplay loop and captures 5-frame Phase 3 Contact Sheet + audit frame', async ({ page }) => {
  mkdirSync(OUT_DIR, { recursive: true });

  // Frame 1 & 2: Live interactive run with real mouse sweep and ore mining
  await page.goto('/');
  await page.waitForSelector('#arena');
  await page.waitForFunction(() => {
    const fn = (window as unknown as { __atlasReady?: () => boolean }).__atlasReady;
    return Boolean(fn && fn());
  });
  await page.waitForTimeout(160);
  await page.screenshot({ path: resolve(OUT_DIR, 'frame-1-live-start.png') });

  const box = await page.locator('#arena').boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    // Sweep collector buoy across arena to break ores and collect shards
    for (let i = 0; i < 8; i += 1) {
      const tx = box.x + box.width * (0.2 + (i % 4) * 0.2);
      const ty = box.y + box.height * (0.3 + Math.floor(i / 4) * 0.35);
      await page.mouse.move(tx, ty, { steps: 6 });
      await page.waitForTimeout(140);
    }
  }
  await page.screenshot({ path: resolve(OUT_DIR, 'frame-2-live-mining.png') });

  // Verify interactive transition to skill tree via early return button
  await page.click('#btn-early');
  await page.waitForSelector('#tree-view', { state: 'visible' });
  await page.waitForTimeout(100);

  // Frame 3: Mid/late-run showcase with Boss Reactor, Drones, Chain Arcs, and Audit metadata
  await page.goto('/?sample=1');
  await page.waitForSelector('#arena');
  await page.waitForFunction(() => {
    const fn = (window as unknown as { __atlasReady?: () => boolean }).__atlasReady;
    return Boolean(fn && fn());
  });
  await page.waitForTimeout(120);
  const meta = await page.evaluate(() => {
    const fn = (window as unknown as { __getFrameMeta?: () => unknown }).__getFrameMeta;
    return fn ? fn() : null;
  });
  expect(meta).not.toBeNull();
  await page.screenshot({ path: resolve(OUT_DIR, 'frame-3-boss-combat.png') });
  writeFileSync(resolve(OUT_DIR, 'frame-3-boss-combat.meta.json'), JSON.stringify(meta, null, 2), 'utf8');

  // Frame 4: Industrial pixel Skill Tree with unlocked branches and affordable upgrades
  await page.goto('/?sample=tree');
  await page.waitForSelector('#tree-view', { state: 'visible' });
  await page.waitForTimeout(100);
  await page.screenshot({ path: resolve(OUT_DIR, 'frame-4-skill-tree.png') });

  // Verify purchasing a skill node works interactively
  const buyBtn = page.locator('#tree-board button.is-affordable').first();
  await expect(buyBtn).toBeVisible();
  await buyBtn.click();
  await page.waitForTimeout(80);

  // Frame 5: Reactor Core Defeated Victory screen
  await page.goto('/?sample=won');
  await page.waitForSelector('#won-view', { state: 'visible' });
  await page.waitForTimeout(100);
  await page.screenshot({ path: resolve(OUT_DIR, 'frame-5-victory.png') });
});
