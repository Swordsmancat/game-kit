import { Application, Container, Graphics, TextureStyle, type TextureSource } from 'pixi.js';
import {
  DEFAULT_HD_PIXEL_LAYERS,
  isPixelLayerSpec,
  type DefaultStageLayerName,
  type StageLayerSpec,
} from './layers';
import {
  computeStageLayout,
  resolveViewportConfig,
  type StageLayout,
  type StageMode,
  type StageViewportConfig,
} from './viewport';

export interface PixelStageOptions<TLayer extends string = DefaultStageLayerName> {
  readonly host: HTMLElement;
  readonly mode?: StageMode;
  readonly viewport?: Partial<StageViewportConfig>;
  readonly layers?: readonly StageLayerSpec<TLayer>[];
  readonly backgroundColor?: number;
  /** Canvas background alpha (`0` for transparent desktop-companion skies; default `1`). */
  readonly backgroundAlpha?: number;
  readonly maxDevicePixelRatio?: number;
  readonly reducedMotion?: boolean;
  /** Default scale mode for `trackPixelSource` under non-integer zoom (`'linear'` by default; use `'nearest'` for crisp HD-Pixel resizing). */
  readonly defaultFractionalScaleMode?: 'linear' | 'nearest';
  readonly testId?: string;
  /** Keep WebGL drawing buffer between frames (needed for synchronous canvas pixel reads / E2E visual guards). Default: `false`. */
  readonly preserveDrawingBuffer?: boolean;
}

export type StageTickHandler = (dtSec: number, elapsedSec: number, layout: StageLayout) => void;

export interface PixelStage<TLayer extends string = DefaultStageLayerName> {
  readonly app: Application;
  readonly canvas: HTMLCanvasElement;
  readonly isSoftwareRenderer: boolean;
  readonly reducedMotion: boolean;
  readonly viewport: StageViewportConfig;
  getMode(): StageMode;
  setMode(mode: StageMode): void;
  getLayout(): StageLayout;
  getLayer(name: TLayer): Container;
  /** Shifts all stage layers temporarily (e.g. camera shake) while keeping the viewport mask fixed. */
  setCameraOffset(dx: number, dy: number): void;
  setReducedMotion(reduced: boolean): void;
  /** Whole scales are always crisp `nearest`; fine sprites can opt out of fractional smoothing with `'nearest'`. */
  trackPixelSource(source: TextureSource, fractionalMode?: 'linear' | 'nearest'): void;
  onResize(listener: (layout: StageLayout) => void): () => void;
  onTick(handler: StageTickHandler): () => void;
  destroy(): void;
}

function detectSoftwareRenderer(app: Application): boolean {
  try {
    const renderer = app.renderer as unknown as {
      gl?: WebGLRenderingContext | WebGL2RenderingContext;
      context?: { gl?: WebGLRenderingContext | WebGL2RenderingContext };
    };
    const gl = renderer.gl ?? renderer.context?.gl;
    if (!gl) return true;
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const raw = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '')
      : String(gl.getParameter(gl.RENDERER) ?? '');
    return /SwiftShader|llvmpipe|Software|Basic Render Driver/i.test(raw);
  } catch {
    return false;
  }
}

