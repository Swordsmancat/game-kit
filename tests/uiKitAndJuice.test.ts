import { createGameHost } from '@game-kit/core';
import {
  computeContactShadow,
  createParticlePoolModel,
  createSpriteJuiceModel,
} from '@game-kit/plugin-pixel-stage/pure';
import { createUiCorePlugin } from '@game-kit/plugin-ui-core';
import {
  UI_KIT_BASE_STYLES,
  UI_KIT_SERVICE,
  computeUpgradeNodeStatus,
  createLagMeterModel,
  createUiKitPlugin,
  filterDeltaEntries,
  formatPreviewBadges,
} from '@game-kit/plugin-ui-kit';
import { describe, expect, it } from 'vitest';

describe('V2-Stage 2 @game-kit/plugin-ui-kit pure models & plugin registration', () => {
  it('simulates dual-layer lag meter hold, smooth catch-up, and danger flag', () => {
    const meter = createLagMeterModel({ max: 100, initial: 100, holdMs: 120, decayRatePerSec: 1.0, dangerRatio: 0.3 });
    const afterHit = meter.setValue(25);
    expect(afterHit.current).toBe(25);
    expect(afterHit.trailing).toBe(100);
    expect(afterHit.trailingKind).toBe('damage');
    expect(afterHit.danger).toBe(true);

    // During hold window, trailing stays pinned
    expect(meter.tick(100).trailing).toBe(100);
    // Remaining hold expires
    expect(meter.tick(30).trailing).toBe(100);
    // After hold, trailing decays toward 25
    const mid = meter.tick(400);
    expect(mid.trailing).toBeLessThan(100);
    expect(mid.trailing).toBeGreaterThan(25);
    // Eventually catches up cleanly
    const settled = meter.tick(1000);
    expect(settled.trailing).toBe(25);
    expect(settled.trailingKind).toBe('none');
  });

  it('filters zero/unchanged entries in Delta-Only tooltip and formats action preview badges', () => {
    const filtered = filterDeltaEntries([
      { label: 'Attack', before: 10, after: 14 },
      { label: 'Crit', delta: 0, unit: '%' },
      { label: 'Hull', before: 10, after: 10 },
      { label: 'Heat', delta: 3, sentiment: 'risk' },
    ]);
    expect(filtered).toEqual([
      { label: 'Attack', delta: 4, formattedDelta: '+4', sentiment: 'positive' },
      { label: 'Heat', delta: 3, formattedDelta: '+3', sentiment: 'risk' },
    ]);

    const badges = formatPreviewBadges([
      { targetId: 'goblin-1', field: 'HP', before: 8, after: 0, lethal: true, stepIndex: 0 },
      { targetId: 'hero', field: 'Gold', before: 10, after: 10 },
      { targetId: 'hero', field: 'Shield', before: 2, after: 7, tag: 'synergy', stepIndex: 1 },
    ]);
    expect(badges).toHaveLength(2);
    expect(badges[0]).toMatchObject({ targetId: 'goblin-1', text: '-8 ✕', tone: 'lethal', stepIndex: 0 });
    expect(badges[1]).toMatchObject({ targetId: 'hero', text: '+5', tone: 'synergy', stepIndex: 1 });
  });

  it('classifies compact icon-node upgrade states with badge text and affordability fill ratio', () => {
    expect(
      computeUpgradeNodeStatus({ level: 0, maxLevel: 4, visible: false, unlocked: false, cost: 100, currency: 50 }),
    ).toMatchObject({ status: 'hidden', canBuy: false, badgeText: '', progressRatio: null });

    expect(
      computeUpgradeNodeStatus({ level: 0, maxLevel: 4, visible: true, unlocked: false, cost: 100, currency: 500 }),
    ).toMatchObject({ status: 'sealed', canBuy: false, badgeText: '?', progressRatio: null });

    const short = computeUpgradeNodeStatus({ level: 1, maxLevel: 4, visible: true, unlocked: true, cost: 200, currency: 100 });
    expect(short).toMatchObject({ status: 'locked-cost', owned: true, canBuy: false, badgeText: '1/4' });
    expect(short.progressRatio).toBeCloseTo(0.5, 2);

    expect(
      computeUpgradeNodeStatus({ level: 1, maxLevel: 4, visible: true, unlocked: true, cost: 200, currency: 250 }),
    ).toMatchObject({ status: 'affordable', owned: true, canBuy: true, badgeText: '1/4', progressRatio: null });

    expect(
      computeUpgradeNodeStatus({ level: 4, maxLevel: 4, visible: true, unlocked: true, cost: 999, currency: 0 }),
    ).toMatchObject({ status: 'maxed', owned: true, canBuy: false, badgeText: 'MAX', progressRatio: null });
  });

  it.each([
    [undefined, 'bevel-cut'],
    ['paper-card', 'paper-card'],
    ['pixel-9slice', 'pixel-9slice'],
  ] as const)('registers ui-kit alongside ui-core with chrome %s in headless Node', async (chromeStyle, expected) => {
    const host = createGameHost({ appId: 'test.uikit' })
      .use(createUiCorePlugin())
      .use(createUiKitPlugin({ chromeStyle, injectStyles: false }));
    await host.start();
    const svc = host.get(UI_KIT_SERVICE);
    expect(svc?.enabled).toBe(true);
    expect(svc?.chromeStyle).toBe(expected);
    expect(typeof svc?.hudBadge).toBe('function');
    expect(typeof svc?.iconNode).toBe('function');
    expect(typeof svc?.bindHoldRepeat).toBe('function');
    expect(UI_KIT_BASE_STYLES).toContain('.gk-hud-badge[data-chrome="pixel-9slice"]');
    expect(UI_KIT_BASE_STYLES).toContain('.gk-icon-node[data-chrome="pixel-9slice"]');
    await host.dispose();
  });
});

