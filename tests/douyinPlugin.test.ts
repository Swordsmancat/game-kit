import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';
import { describe, expect, it, vi } from 'vitest';
import { createGameHost, createMemoryStorage } from '@game-kit/core';
import { createDouyinSaveStore, createInitialDouyinState } from '../templates/douyin-game/src/core/state';
import {
  DOUYIN_PLUGIN_ID,
  DOUYIN_SERVICE,
  createDouyinPlugin,
  createDouyinService,
  createDouyinStorage,
  type DouyinGlobal,
} from '@game-kit/plugin-douyin';
import {
  MAX_IM_RANK_SCORE,
  computeGameViewport,
  createRankQueueState,
  isSidebarLaunchOptions,
  mapViewportPoint,
  normalizeRankScore,
} from '@game-kit/plugin-douyin/pure';
import {
  DouyinCanvasElement,
  DouyinImageElement,
  bindDouyinTouchEvents,
  getDouyinGameViewport,
  initDouyinAdapter,
  installDouyinErrorReporter,
  registerEarlyLifecycle,
  resetDouyinRuntimeStateForTest,
  subscribeOnShow,
} from '@game-kit/plugin-douyin/runtime';
import { createDouyinPixiV8Adapter, installDouyinPixiV8Adapter } from '@game-kit/plugin-douyin/pixi';
import {
  createDouyinBundleOptions,
  runDouyinBootSmoke,
  verifyDouyinPackage,
} from '@game-kit/plugin-douyin/build';

function makeMockTt(overrides: Partial<DouyinGlobal> = {}): DouyinGlobal {
  const kv = new Map<string, string>();
  return {
    createCanvas: () => ({ width: 300, height: 150, getContext: () => ({}) }),
    createImage: () => ({ src: '', onload: null, onerror: null }),
    getSystemInfoSync: () => ({
      windowWidth: 393,
      windowHeight: 852,
      pixelRatio: 3,
      platform: 'ios',
      safeArea: { top: 59, bottom: 818, left: 0, right: 393 },
    }),
    getMenuButtonBoundingClientRect: () => ({ top: 69, bottom: 101, left: 305, right: 385 }),
    getLaunchOptionsSync: () => ({ scene: '021001' }),
    onShow: () => {},
    canIUse: () => true,
    showShareMenu: () => {},
    onShareAppMessage: () => {},
    getStorageSync: (k) => kv.get(k) ?? '',
    setStorageSync: (k, v) => {
      kv.set(k, v);
    },
    removeStorageSync: (k) => {
      kv.delete(k);
    },
    ...overrides,
  };
}

describe('@game-kit/plugin-douyin/pure', () => {
  it('computes viewport avoiding safeArea and menu capsule, and letterboxes wide screens', () => {
    // iPhone portrait: capsule bottom (101 + 4 = 105) > safeArea.top (59), bottom inset = 852 - 818 = 34
    const phone = computeGameViewport(
      393,
      852,
      { top: 59, bottom: 818 },
      { bottom: 101 },
      540,
      960,
    );
    expect(phone.y).toBe(105);
    expect(phone.height).toBe(852 - 105 - 34);
    expect(phone.width).toBe(393);
    expect(phone.x).toBe(0);

    // Tablet / foldable: width exceeds uniformWidth * 1.06 -> centered letterbox
    const tablet = computeGameViewport(800, 1000, null, null, 540, 960);
    const expectedMaxW = ((1000 * 540) / 960) * 1.06;
    expect(tablet.width).toBeCloseTo(expectedMaxW, 5);
    expect(tablet.x).toBeCloseTo((800 - expectedMaxW) / 2, 5);

    // Outrageous safeArea values are ignored
    const bogus = computeGameViewport(390, 800, { top: 400, bottom: 200 }, { bottom: 300 }, 540, 960);
    expect(bogus.y).toBe(0);
    expect(bogus.height).toBe(800);
  });

  it('maps screen coordinates to stage coordinates', () => {
    const vp = { x: 50, y: 100, width: 300, height: 600 };
    expect(mapViewportPoint(200, 400, vp, 540, 960)).toEqual({ x: 270, y: 480 });
  });

  it('detects sidebar launch options', () => {
    expect(isSidebarLaunchOptions({ launch_from: 'homepage', location: 'sidebar_card' })).toBe(true);
    expect(isSidebarLaunchOptions({ scene: '021036' })).toBe(true);
    expect(isSidebarLaunchOptions({ scene: '021001', launch_from: 'homepage' })).toBe(false);
    expect(isSidebarLaunchOptions(null)).toBe(false);
  });

  it('normalizes rank scores and coalesces/dedupes per-zone queue', () => {
    expect(normalizeRankScore(-5)).toBe(0);
    expect(normalizeRankScore(Number.NaN)).toBe(0);
    expect(normalizeRankScore(123.9)).toBe(123);
    expect(normalizeRankScore(9_999_999_999)).toBe(MAX_IM_RANK_SCORE);

    const q = createRankQueueState();
    expect(q.enqueue('endless', 0, 'run1').accepted).toBe(false);
    expect(q.enqueue('endless', 100, 'run1').accepted).toBe(true);
    expect(q.enqueue('endless', 80, 'run1').accepted).toBe(true);
    // High-watermark keeps 100
    expect(q.peek('endless')).toEqual({ score: 100, runToken: 'run1' });

    // Higher score arrives while 100 is in flight
    expect(q.enqueue('endless', 150, 'run1').accepted).toBe(true);
    expect(q.markSubmitted('endless', { score: 100, runToken: 'run1' })).toBe(false);
    expect(q.markSubmitted('endless', { score: 150, runToken: 'run1' })).toBe(true);
    expect(q.peek('endless')).toBeUndefined();

    // Same runToken with <= 150 is deduped
    expect(q.enqueue('endless', 150, 'run1').accepted).toBe(false);
    // New runToken is accepted
    expect(q.enqueue('endless', 120, 'run2').accepted).toBe(true);
  });
});

