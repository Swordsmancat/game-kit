import {
  computeGameViewport,
  mapViewportPoint,
  type ComputeViewportOptions,
  type GameViewport,
  type LaunchOptionsLike,
  type RectLike,
} from './pure';
import { getDouyinGlobal, type DouyinGlobal } from './ttTypes';

let primaryCanvas: Record<string, unknown> | null = null; // eslint-disable-line @typescript-eslint/no-redundant-type-constituents
let latestLaunchOptions: LaunchOptionsLike = {};
const onShowSubscribers = new Set<(opts: LaunchOptionsLike) => void>();

export function isDouyinRuntime(explicitTt?: DouyinGlobal): boolean {
  const tt = getDouyinGlobal(explicitTt);
  return Boolean(tt && typeof tt.createCanvas === 'function');
}

/**
 * Must be called synchronously at the top of `game.js` to satisfy Douyin's
 * sidebar-return specification (`tt.onShow` registered during initial boot).
 */
export function registerEarlyLifecycle(explicitTt?: DouyinGlobal): void {
  const tt = getDouyinGlobal(explicitTt);
  if (!tt || typeof tt.createCanvas !== 'function') return;

  try {
    if (typeof tt.getLaunchOptionsSync === 'function') {
      const initOpts = tt.getLaunchOptionsSync();
      if (initOpts) {
        latestLaunchOptions = initOpts;
      }
    }
  } catch {
    // ignore
  }

  if (typeof tt.onShow === 'function') {
    tt.onShow((options) => {
      latestLaunchOptions = options || {};
      for (const fn of onShowSubscribers) {
        fn(latestLaunchOptions);
      }
    });
  }
}

export function getLatestLaunchOptions(): LaunchOptionsLike {
  return latestLaunchOptions;
}

export function setSimulatedLaunchOptions(opts: LaunchOptionsLike): void {
  latestLaunchOptions = opts;
  for (const fn of onShowSubscribers) {
    fn(latestLaunchOptions);
  }
}

export function subscribeOnShow(cb: (opts: LaunchOptionsLike) => void): () => void {
  onShowSubscribers.add(cb);
  return () => {
    onShowSubscribers.delete(cb);
  };
}

export function resetDouyinRuntimeStateForTest(): void {
  primaryCanvas = null;
  latestLaunchOptions = {};
  onShowSubscribers.clear();
}

export function patchCanvasElement(
  canvas: Record<string, unknown>,
  width: number,
  height: number,
): Record<string, unknown> {
  const ensure = (name: string, make: () => unknown, ok: (v: unknown) => boolean): void => {
    try {
      if (ok(canvas[name])) return;
      canvas[name] = make();
      if (ok(canvas[name])) return;
    } catch {
      // fall through to defineProperty
    }
    try {
      Object.defineProperty(canvas, name, { value: make(), writable: true, configurable: true });
    } catch {
      // ignore
    }
  };
  const isFn = (v: unknown): boolean => typeof v === 'function';
  ensure('style', () => ({ width: `${width}px`, height: `${height}px` }), (v) => Boolean(v) && typeof v === 'object');
  ensure('addEventListener', () => () => {}, isFn);
  ensure('removeEventListener', () => () => {}, isFn);
  ensure(
    'getBoundingClientRect',
    () => () => {
      const w = typeof canvas['width'] === 'number' && canvas['width'] > 0 ? canvas['width'] : width;
      const h = typeof canvas['height'] === 'number' && canvas['height'] > 0 ? canvas['height'] : height;
      return { x: 0, y: 0, top: 0, left: 0, width: w, height: h, right: w, bottom: h };
    },
    isFn,
  );
  return canvas;
}

/** Duck-typed placeholder constructor so renderer `instanceof HTMLCanvasElement` checks pass on bare devices. */
export class DouyinCanvasElement {
  static [Symbol.hasInstance](value: unknown): boolean {
    if (!value || typeof value !== 'object') return false;
    const rec = value as Record<string, unknown>;
    return typeof rec['getContext'] === 'function';
  }
}

