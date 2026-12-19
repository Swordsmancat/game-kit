import { createServiceToken, type GamePlugin, type HostStorageBridge } from '@game-kit/core';
import {
  createRankQueueState,
  isSidebarLaunchOptions,
  type LaunchOptionsLike,
  type RankPeriodType,
  type RankRelationType,
} from './pure';
import {
  getLatestLaunchOptions,
  isDouyinRuntime,
  setSimulatedLaunchOptions,
  subscribeOnShow,
} from './runtime';
import { createDouyinStorage } from './storage';
import { getDouyinGlobal, type DouyinGameRecorderManager, type DouyinGlobal, type DouyinRewardedVideoAd } from './ttTypes';

export const DOUYIN_PLUGIN_ID = 'douyin';

export type WebMockAdPresenter = (reason: string) => Promise<boolean>;

export type WebRankPresenter = (opts: {
  readonly zoneId: string;
  readonly relationType: RankRelationType;
  readonly rankType: RankPeriodType;
}) => void;

export interface DouyinShareCopy {
  /** Passive menu share title (top-right capsule menu). */
  readonly menuTitle?: string;
  /** Passive menu share query string (default `'source=menu_share'`). */
  readonly menuQuery?: string;
  /** Active share title when no recorded video clip exists. */
  readonly activeTitle?: string;
  /** Active share query string (default `'source=active_share'`). */
  readonly activeQuery?: string;
  /** Video share title when sharing a recorded highlight clip. */
  readonly videoTitle?: string;
  /** Optional Douyin share templateId configured in developer console. */
  readonly templateId?: string;
}

export interface DouyinPluginOptions {
  /** Rewarded video ad unit ID. Leave empty when ad monetization is not yet enabled. */
  readonly rewardedAdUnitId?: string;
  /** Share copy & optional templateId. */
  readonly share?: DouyinShareCopy;
  /** Max duration in seconds for `tt.getGameRecorderManager().start({ duration })` (default 60). */
  readonly maxRecordDurationSec?: number;
  /** Storage key prefix used by `service.storage` (default `''`). */
  readonly storagePrefix?: string;
  /** Optional Web mock presenter for rewarded video ads during browser preview. */
  readonly webAdPresenter?: WebMockAdPresenter;
  /** Optional Web mock presenter for leaderboard display during browser preview. */
  readonly webRankPresenter?: WebRankPresenter;
  /** Explicit `tt` global for testing/DI. */
  readonly tt?: DouyinGlobal;
}

export interface DouyinActionResult {
  readonly ok: boolean;
  readonly code:
    | 'ok'
    | 'busy'
    | 'unsupported'
    | 'not_logged_in'
    | 'failed'
    | 'simulated';
  readonly message: string;
}

export interface DouyinRewardedAdResult {
  readonly rewarded: boolean;
  readonly code:
    | 'rewarded'
    | 'incomplete'
    | 'not_configured'
    | 'unsupported'
    | 'load_failed'
    | 'simulated';
  readonly message: string;
}

export interface DouyinRecordShareResult {
  readonly action: 'recording_started' | 'recording_stopped' | 'shared' | 'cancelled' | 'simulated_started' | 'simulated_stopped';
  readonly message: string;
}

export interface ShowImRankListOptions {
  readonly zoneId: string;
  readonly relationType?: RankRelationType;
  readonly rankType?: RankPeriodType;
  readonly rankTitle?: string;
  readonly suffix?: string;
}

export interface DouyinService {
  readonly isDouyinRuntime: boolean;
  readonly storage: HostStorageBridge;
  readonly recording: boolean;
  readonly hasRecordedClip: boolean;

  setWebMockAdPresenter(presenter: WebMockAdPresenter | null): void;
  setWebRankPresenter(presenter: WebRankPresenter | null): void;

  canReportRank(): boolean;
  canShowRankList(): boolean;
  ensureLogin(interactive?: boolean): Promise<boolean>;
  reportRankScore(zoneId: string, rawScore: number, runToken: string): Promise<boolean>;
  showImRankList(opts: ShowImRankListOptions): Promise<DouyinActionResult>;