describe('@game-kit/plugin-douyin plugin & storage', () => {
  it('distinguishes empty slots from unavailable storage and refuses corrupt or future saves', () => {
    const tt = makeMockTt();
    const storage = createDouyinStorage({ tt });
    const slot = createDouyinSaveStore({ key: 'save', getStorage: () => storage });
    const initial = createInitialDouyinState();
    expect(slot.load().status).toBe('empty');
    expect(slot.save({ ...initial, score: 123 })).toBe(true);
    const read = vi.spyOn(tt, 'getStorageSync').mockImplementation(() => { throw new Error('offline'); });
    expect(slot.load().status).toBe('corrupt');
    expect(slot.save(initial)).toBe(false);
    read.mockRestore();
    const write = vi.spyOn(tt, 'setStorageSync').mockImplementation(() => { throw new Error('full'); });
    expect(slot.save(initial)).toBe(false);
    write.mockRestore();
    expect(slot.load().state?.score).toBe(123);
    for (const text of ['broken', JSON.stringify({ formatVersion: 2, state: initial })]) {
      storage.setItem('save', text);
      expect(slot.save(initial)).toBe(false);
      expect(storage.getItem('save')).toBe(text);
    }
  });
  it('registers on GameHost and supports Web fallback mode', async () => {
    resetDouyinRuntimeStateForTest();
    const rankSpy = vi.fn();
    const host = createGameHost({ appId: 'test-douyin', storage: createMemoryStorage() }).use(
      createDouyinPlugin({
        storagePrefix: 'demo_',
        webAdPresenter: async (reason) => reason === 'revive',
        webRankPresenter: rankSpy,
      }),
    );
    await host.start();
    const dy = host.require(DOUYIN_SERVICE);
    expect(DOUYIN_PLUGIN_ID).toBe('douyin');
    expect(dy.isDouyinRuntime).toBe(false);

    dy.storage.setItem('save', '{"ok":1}');
    expect(dy.storage.getItem('save')).toBe('{"ok":1}');

    expect(await dy.showRewardedVideoAd('revive')).toMatchObject({ rewarded: true, code: 'simulated' });
    expect(await dy.showRewardedVideoAd('skip')).toMatchObject({ rewarded: false, code: 'incomplete' });

    const rankRes = await dy.showImRankList({ zoneId: 'endless' });
    expect(rankRes).toMatchObject({ ok: true, code: 'simulated' });
    expect(rankSpy).toHaveBeenCalledWith({ zoneId: 'endless', relationType: 'default', rankType: 'all' });

    expect(dy.isSidebarReturn()).toBe(false);
    await dy.navigateToSidebar();
    expect(dy.isSidebarReturn()).toBe(true);

    const rec1 = await dy.toggleRecordOrShare();
    expect(rec1.action).toBe('simulated_started');
    expect(dy.recording).toBe(true);
    const rec2 = await dy.toggleRecordOrShare();
    expect(rec2.action).toBe('simulated_stopped');
    expect(dy.hasRecordedClip).toBe(true);

    await host.dispose();
  });

  it('uses Douyin tt APIs with single-flight login, rank flush-before-show, and rewarded ad singleton', async () => {
    resetDouyinRuntimeStateForTest();
    const callOrder: string[] = [];
    let loginCalls = 0;
    let adCreateCalls = 0;
    let closeHandler: ((res: { count?: number; isEnded?: boolean } | undefined) => void) | null = null;

    const mockTt = makeMockTt({
      login: ({ success }) => {
        loginCalls++;
        queueMicrotask(() => success?.({ isLogin: true }));
      },
      setImRankData: ({ value, success }) => {
        callOrder.push(`set:${value}`);
        queueMicrotask(() => success?.());
      },
      getImRankList: ({ zoneId, success }) => {
        callOrder.push(`list:${zoneId}`);
        success?.();
      },
      createRewardedVideoAd: () => {
        adCreateCalls++;
        return {
          load: () => Promise.resolve(),
          show: () => {
            closeHandler?.({ isEnded: true });
            return Promise.resolve();
          },
          onClose: (cb) => {
            closeHandler = cb;
          },
          offClose: () => {
            closeHandler = null;
          },
        };
      },
      vibrateShort: vi.fn(),
    });

    const storage = createDouyinStorage({ prefix: 'dy_', tt: mockTt });
    storage.setItem('k', 'v1');
    expect(storage.getItem('k')).toBe('v1');
    storage.removeItem('k');
    expect(storage.getItem('k')).toBeNull();

    const dy = createDouyinService({ rewardedAdUnitId: 'ad_unit_1', tt: mockTt });
    expect(dy.isDouyinRuntime).toBe(true);
    expect(dy.isRewardedAdAvailable()).toBe(true);

    // Single-flight login
    const [l1, l2] = await Promise.all([dy.ensureLogin(false), dy.ensureLogin(false)]);
    expect(l1).toBe(true);
    expect(l2).toBe(true);
    expect(loginCalls).toBe(1);

    // Rank flush happens before list opens
    await dy.reportRankScore('ch1', 420, 'runA');
    const listRes = await dy.showImRankList({ zoneId: 'ch1', rankTitle: 'Chapter 1' });
    expect(listRes.ok).toBe(true);
    expect(callOrder).toEqual(['set:420', 'list:ch1']);

    // Rewarded ad singleton reused across calls
    expect(await dy.showRewardedVideoAd('bonus')).toMatchObject({ rewarded: true, code: 'rewarded' });
    expect(await dy.showRewardedVideoAd('bonus2')).toMatchObject({ rewarded: true, code: 'rewarded' });
    expect(adCreateCalls).toBe(1);
  });
});