/** Duck-typed placeholder constructor so renderer `instanceof HTMLImageElement` checks pass on bare devices. */
export class DouyinImageElement {
  static [Symbol.hasInstance](value: unknown): boolean {
    if (!value || typeof value !== 'object') return false;
    const rec = value as Record<string, unknown>;
    return typeof rec['getContext'] !== 'function' && ('src' in rec || 'onload' in rec);
  }
}

/** Stub constructor for renderer capability checks (`CanvasRenderingContext2D` / `WebGLRenderingContext`). */
export class DouyinRenderingContextStub {}

function defineGlobal(target: Record<string, unknown>, name: string, make: () => unknown): void {
  try {
    if (target[name] !== undefined && target[name] !== null) return;
    target[name] = make();
  } catch {
    try {
      Object.defineProperty(target, name, { value: make(), writable: true, configurable: true });
    } catch {
      // ignore
    }
  }
}

function resolvePerformance(target: Record<string, unknown>, tt: DouyinGlobal): { now: () => number } {
  try {
    const perf = target['performance'];
    if (perf && typeof perf === 'object' && 'now' in perf && typeof (perf as { now?: unknown }).now === 'function') {
      return perf as { now: () => number };
    }
  } catch {
    // ignore
  }
  try {
    const p = typeof tt.getPerformance === 'function' ? tt.getPerformance() : null;
    if (p && typeof p.now === 'function') {
      const first = Number(p.now());
      if (Number.isFinite(first)) {
        return { now: () => Number(p.now?.() ?? 0) };
      }
    }
  } catch {
    // ignore
  }
  const start = Date.now();
  return { now: () => Date.now() - start };
}

export interface InitDouyinAdapterOptions {
  /** Cap DPR to avoid excessive GPU fill-rate on high-DPI phones (default 2). */
  readonly maxDpr?: number;
  /** Explicit global object (defaults to `globalThis`). */
  readonly targetGlobal?: Record<string, unknown>;
  /** Explicit `tt` global for testing/DI. */
  readonly tt?: DouyinGlobal;
}

/**
 * Injects minimal DOM shims for bare Douyin Mini Game runtimes (no `window`/`document`/`Image`)
 * and creates + caches the primary on-screen canvas.
 */