  onShow(cb: (opts: LaunchOptionsLike) => void): () => void;
  checkSidebarAvailable(): Promise<boolean>;
  isSidebarReturn(): boolean;
  navigateToSidebar(): Promise<DouyinActionResult>;

  isRewardedAdAvailable(): boolean;
  showRewardedVideoAd(reason: string): Promise<DouyinRewardedAdResult>;

  toggleRecordOrShare(): Promise<DouyinRecordShareResult>;
  vibrate(type?: 'light' | 'medium' | 'heavy'): void;
  resetRankStateForTest(): void;
}

export const DOUYIN_SERVICE = createServiceToken<DouyinService>('douyin');

export function createDouyinService(options: DouyinPluginOptions = {}): DouyinService {
  const tt = getDouyinGlobal(options.tt);
  const inDouyin = isDouyinRuntime(tt);
  const shareCfg = options.share ?? {};
  const maxRecordDurationSec = options.maxRecordDurationSec ?? 60;
  const storage = createDouyinStorage({ prefix: options.storagePrefix, tt });

  let rewardedAd: DouyinRewardedVideoAd | null = null;
  let recorder: DouyinGameRecorderManager | null = null;
  let isRecording = false;
  let latestVideoPath = '';
  let webAdPresenter: WebMockAdPresenter | null = options.webAdPresenter ?? null;
  let webRankPresenter: WebRankPresenter | null = options.webRankPresenter ?? null;

  let loggedIn = false;
  let loginInFlight: Promise<boolean> | null = null;
  const rankQueue = createRankQueueState();
  const flushQueue = new Map<string, Promise<boolean>>();
  let rankOpening = false;

  if (inDouyin && tt) {
    // 1. Register passive top-right share menu
    try {
      if (tt.canIUse?.('showShareMenu')) {
        tt.showShareMenu?.({});
      }
      tt.onShareAppMessage?.(({ channel }) => ({
        channel: channel || '',
        ...(shareCfg.templateId ? { templateId: shareCfg.templateId } : {}),
        title: shareCfg.menuTitle ?? '一起来玩吧！',
        query: shareCfg.menuQuery ?? 'source=menu_share',
      }));
    } catch (err) {
      console.warn('[plugin-douyin] registerMenuShare warning:', err);
    }

    // 2. Initialize game recorder manager
    try {
      if (typeof tt.getGameRecorderManager === 'function') {
        recorder = tt.getGameRecorderManager();
        recorder.onStart?.(() => {
          isRecording = true;
          latestVideoPath = '';
        });
        recorder.onStop?.((res) => {
          isRecording = false;
          if (res?.videoPath) {
            latestVideoPath = res.videoPath;
          }
        });
        recorder.onError?.((err) => {
          isRecording = false;
          console.warn('[plugin-douyin] recorder error:', err);
        });
      }
    } catch {
      // ignore
    }
  }

  const canReportRank = (): boolean => {
    if (!inDouyin) return true;
    return Boolean(tt?.canIUse?.('setImRankData'));
  };

  const canShowRankList = (): boolean => {
    if (!inDouyin) return true;
    return Boolean(tt?.canIUse?.('getImRankList'));
  };

  const ensureLogin = (interactive = false): Promise<boolean> => {
    if (!inDouyin) {
      loggedIn = true;
      return Promise.resolve(true);
    }
    if (loggedIn) return Promise.resolve(true);
    if (loginInFlight) return loginInFlight;

    const promise = new Promise<boolean>((resolve) => {
      try {
        if (!tt || typeof tt.login !== 'function') {
          resolve(false);
          return;
        }
        tt.login({
          force: interactive,
          success: (res) => {
            const ok = res?.isLogin === true;
            if (ok) loggedIn = true;
            resolve(ok);
          },
          fail: (err) => {
            console.warn('[plugin-douyin] tt.login failed:', err);
            resolve(false);
          },
        });
      } catch (err) {
        console.warn('[plugin-douyin] tt.login exception:', err);
        resolve(false);
      }
    }).finally(() => {
      if (loginInFlight === promise) {
        loginInFlight = null;
      }
    });

    loginInFlight = promise;
    return promise;
  };

  const flushPendingRankScore = (zoneId: string): Promise<boolean> => {
    const prev = flushQueue.get(zoneId) ?? Promise.resolve(true);
    const task = prev.then(async () => {
      while (true) {
        const entry = rankQueue.peek(zoneId);
        if (!entry) return false;

        if (rankQueue.isAlreadySubmitted(zoneId, entry)) {
          rankQueue.clearPending(zoneId);
          return false;
        }

        if (!inDouyin) {
          rankQueue.markSubmitted(zoneId, entry);
          return true;
        }

        if (!canReportRank() || !loggedIn || !tt?.setImRankData) {
          return false;
        }

        const ok = await new Promise<boolean>((resolve) => {
          try {
            tt.setImRankData!({
              dataType: 0,
              value: String(entry.score),
              ...(zoneId && zoneId !== 'default' ? { zoneId } : {}),
              success: () => resolve(true),
              fail: (err) => {
                console.warn('[plugin-douyin] setImRankData failed:', err);
                resolve(false);
              },
            });
          } catch (err) {
            console.warn('[plugin-douyin] setImRankData exception:', err);
            resolve(false);
          }
        });

        if (ok) {
          const drained = rankQueue.markSubmitted(zoneId, entry);
          if (drained) return true;
          continue;
        }
        return false;
      }
    });

    flushQueue.set(zoneId, task);
    void task.finally(() => {
      if (flushQueue.get(zoneId) === task) {
        flushQueue.delete(zoneId);
      }
    });
    return task;
  };

  const service: DouyinService = {
    isDouyinRuntime: inDouyin,
    storage,
    get recording() {
      return isRecording;
    },
    get hasRecordedClip() {
      return Boolean(latestVideoPath);
    },

    setWebMockAdPresenter(presenter) {
      webAdPresenter = presenter;
    },
    setWebRankPresenter(presenter) {
      webRankPresenter = presenter;
    },

    canReportRank,
    canShowRankList,
    ensureLogin,

    async reportRankScore(zoneId, rawScore, runToken) {
      const { accepted } = rankQueue.enqueue(zoneId, rawScore, runToken);
      if (!accepted) return false;

      if (!inDouyin) {
        const entry = rankQueue.peek(zoneId);
        if (entry) rankQueue.markSubmitted(zoneId, entry);
        return true;
      }

      if (!canReportRank()) return false;
      const ok = await ensureLogin(false);
      if (!ok) return false;
      return flushPendingRankScore(zoneId);
    },

    async showImRankList(opts) {
      const relationType = opts.relationType ?? 'default';
      const rankType = opts.rankType ?? 'all';

      if (rankOpening) {
        return { ok: false, code: 'busy', message: '排行榜正在打开中' };
      }

      if (!inDouyin) {
        webRankPresenter?.({ zoneId: opts.zoneId, relationType, rankType });
        return { ok: true, code: 'simulated', message: '已打开排行榜' };
      }

      if (!canShowRankList() || !tt?.getImRankList) {
        return { ok: false, code: 'unsupported', message: '当前宿主版本暂不支持排行榜' };
      }

      rankOpening = true;
      try {
        const ok = await ensureLogin(true);
        if (!ok) {
          return { ok: false, code: 'not_logged_in', message: '请先登录抖音账号后查看排行榜' };
        }

        await flushPendingRankScore(opts.zoneId);

        return await new Promise<DouyinActionResult>((resolve) => {
          try {
            tt.getImRankList!({
              relationType,
              dataType: 0,
              rankType,
              ...(opts.rankTitle ? { rankTitle: opts.rankTitle } : {}),
              ...(opts.suffix ? { suffix: opts.suffix } : {}),
              ...(opts.zoneId && opts.zoneId !== 'default' ? { zoneId: opts.zoneId } : {}),
              success: () => resolve({ ok: true, code: 'ok', message: '已打开抖音排行榜' }),
              fail: (err) => {
                console.warn('[plugin-douyin] getImRankList failed:', err);
                const errMsg =
                  err && typeof err === 'object' && 'errMsg' in err ? String((err as { errMsg?: unknown }).errMsg) : '';
                resolve({ ok: false, code: 'failed', message: `拉起排行榜失败：${errMsg || '请稍后再试'}` });
              },
            });
          } catch (err) {
            console.warn('[plugin-douyin] getImRankList exception:', err);
            resolve({ ok: false, code: 'failed', message: '拉起排行榜异常' });
          }
        });
      } finally {
        rankOpening = false;
      }
    },

    onShow(cb) {
      return subscribeOnShow(cb);
    },

    checkSidebarAvailable() {
      if (!inDouyin) return Promise.resolve(true);
      if (!tt?.canIUse?.('checkScene') || typeof tt.checkScene !== 'function') {
        return Promise.resolve(false);
      }
      return new Promise((resolve) => {
        try {
          tt.checkScene!({
            scene: 'sidebar',
            success: (res) => resolve(Boolean(res?.isExist ?? res?.data?.isExist)),
            fail: () => resolve(false),
          });
        } catch {
          resolve(false);
        }
      });
    },

    isSidebarReturn() {
      return isSidebarLaunchOptions(getLatestLaunchOptions());
    },

    navigateToSidebar() {
      if (!inDouyin) {
        setSimulatedLaunchOptions({
          launch_from: 'homepage',
          location: 'sidebar_card',
          scene: '021036',
        });
        return Promise.resolve({
          ok: true,
          code: 'simulated',
          message: 'Web预览：已模拟从抖音侧边栏卡片返回',
        });
      }
      if (!tt?.canIUse?.('navigateToScene') || typeof tt.navigateToScene !== 'function') {
        return Promise.resolve({
          ok: false,
          code: 'unsupported',
          message: '当前客户端版本暂不支持侧边栏跳转',
        });
      }
      return new Promise((resolve) => {
        try {
          tt.navigateToScene!({
            scene: 'sidebar',
            success: () => resolve({ ok: true, code: 'ok', message: '已前往抖音侧边栏' }),
            fail: (err) =>
              resolve({
                ok: false,
                code: 'failed',
                message: `跳转侧边栏失败：${err?.errMsg || '请稍后重试'}`,
              }),
          });
        } catch {
          resolve({ ok: false, code: 'failed', message: '跳转侧边栏异常，请稍后重试' });
        }
      });
    },

    isRewardedAdAvailable() {
      if (!inDouyin) {
        try {
          const root: Record<string, unknown> = globalThis;
          const loc = root['location'];
          const search =
            loc && typeof loc === 'object' && 'search' in loc ? String((loc as { search?: unknown }).search ?? '') : '';
          return !/[?&]noads=1/.test(search);
        } catch {
          return true;
        }
      }
      return Boolean(options.rewardedAdUnitId) && Boolean(tt?.canIUse?.('createRewardedVideoAd'));
    },

    async showRewardedVideoAd(reason) {
      if (!inDouyin) {
        if (webAdPresenter) {
          const ok = await webAdPresenter(reason);
          return ok
            ? { rewarded: true, code: 'simulated', message: '激励视频观看完成' }
            : { rewarded: false, code: 'incomplete', message: '未完整观看视频，未发放奖励' };
        }
        return { rewarded: true, code: 'simulated', message: 'Web测试模式直接发放奖励' };
      }

      if (!options.rewardedAdUnitId) {
        return { rewarded: false, code: 'not_configured', message: '尚未配置激励视频 adUnitId' };
      }

      if (!tt?.canIUse?.('createRewardedVideoAd') || typeof tt.createRewardedVideoAd !== 'function') {
        return { rewarded: false, code: 'unsupported', message: '当前宿主版本不支持激励视频广告' };
      }

      if (!rewardedAd) {
        rewardedAd = tt.createRewardedVideoAd({ adUnitId: options.rewardedAdUnitId });
      }
      const ad = rewardedAd;

      return new Promise((resolve) => {
        const cleanup = (): void => {
          ad.offError?.(handleError);
          ad.offClose?.(handleClose);
        };

        const handleError = (error: unknown): void => {
          cleanup();
          console.error('[plugin-douyin] rewarded ad failed:', error);
          resolve({ rewarded: false, code: 'load_failed', message: '广告加载失败，请稍后再试' });
        };

        const handleClose = (result: { count?: number; isEnded?: boolean } | undefined): void => {
          cleanup();
          const completedCount =
            typeof result?.count === 'number' ? result.count : result?.isEnded === true ? 1 : 0;
          if (completedCount > 0) {
            resolve({ rewarded: true, code: 'rewarded', message: '激励视频观看完成' });
          } else {
            resolve({ rewarded: false, code: 'incomplete', message: '需完整观看完视频才可领取奖励' });
          }
        };

        ad.onError?.(handleError);
        ad.onClose?.(handleClose);

        Promise.resolve(ad.load())
          .then(() => ad.show())
          .catch((err) => {
            cleanup();
            console.error('[plugin-douyin] show rewarded video ad failed:', err);
            resolve({ rewarded: false, code: 'load_failed', message: '暂无可用广告填充，请稍后再试' });
          });
      });
    },

    toggleRecordOrShare() {
      if (!inDouyin) {
        isRecording = !isRecording;
        if (!isRecording) {
          latestVideoPath = 'mock://douyin_clip.mp4';
          return Promise.resolve({
            action: 'simulated_stopped',
            message: 'Web模拟录屏已完成',
          });
        }
        return Promise.resolve({
          action: 'simulated_started',
          message: 'Web模拟开始录屏',
        });
      }

      if (recorder && !isRecording && !latestVideoPath) {
        recorder.start({ duration: maxRecordDurationSec });
        return Promise.resolve({
          action: 'recording_started',
          message: '开始录屏',
        });
      }

      if (recorder && isRecording) {
        recorder.stop();
        return Promise.resolve({
          action: 'recording_stopped',
          message: '录屏已保存',
        });
      }

      return new Promise((resolve) => {
        const sharePayload: Record<string, unknown> = latestVideoPath
          ? {
              channel: 'video',
              title: shareCfg.videoTitle ?? shareCfg.activeTitle ?? '精彩对局录屏分享',
              extra: { videoPath: latestVideoPath },
            }
          : {
              channel: '',
              title: shareCfg.activeTitle ?? shareCfg.menuTitle ?? '一起来玩吧！',
              query: shareCfg.activeQuery ?? 'source=active_share',
            };

        if (shareCfg.templateId) {
          sharePayload['templateId'] = shareCfg.templateId;
        }

        if (!tt?.shareAppMessage) {
          resolve({ action: 'cancelled', message: '当前环境不支持分享' });
          return;
        }

        tt.shareAppMessage({
          ...sharePayload,
          success: () => {
            latestVideoPath = '';
            resolve({ action: 'shared', message: '分享成功' });
          },
          fail: () => {
            resolve({ action: 'cancelled', message: '已取消分享' });
          },
        });
      });
    },

    vibrate(type = 'light') {
      if (!inDouyin) return;
      try {
        tt?.vibrateShort?.({ type });
      } catch {
        // ignore
      }
    },

    resetRankStateForTest() {
      loggedIn = false;
      loginInFlight = null;
      rankQueue.reset();
      flushQueue.clear();
      rankOpening = false;
    },
  };

  return service;
}

/** Opt-in `@game-kit/core` plugin providing `DOUYIN_SERVICE`. */
export function createDouyinPlugin(options: DouyinPluginOptions = {}): GamePlugin {
  return {
    id: DOUYIN_PLUGIN_ID,
    setup(ctx) {
      const service = createDouyinService(options);
      ctx.provide(DOUYIN_SERVICE, service);
    },
  };
}