describe('V2-Stage 2 plugin-pixel-stage 2D Life pure models', () => {
  it('computes grounded contact shadows that shrink and soften with altitude', () => {
    const grounded = computeContactShadow(100, 200, 0, { baseRadiusX: 16, baseAlpha: 0.4 });
    const airborne = computeContactShadow(100, 200, 30, { baseRadiusX: 16, baseAlpha: 0.4 });
    expect(grounded.x).toBeCloseTo(100);
    expect(grounded.y).toBeCloseTo(200);
    expect(airborne.radiusX).toBeLessThan(grounded.radiusX);
    expect(airborne.alpha).toBeLessThan(grounded.alpha);
  });

  it('drives squash/stretch spring, single-sprite hitFlash, and reducedMotion safety', () => {
    const juice = createSpriteJuiceModel({ idleBobPx: 2 });
    juice.triggerSquash(1.35, 0.72);
    juice.triggerHitFlash(60);
    const start = juice.getState();
    expect(start.scaleX).toBeCloseTo(1.35);
    expect(start.hitFlashAlpha).toBeCloseTo(1);

    for (let i = 0; i < 6; i += 1) juice.tick(0.016);
    expect(juice.getState().hitFlashAlpha).toBe(0);

    for (let i = 0; i < 80; i += 1) juice.tick(0.016);
    expect(juice.getState().scaleX).toBeCloseTo(1, 2);
    expect(juice.getState().scaleY).toBeCloseTo(1, 2);

    juice.setReducedMotion(true);
    juice.triggerSquash(1.4, 0.6);
    expect(juice.getState().scaleX).toBe(1);
    expect(juice.getState().offsetY).toBe(0);
  });

  it('operates fixed-capacity particle pool with Bezier flyTo arrival callbacks', () => {
    const pool = createParticlePoolModel(16);
    const arrived: string[] = [];
    pool.spawnAmbient(10, 10, 4, -2, 1.0, 2, 0xffffff);
    pool.spawnBurst(20, 20, 30, -40, 0.4, 3, 0xffd166);
    pool.spawnFlyTo(0, 100, 200, 20, 0.25, 4, 0xf4b942, 40, 'gold-pickup');
    expect(pool.activeCount).toBe(3);

    for (let i = 0; i < 10; i += 1) {
      pool.tick(0.03, (p) => {
        if (p.tag) arrived.push(p.tag);
      });
    }
    expect(arrived).toEqual(['gold-pickup']);
    expect(pool.activeCount).toBeLessThan(3);
  });
});