export function initDouyinAdapter(options: InitDouyinAdapterOptions = {}): Record<string, unknown> {
  const tt = getDouyinGlobal(options.tt);
  if (!tt || typeof tt.createCanvas !== 'function') {
    throw new Error('initDouyinAdapter should only be called in Douyin runtime');
  }

  const g: Record<string, unknown> = options.targetGlobal ?? globalThis;
  const sys = typeof tt.getSystemInfoSync === 'function' ? tt.getSystemInfoSync() : {};
  const screenWidth = sys.windowWidth || sys.screenWidth || 375;
  const screenHeight = sys.windowHeight || sys.screenHeight || 667;
  const maxDpr = options.maxDpr ?? 2;
  const dpr = Math.min(sys.pixelRatio || 2, maxDpr);

  if (!primaryCanvas) {
    const canvas = tt.createCanvas();
    canvas['width'] = Math.round(screenWidth * dpr);
    canvas['height'] = Math.round(screenHeight * dpr);
    primaryCanvas = patchCanvasElement(canvas, screenWidth, screenHeight);
  }

  defineGlobal(g, 'window', () => g);
  defineGlobal(g, 'self', () => g);
  defineGlobal(g, 'innerWidth', () => screenWidth);
  defineGlobal(g, 'innerHeight', () => screenHeight);
  defineGlobal(g, 'devicePixelRatio', () => dpr);
  defineGlobal(g, 'performance', () => resolvePerformance(g, tt));
  defineGlobal(g, 'navigator', () => ({
    userAgent: 'DouyinMiniGame Mozilla/5.0',
    appVersion: '5.0',
    platform: sys.platform || 'Mobile',
    maxTouchPoints: 5,
  }));
  defineGlobal(g, 'location', () => ({
    href: 'game.js',
    protocol: 'https:',
    host: '',
    hostname: '',
    port: '',
    pathname: '/game.js',
    search: '',
    hash: '',
    origin: '',
  }));

  const recognises = (ctor: unknown, value: unknown): boolean => {
    try {
      return typeof ctor === 'function' && value instanceof (ctor as new (...args: unknown[]) => unknown);
    } catch {
      return false;
    }
  };

  if (!recognises(g['HTMLCanvasElement'], primaryCanvas)) {
    try {
      g['HTMLCanvasElement'] = DouyinCanvasElement;
    } catch {
      // ignore
    }
  }

  defineGlobal(g, 'Image', () =>
    function DouyinImage() {
      return typeof tt.createImage === 'function' ? tt.createImage() : {};
    },
  );

  let probeImage: unknown = null;
  try {
    probeImage = typeof tt.createImage === 'function' ? tt.createImage() : null;
  } catch {
    probeImage = null;
  }
  if (!recognises(g['HTMLImageElement'], probeImage)) {
    try {
      g['HTMLImageElement'] = DouyinImageElement;
    } catch {
      // ignore
    }
  }

  defineGlobal(g, 'CanvasRenderingContext2D', () => DouyinRenderingContextStub);
  defineGlobal(g, 'WebGLRenderingContext', () => DouyinRenderingContextStub);

  defineGlobal(g, 'document', () => {
    const makeElement = (tag: string): Record<string, unknown> => {
      const lower = String(tag).toLowerCase();
      if (lower === 'canvas') {
        return patchCanvasElement(tt.createCanvas!(), 256, 256);
      }
      if (lower === 'img' || lower === 'image') {
        return typeof tt.createImage === 'function' ? tt.createImage() : {};
      }
      return {
        style: {},
        children: [],
        parentNode: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        setAttribute: () => {},
        removeAttribute: () => {},
        appendChild: () => {},
        removeChild: () => {},
        remove: () => {},
        contains: () => false,
      };
    };
    return {
      body: {
        appendChild: () => {},
        removeChild: () => {},
        contains: (node: unknown) => node === primaryCanvas,
        style: {},
      },
      documentElement: { style: {} },
      baseURI: '',
      fonts: null,
      contains: (node: unknown) => node === primaryCanvas,
      createElement: makeElement,
      createElementNS: (_ns: string, tag: string) => makeElement(tag),
      getElementById: () => primaryCanvas,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
  });

  defineGlobal(g, 'addEventListener', () => () => {});
  defineGlobal(g, 'removeEventListener', () => () => {});

  return primaryCanvas;
}

export interface ErrorReporterOptions {
  /** Modal title shown on boot error (default `'游戏启动出错'`). */
  readonly modalTitle?: string;
  /** Window in ms after boot during which a modal is shown for the first error (default 30_000). */
  readonly modalWindowMs?: number;
  /** Explicit `tt` global for testing/DI. */
  readonly tt?: DouyinGlobal;
}

function formatErrorText(err: unknown): string {
  try {
    if (typeof err === 'string') return err;
    if (err && typeof err === 'object') {
      const rec = err as Record<string, unknown>;
      const reason = rec['reason'];
      const reasonRec = reason && typeof reason === 'object' ? (reason as Record<string, unknown>) : null;
      const candidate =
        rec['stack'] ??
        rec['message'] ??
        rec['errMsg'] ??
        reasonRec?.['stack'] ??
        reasonRec?.['message'];
      if (candidate) return String(candidate);
      return JSON.stringify(err);
    }
    return String(err);
  } catch {
    return String(err);
  }
}

/**
 * Installs `tt.onError` and `tt.onUnhandledRejection` handlers so boot-time crashes
 * surface a diagnostic modal instead of stalling silently at 100% loading on real devices.
 */
export function installDouyinErrorReporter(options: ErrorReporterOptions = {}): void {
  const tt = getDouyinGlobal(options.tt);
  if (!tt || typeof tt.createCanvas !== 'function') return;

  const modalTitle = options.modalTitle ?? '游戏启动出错';
  const modalWindowMs = options.modalWindowMs ?? 30_000;
  const startedAt = Date.now();
  let shown = false;

  const report = (source: string, err: unknown): void => {
    const text = formatErrorText(err);
    console.error(`[game-error] ${source}:`, text);
    if (shown || Date.now() - startedAt > modalWindowMs) return;
    shown = true;
    try {
      tt.showModal?.({
        title: modalTitle,
        content: `${source}: ${text}`.slice(0, 420),
        showCancel: false,
      });
    } catch {
      // ignore
    }
  };

  try {
    tt.onError?.((err) => report('onError', err));
  } catch {
    // ignore
  }
  try {
    tt.onUnhandledRejection?.((err) => report('unhandledRejection', err));
  } catch {
    // ignore
  }
}

export interface DouyinViewportOptions extends ComputeViewportOptions {
  readonly maxDpr?: number;
  readonly logViewport?: boolean;
  readonly tt?: DouyinGlobal;
}

/** Reads Douyin system info + capsule rect and computes the playable viewport & DPR. */
export function getDouyinGameViewport(
  designWidth: number,
  designHeight: number,
  options: DouyinViewportOptions = {},
): GameViewport & { readonly dpr: number } {
  const tt = getDouyinGlobal(options.tt);
  const sys = typeof tt?.getSystemInfoSync === 'function' ? tt.getSystemInfoSync() : {};
  const screenWidth = sys.windowWidth || sys.screenWidth || 375;
  const screenHeight = sys.windowHeight || sys.screenHeight || 667;
  const dpr = Math.min(sys.pixelRatio || 2, options.maxDpr ?? 2);

  let menuButton: RectLike | null = null;
  try {
    if (typeof tt?.getMenuButtonBoundingClientRect === 'function') {
      menuButton = tt.getMenuButtonBoundingClientRect();
    }
  } catch {
    menuButton = null;
  }

  const viewport = computeGameViewport(
    screenWidth,
    screenHeight,
    sys.safeArea,
    menuButton,
    designWidth,
    designHeight,
    options,
  );

  if (options.logViewport !== false) {
    console.info(
      '[viewport]',
      JSON.stringify({ screenWidth, screenHeight, safeArea: sys.safeArea, menuButton, viewport }),
    );
  }
  return { ...viewport, dpr };
}

export interface DouyinTouchHandlers {
  readonly onDown: (x: number, y: number) => void;
  readonly onMove: (x: number, y: number) => void;
  readonly onUp: (x: number, y: number) => void;
}

/** Binds `tt.onTouch*` events and maps coordinates into the logical stage space. */
export function bindDouyinTouchEvents(
  stageWidth: number,
  stageHeight: number,
  viewport: GameViewport,
  handlers: DouyinTouchHandlers,
  explicitTt?: DouyinGlobal,
): void {
  const tt = getDouyinGlobal(explicitTt);
  if (!tt || typeof tt.createCanvas !== 'function') return;

  tt.onTouchStart?.((res) => {
    const t = res?.touches?.[0] || res?.changedTouches?.[0];
    if (!t) return;
    const p = mapViewportPoint(t.clientX, t.clientY, viewport, stageWidth, stageHeight);
    handlers.onDown(p.x, p.y);
  });

  tt.onTouchMove?.((res) => {
    const t = res?.touches?.[0] || res?.changedTouches?.[0];
    if (!t) return;
    const p = mapViewportPoint(t.clientX, t.clientY, viewport, stageWidth, stageHeight);
    handlers.onMove(p.x, p.y);
  });

  tt.onTouchEnd?.((res) => {
    const t = res?.changedTouches?.[0] || res?.touches?.[0];
    const p = t ? mapViewportPoint(t.clientX, t.clientY, viewport, stageWidth, stageHeight) : { x: 0, y: 0 };
    handlers.onUp(p.x, p.y);
  });

  tt.onTouchCancel?.(() => {
    handlers.onUp(0, 0);
  });
}