export async function createPixelStage<TLayer extends string = DefaultStageLayerName>(
  options: PixelStageOptions<TLayer>,
): Promise<PixelStage<TLayer>> {
  TextureStyle.defaultOptions.scaleMode = 'nearest';

  const { host } = options;
  const viewport = resolveViewportConfig(options.viewport);
  const layers = (options.layers ?? DEFAULT_HD_PIXEL_LAYERS) as readonly StageLayerSpec<TLayer>[];
  let mode: StageMode = options.mode ?? 'fullscreen';
  let reducedMotion =
    options.reducedMotion ??
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false);

  const app = new Application();
  const initialW = Math.max(1, host.clientWidth || window.innerWidth || 1280);
  const initialH = Math.max(1, host.clientHeight || window.innerHeight || 720);

  const bgAlpha = options.backgroundAlpha ?? 1;
  await app.init({
    preference: 'webgl',
    antialias: false,
    background: options.backgroundColor ?? 0x090c12,
    backgroundAlpha: bgAlpha,
    width: initialW,
    height: initialH,
    resolution: Math.min(window.devicePixelRatio || 1, options.maxDevicePixelRatio ?? 2),
    autoDensity: true,
    resizeTo: host,
    preserveDrawingBuffer: options.preserveDrawingBuffer ?? false,
  });

  if (options.testId) app.canvas.dataset.testid = options.testId;
  app.canvas.style.display = 'block';
  app.canvas.style.width = '100%';
  app.canvas.style.height = '100%';
  if (bgAlpha < 1) app.canvas.style.background = 'transparent';
  app.canvas.style.imageRendering = 'pixelated';
  host.appendChild(app.canvas);

  const isSoftwareRenderer = detectSoftwareRenderer(app);
  const layerMap = new Map<TLayer, { readonly spec: StageLayerSpec<TLayer>; readonly container: Container }>();
  const stageMask = new Graphics();
  app.stage.addChild(stageMask);

  for (const spec of layers) {
    const container = new Container();
    container.label = spec.name;
    if (spec.sortable) container.sortableChildren = true;
    layerMap.set(spec.name, { spec, container });
    app.stage.addChild(container);
  }

  let layout = computeStageLayout(initialW, initialH, mode, viewport);
  let camOffsetX = 0;
  let camOffsetY = 0;
  const resizeListeners = new Set<(next: StageLayout) => void>();
  const tickHandlers = new Set<StageTickHandler>();
  const pixelSources = new Map<TextureSource, 'linear' | 'nearest'>();
  const forgetSource = (source: TextureSource): void => { pixelSources.delete(source); };

  const syncLayerPositions = (): void => {
    for (const { container } of layerMap.values()) {
      container.position.set(layout.offsetX + camOffsetX, layout.offsetY + camOffsetY);
    }
  };

  const applyLayout = (width: number, height: number): void => {
    const rw = Math.max(1, Math.round(width));
    const rh = Math.max(1, Math.round(height));
    // Explicitly synchronize Pixi's WebGL backing buffer with host CSS size so dynamic container
    // resizes (without window.resize, e.g. desktop companion scaling) never stretch or blur pixels.
    if (Math.round(app.screen.width) !== rw || Math.round(app.screen.height) !== rh) {
      app.renderer.resize(rw, rh);
    }
    layout = computeStageLayout(rw, rh, mode, viewport);
    // The framebuffer already clips full-bleed stages. Only stencil the letterbox bars.
    const clip = layout.displayWidth !== rw || layout.displayHeight !== rh;
    stageMask.clear();
    if (clip) stageMask.rect(layout.offsetX, layout.offsetY, layout.displayWidth, layout.displayHeight).fill(0xffffff);

    for (const { spec, container } of layerMap.values()) {
      container.mask = clip ? stageMask : null;
      container.scale.set(isPixelLayerSpec(spec) ? layout.scale : 1);
    }
    syncLayerPositions();

    for (const [source, fractionalMode] of pixelSources) {
      source.scaleMode = layout.pixelExact ? 'nearest' : fractionalMode;
    }

    for (const listener of resizeListeners) {
      listener(layout);
    }
  };

  applyLayout(initialW, initialH);

  const onWindowResize = (): void => {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (width > 0 && height > 0) {
      applyLayout(width, height);
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', onWindowResize);
  }

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      const width = entry ? entry.contentRect.width : host.clientWidth;
      const height = entry ? entry.contentRect.height : host.clientHeight;
      if (width > 0 && height > 0) {
        applyLayout(width, height);
      }
    });
    resizeObserver.observe(host);
  }

  let elapsedSec = 0;
  let destroyed = false;
  const onFrame = (ticker: { deltaMS: number }): void => {
    if (destroyed) return;
    const dtSec = Math.min(0.05, Math.max(0, ticker.deltaMS / 1000));
    elapsedSec += dtSec;
    for (const handler of tickHandlers) {
      handler(dtSec, elapsedSec, layout);
    }
  };
  app.ticker.add(onFrame);

  return {
    app,
    canvas: app.canvas,
    isSoftwareRenderer,
    viewport,
    get reducedMotion() {
      return reducedMotion;
    },
    setReducedMotion(reduced) {
      reducedMotion = reduced;
    },
    getMode: () => mode,
    setMode(nextMode) {
      if (mode === nextMode) return;
      mode = nextMode;
      applyLayout(host.clientWidth || layout.containerWidth, host.clientHeight || layout.containerHeight);
    },
    getLayout: () => layout,
    getLayer(name) {
      const found = layerMap.get(name);
      if (!found) throw new Error(`Missing stage layer "${name}"`);
      return found.container;
    },
    setCameraOffset(dx, dy) {
      if (camOffsetX === dx && camOffsetY === dy) return;
      camOffsetX = dx;
      camOffsetY = dy;
      syncLayerPositions();
    },
    trackPixelSource(source, fractionalMode = options.defaultFractionalScaleMode ?? 'linear') {
      if (destroyed || source.destroyed) return;
      if (!pixelSources.has(source)) source.once('destroy', forgetSource);
      pixelSources.set(source, fractionalMode);
      source.scaleMode = layout.pixelExact ? 'nearest' : fractionalMode;
    },
    onResize(listener) {
      resizeListeners.add(listener);
      return () => {
        resizeListeners.delete(listener);
      };
    },
    onTick(handler) {
      tickHandlers.add(handler);
      return () => {
        tickHandlers.delete(handler);
      };
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', onWindowResize);
      }
      resizeObserver?.disconnect();
      resizeListeners.clear();
      tickHandlers.clear();
      for (const source of pixelSources.keys()) source.off('destroy', forgetSource);
      pixelSources.clear();
      app.ticker.remove(onFrame);
      app.destroy({ removeView: true }, { children: true, texture: true, textureSource: true });
    },
  };
}