describe('@game-kit/plugin-douyin/runtime & ./pixi', () => {
  it('shims bare global, registers early lifecycle, reports boot error once, and adapts PixiJS v8', () => {
    resetDouyinRuntimeStateForTest();
    const hooks: {
      onShow?: (opts: { scene?: string }) => void;
      onError?: (err: unknown) => void;
      touchStart?: (e: { touches?: Array<{ clientX: number; clientY: number }> }) => void;
    } = {};
    const modalSpy = vi.fn();

    const mockTt = makeMockTt({
      onShow: (cb) => {
        hooks.onShow = cb;
      },
      onError: (cb) => {
        hooks.onError = cb;
      },
      showModal: modalSpy,
      onTouchStart: (cb) => {
        hooks.touchStart = cb;
      },
    });

    registerEarlyLifecycle(mockTt);
    const seen: string[] = [];
    const unsub = subscribeOnShow((opts) => seen.push(opts.scene ?? ''));
    hooks.onShow?.({ scene: '021036' });
    expect(seen).toEqual(['021036']);
    unsub();

    const bareGlobal: Record<string, unknown> = {};
    const canvas = initDouyinAdapter({ tt: mockTt, targetGlobal: bareGlobal });
    expect(canvas instanceof DouyinCanvasElement).toBe(true);
    expect(mockTt.createImage!() instanceof DouyinImageElement).toBe(true);
    expect(bareGlobal['window']).toBe(bareGlobal);
    expect(bareGlobal['document']).toBeDefined();
    expect(bareGlobal['devicePixelRatio']).toBe(2); // capped from 3 to 2

    installDouyinErrorReporter({ tt: mockTt, modalTitle: 'Boot Err' });
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    hooks.onError?.(new Error('boom-1'));
    hooks.onError?.(new Error('boom-2'));
    errSpy.mockRestore();
    expect(modalSpy).toHaveBeenCalledTimes(1);
    expect(modalSpy.mock.calls[0]?.[0]).toMatchObject({ title: 'Boot Err' });

    const vp = getDouyinGameViewport(540, 960, { tt: mockTt, logViewport: false });
    expect(vp.dpr).toBe(2);
    const tapped: Array<{ x: number; y: number }> = [];
    bindDouyinTouchEvents(
      540,
      960,
      vp,
      { onDown: (x, y) => tapped.push({ x, y }), onMove: () => {}, onUp: () => {} },
      mockTt,
    );
    hooks.touchStart?.({ touches: [{ clientX: vp.x + vp.width / 2, clientY: vp.y + vp.height / 2 }] });
    expect(tapped).toEqual([{ x: 270, y: 480 }]);

    // PixiJS v8 DOMAdapter integration
    let installed: unknown = null;
    const adapter = installDouyinPixiV8Adapter(
      { set: (a) => (installed = a) },
      { tt: mockTt, targetGlobal: bareGlobal },
    );
    expect(installed).toBe(adapter);
    const c2 = createDouyinPixiV8Adapter({ tt: mockTt, targetGlobal: bareGlobal }).createCanvas(128, 64);
    expect(c2.width).toBe(128);
    expect(c2.height).toBe(64);
  });
});

