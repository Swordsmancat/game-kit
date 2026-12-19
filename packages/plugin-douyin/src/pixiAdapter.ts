import type { Adapter } from 'pixi.js';
import { DouyinRenderingContextStub, patchCanvasElement } from './runtime';
import { getDouyinGlobal, type DouyinGlobal } from './ttTypes';

export interface DouyinPixiAdapterOptions {
  /** Custom userAgent reported to PixiJS v8 (default `'DouyinMiniGame'`). */
  readonly userAgent?: string;
  /** Explicit `tt` global for testing/DI. */
  readonly tt?: DouyinGlobal;
  /** Explicit global object (defaults to `globalThis`). */
  readonly targetGlobal?: Record<string, unknown>;
}

/**
 * Creates a PixiJS v8 `Adapter` (`DOMAdapter.set(adapter)`) backed by Douyin's
 * native `tt.createCanvas()` and `tt.createImage()`, avoiding browser DOM dependencies.
 */
export function createDouyinPixiV8Adapter(options: DouyinPixiAdapterOptions = {}): Adapter {
  const tt = getDouyinGlobal(options.tt);
  const g: Record<string, unknown> = options.targetGlobal ?? globalThis;
  const userAgent = options.userAgent ?? 'DouyinMiniGame';

  const adapter = {
    createCanvas(width?: number, height?: number) {
      if (!tt || typeof tt.createCanvas !== 'function') {
        throw new Error('tt.createCanvas is not available in current runtime');
      }
      const canvas = tt.createCanvas();
      if (typeof width === 'number') canvas['width'] = width;
      if (typeof height === 'number') canvas['height'] = height;
      return patchCanvasElement(canvas, width ?? 256, height ?? 256);
    },
    createImage() {
      if (!tt || typeof tt.createImage !== 'function') {
        throw new Error('tt.createImage is not available in current runtime');
      }
      return tt.createImage();
    },
    getCanvasRenderingContext2D() {
      return g['CanvasRenderingContext2D'] || DouyinRenderingContextStub;
    },
    getWebGLRenderingContext() {
      return g['WebGLRenderingContext'] || DouyinRenderingContextStub;
    },
    getNavigator() {
      const nav = g['navigator'];
      if (nav && typeof nav === 'object' && 'userAgent' in nav) {
        const existing = nav as { userAgent?: unknown; gpu?: unknown };
        return {
          userAgent: typeof existing.userAgent === 'string' ? existing.userAgent : userAgent,
          gpu: (existing.gpu ?? null) as GPU | null,
        };
      }
      return { userAgent, gpu: null };
    },
    getBaseUrl() {
      return '';
    },
    getFontFaceSet() {
      return null;
    },
    fetch() {
      return Promise.reject(new Error('fetch is not available in Douyin mini game'));
    },
    parseXML() {
      throw new Error('parseXML is not available in Douyin mini game');
    },
  };

  // Structural match to PixiJS v8 Adapter; native tt canvas/image objects are duck-typed.
  const pixiAdapter = adapter as unknown as Adapter;
  return pixiAdapter;
}

/** Convenience installer: `installDouyinPixiV8Adapter(DOMAdapter)` in `main-douyin.ts`. */
export function installDouyinPixiV8Adapter(
  domAdapter: { set(adapter: Adapter): void },
  options: DouyinPixiAdapterOptions = {},
): Adapter {
  const adapter = createDouyinPixiV8Adapter(options);
  domAdapter.set(adapter);
  return adapter;
}
