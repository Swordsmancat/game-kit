import type { LaunchOptionsLike, RankPeriodType, RankRelationType, RectLike } from './pure';

export interface DouyinSystemInfo {
  readonly model?: string;
  readonly platform?: string;
  readonly windowWidth?: number;
  readonly windowHeight?: number;
  readonly screenWidth?: number;
  readonly screenHeight?: number;
  readonly pixelRatio?: number;
  readonly statusBarHeight?: number;
  readonly safeArea?: RectLike;
}

export interface DouyinTouchPoint {
  readonly clientX: number;
  readonly clientY: number;
}

export interface DouyinTouchEvent {
  readonly touches?: readonly DouyinTouchPoint[];
  readonly changedTouches?: readonly DouyinTouchPoint[];
}

export interface DouyinRewardedVideoAd {
  load(): Promise<unknown> | unknown;
  show(): Promise<unknown> | unknown;
  onError?(cb: (err: unknown) => void): void;
  offError?(cb: (err: unknown) => void): void;
  onClose?(cb: (res: { count?: number; isEnded?: boolean } | undefined) => void): void;
  offClose?(cb: (res: { count?: number; isEnded?: boolean } | undefined) => void): void;
}

export interface DouyinGameRecorderManager {
  start(opts?: { duration?: number }): void;
  stop(): void;
  onStart?(cb: () => void): void;
  onStop?(cb: (res: { videoPath?: string } | undefined) => void): void;
  onError?(cb: (err: unknown) => void): void;
}

export interface DouyinGlobal {
  createCanvas?: () => Record<string, unknown>;
  createImage?: () => Record<string, unknown>;
  getSystemInfoSync?: () => DouyinSystemInfo;
  getMenuButtonBoundingClientRect?: () => RectLike;
  getLaunchOptionsSync?: () => LaunchOptionsLike;
  getPerformance?: () => { now?: () => number } | null;
  getAudioContext?: () => unknown;
  onShow?: (cb: (opts: LaunchOptionsLike) => void) => void;
  onHide?: (cb: () => void) => void;
  onError?: (cb: (err: unknown) => void) => void;
  onUnhandledRejection?: (cb: (err: unknown) => void) => void;
  showModal?: (opts: { title: string; content: string; showCancel?: boolean }) => void;
  canIUse?: (api: string) => boolean;
  showShareMenu?: (opts: Record<string, unknown>) => void;
  onShareAppMessage?: (cb: (opts: { channel?: string }) => Record<string, unknown>) => void;
  shareAppMessage?: (opts: Record<string, unknown> & { success?: () => void; fail?: (err?: unknown) => void }) => void;
  getGameRecorderManager?: () => DouyinGameRecorderManager;
  login?: (opts: {
    force?: boolean;
    success?: (res: { isLogin?: boolean } | undefined) => void;
    fail?: (err: unknown) => void;
  }) => void;
  setImRankData?: (opts: {
    dataType: number;
    value: string;
    zoneId?: string;
    success?: () => void;
    fail?: (err: unknown) => void;
  }) => void;
  getImRankList?: (opts: {
    relationType: RankRelationType;
    dataType: number;
    rankType: RankPeriodType;
    rankTitle?: string;
    suffix?: string;
    zoneId?: string;
    success?: () => void;
    fail?: (err: unknown) => void;
  }) => void;
  checkScene?: (opts: {
    scene: string;
    success?: (res: { isExist?: boolean; data?: { isExist?: boolean } } | undefined) => void;
    fail?: (err: unknown) => void;
  }) => void;
  navigateToScene?: (opts: {
    scene: string;
    success?: () => void;
    fail?: (err: { errMsg?: string } | undefined) => void;
  }) => void;
  createRewardedVideoAd?: (opts: { adUnitId: string }) => DouyinRewardedVideoAd;
  vibrateShort?: (opts: { type: 'light' | 'medium' | 'heavy' }) => void;
  getStorageSync?: (key: string) => unknown;
  setStorageSync?: (key: string, value: string) => void;
  removeStorageSync?: (key: string) => void;
  onTouchStart?: (cb: (res: DouyinTouchEvent) => void) => void;
  onTouchMove?: (cb: (res: DouyinTouchEvent) => void) => void;
  onTouchEnd?: (cb: (res: DouyinTouchEvent) => void) => void;
  onTouchCancel?: (cb: () => void) => void;
}

export function getDouyinGlobal(explicit?: DouyinGlobal): DouyinGlobal | undefined {
  if (explicit) return explicit;
  const root: Record<string, unknown> = globalThis;
  const candidate = root['tt'];
  if (!candidate || typeof candidate !== 'object') return undefined;
  const ttGlobal = candidate as DouyinGlobal;
  return ttGlobal;
}