describe('@game-kit/plugin-douyin/build', () => {
  it('verifies package structure, size limit, JSON validity, and required API tokens', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'douyin-verify-'));
    try {
      fs.writeFileSync(path.join(tmp, 'game.json'), JSON.stringify({ deviceOrientation: 'portrait' }));
      fs.writeFileSync(path.join(tmp, 'project.config.json'), JSON.stringify({ appid: 'test' }));
      fs.writeFileSync(
        path.join(tmp, 'game.js'),
        'onShow checkScene navigateToScene createRewardedVideoAd shareAppMessage getGameRecorderManager login setImRankData getImRankList',
      );

      const okRes = verifyDouyinPackage({ outDir: tmp });
      expect(okRes.ok).toBe(true);
      expect(okRes.errors).toEqual([]);

      const sizeFail = verifyDouyinPackage({ outDir: tmp, maxBytes: 10 });
      expect(sizeFail.ok).toBe(false);

      fs.writeFileSync(path.join(tmp, 'game.js'), 'onShow');
      const tokenFail = verifyDouyinPackage({ outDir: tmp });
      expect(tokenFail.ok).toBe(false);
      expect(tokenFail.missingTokens).toContain('setImRankData');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('bundles with Intl shim and passes bare node:vm boot smoke without DOM or Intl', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'douyin-boot-'));
    try {
      const entry = path.join(tmp, 'main.ts');
      const out = path.join(tmp, 'game.js');
      fs.writeFileSync(
        entry,
        `
        import { registerEarlyLifecycle, initDouyinAdapter, getDouyinGameViewport, bindDouyinTouchEvents } from '${path.resolve('packages/plugin-douyin/src/runtime.ts').replace(/\\/g, '/')}';
        import { createDouyinService } from '${path.resolve('packages/plugin-douyin/src/plugin.ts').replace(/\\/g, '/')}';
        registerEarlyLifecycle();
        const canvas = initDouyinAdapter();
        const gl = (canvas as { getContext: (t: string) => { drawArrays: () => void } }).getContext('webgl');
        gl.drawArrays();
        const vp = getDouyinGameViewport(540, 960);
        const dy = createDouyinService({ storagePrefix: 'smoke_' });
        // Verify Intl reference does not throw ReferenceError on Android engines without Intl
        const hasSegmenter = typeof (Intl as { Segmenter?: unknown }).Segmenter === 'function';
        dy.storage.setItem('boot', hasSegmenter ? '1' : '0');
        bindDouyinTouchEvents(540, 960, vp, {
          onDown: () => { gl.drawArrays(); dy.storage.setItem('tapped', '1'); },
          onMove: () => {},
          onUp: () => {},
        });
        `,
      );

      await build({
        ...createDouyinBundleOptions({ entryPoint: entry, outfile: out }),
        logLevel: 'silent',
      });

      const report = await runDouyinBootSmoke({
        bundlePath: out,
        bootWaitMs: 30,
        taps: [{ x: 196, y: 400, waitMs: 30 }],
        settleWaitMs: 20,
      });

      expect(report.bootOk).toBe(true);
      expect(report.problems).toEqual([]);
      expect(report.touchHandlersRegistered).toBe(true);
      expect(report.gl.onScreenContexts).toBe(1);
      expect(report.gl.drawCalls).toBe(2);
      expect(report.storageKeysWritten).toBe(2);
      expect(report.logs.some((l) => l.includes('[viewport]'))).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
