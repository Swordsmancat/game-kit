import { Container, ImageSource, Sprite, Texture } from 'pixi.js';
import type { EmissiveOverlay, PixelStage } from '@game-kit/plugin-pixel-stage';
import type { StageLayout } from '@game-kit/plugin-pixel-stage/pure';
import {
  applyVisualBiblePalette,
  clearFrame,
  createActHitDispatcher,
  createFrame,
  createFx,
  extractActTiming,
  extractColorRgba,
  extractLightRgba,
  hasVisiblePixels,
} from './pure';
import type {
  ActHitDispatcher,
  ExtractVisualBibleRampOptions,
  PixelfxActTiming,
  PixelfxFeelBridge,
  PixelfxFrame,
  PixelfxInstance,
  PixelfxModule,
  PixelfxPlayOptions,
  VisualBibleLike,
} from './pure';

export interface PixelfxStageHostOptions<TLayer extends string = string> {
  /** Manual mode advances only when the owning fixed-step clock calls host.advance(). */
  readonly clock?: 'stage' | 'manual';
  /** Layer for front/primary color pixels (default: `'fx'`). */
  readonly colorLayer?: TLayer;
  /** Optional layer for behind-character color pixels when an effect defines `drawBack` (default: `'units'`). */
  readonly backLayer?: TLayer;
  /** Layer for additive light when `emissiveOverlay` is not provided (default: `'lighting'`). */
  readonly lightLayer?: TLayer;
  /** Optional `EmissiveOverlay` from `@game-kit/plugin-pixel-stage` for crisp glow + soft bloom above multiply lighting. */
  readonly emissiveOverlay?: EmissiveOverlay | null;
  /** Whether `colorLayer` is already in pixel space (scaled by `layout.scale`). Default: auto-inferred (`colorLayer === 'units' || colorLayer === 'floor' || colorLayer === 'groundMark' || colorLayer === 'backdrop'`). */
  readonly colorLayerIsPixelSpace?: boolean;
  /** Default visual bible for automatic palette unification when callers omit `options.palette`. */
  readonly visualBible?: VisualBibleLike | null;
  /** Default `visual-bible.json` ramp extraction rule. */
  readonly defaultRamp?: ExtractVisualBibleRampOptions;
  /** Optional bridge to `@game-kit/plugin-feel` (invoked on `actTiming.hits`). */
  readonly feel?: PixelfxFeelBridge | null;
  /** Maximum concurrent live procedural effects (default: 24). Oldest finished/active effect is recycled if exceeded. */
  readonly maxActive?: number;
  /** Default integer art-pixel scale for spawned effects (default: 1). */
  readonly defaultScale?: number;
}

export interface SpawnPixelfxOptions extends PixelfxPlayOptions {
  /** World/art X coordinate in `PixelStage` logical art pixels. */
  readonly x: number;
  /** World/art Y coordinate in `PixelStage` logical art pixels. */
  readonly y: number;
  /** Art-pixel multiplier (default: host `defaultScale` = 1). */
  readonly scale?: number;
  /** Optional `zIndex` when mounted on a sortable layer like `'units'`. */
  readonly zIndex?: number;
  /** Optional `zIndex` for the behind-character plane (default: `(zIndex ?? y) - 1`). */
  readonly backZIndex?: number;
  /** Override Visual Bible ramp extraction for this instance. */
  readonly ramp?: ExtractVisualBibleRampOptions;
  /** Trigger `feel.onHitstop` / `feel.onCameraPulse` on `actTiming.hits` (default: true). */
  readonly emitFeelHits?: boolean;
  /** Optional auto-stop timeout (seconds) for looping effects (`meta.loop: true`) so they cleanly fade out and never leak on screen. */
  readonly durationSec?: number;
  /** Optional completion callback when a one-shot ends or a stopped loop finishes fading out. */
  readonly onComplete?: () => void;
}

export interface LivePixelfxHandle {
  readonly id: number;
  readonly actTiming: PixelfxActTiming | null;
  setPosition(x: number, y: number, zIndex?: number): void;
  setScale(scale: number): void;
  stop(): void;
  isDone(): boolean;
  destroy(): void;
}

export interface PixelfxStageHost {
  /** Advance manual effects by elapsed simulation seconds. Skip paused and frozen steps. */
  advance(dtSec: number): void;
  readonly activeCount: number;
  play(mod: PixelfxModule, options: SpawnPixelfxOptions): LivePixelfxHandle;
  /** Plays any effect (including `meta.loop: true` modules) as a self-terminating one-shot with automatic `stop()` fade-out. */
  playOneShot(mod: PixelfxModule, options: SpawnPixelfxOptions): LivePixelfxHandle;
  setVisualBible(bible: VisualBibleLike | null, defaultRamp?: ExtractVisualBibleRampOptions): void;
  setFeelBridge(feel: PixelfxFeelBridge | null): void;
  clear(): void;
  destroy(): void;
}

interface PlaneSurface {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D | null;
  readonly imgData: ImageData | null;
  readonly source: ImageSource;
  readonly texture: Texture;
  readonly sprite: Sprite;
  readonly bloomSprite: Sprite | null;
}

function createPlaneSurface(
  stage: PixelStage<string>,
  w: number,
  h: number,
  ox: number,
  oy: number,
  additive: boolean,
  withBloom: boolean,
): PlaneSurface {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const imgData = ctx ? ctx.createImageData(w, h) : null;
  const source = new ImageSource({ resource: canvas });
  stage.trackPixelSource(source, 'nearest');
  const texture = new Texture({ source });

  const sprite = new Sprite(texture);
  sprite.pivot.set(ox, oy);
  if (additive) sprite.blendMode = 'add';

  let bloomSprite: Sprite | null = null;
  if (withBloom) {
    bloomSprite = new Sprite(texture);
    bloomSprite.pivot.set(ox, oy);
    bloomSprite.blendMode = 'add';
  }

  return { canvas, ctx, imgData, source, texture, sprite, bloomSprite };
}

function uploadSurface(surface: PlaneSurface, rgba: Uint8ClampedArray): void {
  if (!surface.ctx || !surface.imgData) return;
  surface.imgData.data.set(rgba);
  surface.ctx.putImageData(surface.imgData, 0, 0);
  surface.source.update();
}

function destroySurface(surface: PlaneSurface): void {
  surface.sprite.destroy();
  surface.bloomSprite?.destroy();
  surface.texture.destroy(false);
  surface.source.destroy();
}

interface ActiveLiveEffect {
  readonly id: number;
  readonly instance: PixelfxInstance;
  readonly frame: PixelfxFrame;
  readonly backFrame: PixelfxFrame | null;
  readonly frontSurface: PlaneSurface;
  readonly backSurface: PlaneSurface | null;
  readonly lightSurface: PlaneSurface;
  readonly rgbaScratch: Uint8ClampedArray;
  readonly lightScratch: Uint8ClampedArray;
  readonly actTiming: PixelfxActTiming | null;
  readonly hitDispatcher: ActHitDispatcher;
  readonly emitFeelHits: boolean;
  readonly lightK: number;
  readonly autoStopSec: number | null;
  readonly onComplete?: () => void;
  elapsedSec: number;
  stopRequested: boolean;
  x: number;
  y: number;
  scale: number;
  destroyed: boolean;
}

function inferPixelSpace(layerName: string): boolean {
  return (
    layerName === 'backdrop' ||
    layerName === 'floor' ||
    layerName === 'groundMark' ||
    layerName === 'units'
  );
}

/**
 * Mounts a per-effect local-frame procedural `pixelfx` renderer onto `@game-kit/plugin-pixel-stage`.
 *
 * Architectural guarantees:
 * - One-way presentation: consumes play commands, never mutates simulation state.
 * - True dual-plane rendering: `frame.color` draws crisp pixel sprites (`front` + optional `back`),
 *   while `frame.light` renders additively on `emissiveOverlay` (`glowRoot` + `bloomRoot`) above
 *   multiply lighting.
 * - Respects `stage.reducedMotion` (caps additive glow & suppresses hitstop/camera pulses) and
 *   `stage.isSoftwareRenderer` (skips blur bloom).
 */
export function createPixelfxStageHost<TLayer extends string = string>(
  stage: PixelStage<TLayer>,
  options: PixelfxStageHostOptions<TLayer> = {},
): PixelfxStageHost {
  const colorLayerName = (options.colorLayer ?? 'fx') as TLayer;
  const backLayerName = (options.backLayer ?? 'units') as TLayer;
  const lightLayerName = (options.lightLayer ?? 'lighting') as TLayer;
  const colorIsPixelSpace = options.colorLayerIsPixelSpace ?? inferPixelSpace(colorLayerName);
  const backIsPixelSpace = inferPixelSpace(backLayerName);
  const maxActive = Math.max(1, options.maxActive ?? 24);
  const defaultScale = options.defaultScale ?? 1;

  let visualBible: VisualBibleLike | null = options.visualBible ?? null;
  let defaultRamp: ExtractVisualBibleRampOptions | undefined = options.defaultRamp;
  let feel: PixelfxFeelBridge | null = options.feel ?? null;
  let nextId = 1;
  let disposed = false;

  const colorRoot = new Container();
  colorRoot.sortableChildren = true;
  stage.getLayer(colorLayerName).addChild(colorRoot);

  const backRoot = new Container();
  backRoot.sortableChildren = true;
  stage.getLayer(backLayerName).addChild(backRoot);

  const emissiveOverlay = options.emissiveOverlay ?? null;
  const ownedLightRoot = emissiveOverlay ? null : new Container();
  if (ownedLightRoot) {
    ownedLightRoot.sortableChildren = true;
    stage.getLayer(lightLayerName).addChild(ownedLightRoot);
  }
  const lightRoot = emissiveOverlay ? emissiveOverlay.glowRoot : ownedLightRoot!;
  const bloomRoot = emissiveOverlay && !stage.isSoftwareRenderer ? emissiveOverlay.bloomRoot : null;

  const syncScale = (layout: StageLayout): void => {
    if (!colorIsPixelSpace) colorRoot.scale.set(layout.scale);
    if (!backIsPixelSpace) backRoot.scale.set(layout.scale);
    if (ownedLightRoot) ownedLightRoot.scale.set(layout.scale);
  };
  syncScale(stage.getLayout());
  const unsubResize = stage.onResize(syncScale);

  const active = new Map<number, ActiveLiveEffect>();

  const destroyEntry = (entry: ActiveLiveEffect, notifyComplete: boolean): void => {
    if (entry.destroyed) return;
    entry.destroyed = true;
    active.delete(entry.id);
    destroySurface(entry.frontSurface);
    if (entry.backSurface) destroySurface(entry.backSurface);
    destroySurface(entry.lightSurface);
    if (notifyComplete) entry.onComplete?.();
  };

  const renderEntry = (entry: ActiveLiveEffect): void => {
    const lightGain = stage.reducedMotion ? entry.lightK * 0.55 : entry.lightK;

    clearFrame(entry.frame);
    if (entry.backSurface && entry.backFrame) {
      clearFrame(entry.backFrame);
      entry.instance.draw(entry.backFrame, 'back');
      extractColorRgba(entry.backFrame, entry.rgbaScratch);
      uploadSurface(entry.backSurface, entry.rgbaScratch);
      entry.backSurface.sprite.visible = hasVisiblePixels(entry.rgbaScratch);

      entry.instance.draw(entry.frame, 'front');
      // Combine back light + front light into the single additive light plane.
      for (let i = 0; i < entry.frame.light.length; i += 1) {
        const bl = entry.backFrame.light[i] ?? 0;
        if (bl === 0) continue;
        const fl = entry.frame.light[i] ?? 0;
        const r = Math.min(255, (fl & 255) + (bl & 255));
        const g = Math.min(255, ((fl >>> 8) & 255) + ((bl >>> 8) & 255));
        const b = Math.min(255, ((fl >>> 16) & 255) + ((bl >>> 16) & 255));
        entry.frame.light[i] = r | (g << 8) | (b << 16);
      }
    } else {
      entry.instance.draw(entry.frame);
    }

    extractColorRgba(entry.frame, entry.rgbaScratch);
    uploadSurface(entry.frontSurface, entry.rgbaScratch);
    entry.frontSurface.sprite.visible = hasVisiblePixels(entry.rgbaScratch);

    extractLightRgba(entry.frame, entry.lightScratch, lightGain);
    const hasLight = hasVisiblePixels(entry.lightScratch);
    entry.lightSurface.sprite.visible = hasLight;
    if (entry.lightSurface.bloomSprite) {
      entry.lightSurface.bloomSprite.visible = hasLight && !stage.isSoftwareRenderer;
    }
    if (hasLight) {
      uploadSurface(entry.lightSurface, entry.lightScratch);
    }
  };

  const update = (dtSec: number): void => {
    if (disposed || active.size === 0 || dtSec === 0) return;
    const finished: ActiveLiveEffect[] = [];

    for (const entry of active.values()) {
      entry.elapsedSec += dtSec;
      if (entry.autoStopSec !== null && !entry.stopRequested && entry.elapsedSec >= entry.autoStopSec) {
        entry.stopRequested = true;
        entry.instance.stop();
      }
      entry.instance.update(dtSec);

      if (entry.emitFeelHits && feel && !stage.reducedMotion) {
        const hits = entry.hitDispatcher.advanceTo(entry.instance.t);
        for (const hit of hits) {
          if (hit.freeze > 0) feel.onHitstop?.(Math.round(hit.freeze * 1000));
          feel.onCameraPulse?.(3, Math.min(1, Math.max(0.35, hit.freeze * 6)));
        }
      }

      // Guard against looping effects whose custom stop() fades out slowly or never sets done(): force-clean after grace window
      const forceTimeout = entry.autoStopSec !== null && entry.stopRequested && entry.elapsedSec >= entry.autoStopSec + 2.5;
      if (entry.instance.done() || forceTimeout) {
        finished.push(entry);
      } else {
        renderEntry(entry);
      }
    }

    for (const entry of finished) {
      destroyEntry(entry, true);
    }
  };
  const unsubTick = options.clock === 'manual' ? null : stage.onTick(update);

  const applyTransform = (entry: ActiveLiveEffect, zIndex?: number, backZIndex?: number): void => {
    const sx = entry.scale;
    entry.frontSurface.sprite.position.set(entry.x, entry.y);
    entry.frontSurface.sprite.scale.set(sx);
    entry.lightSurface.sprite.position.set(entry.x, entry.y);
    entry.lightSurface.sprite.scale.set(sx);
    if (entry.lightSurface.bloomSprite) {
      entry.lightSurface.bloomSprite.position.set(entry.x, entry.y);
      entry.lightSurface.bloomSprite.scale.set(sx);
    }
    if (zIndex !== undefined) {
      entry.frontSurface.sprite.zIndex = zIndex;
      entry.lightSurface.sprite.zIndex = zIndex;
    }
    if (entry.backSurface) {
      entry.backSurface.sprite.position.set(entry.x, entry.y);
      entry.backSurface.sprite.scale.set(sx);
      entry.backSurface.sprite.zIndex = backZIndex ?? (zIndex ?? entry.y) - 1;
    }
  };

  return {
    advance(dtSec) {
      if (unsubTick) throw new Error('Manual advancement requires clock: manual');
      if (!Number.isFinite(dtSec) || dtSec < 0) throw new RangeError('Expected non-negative finite seconds');
      update(dtSec);
    },
    get activeCount() {
      return active.size;
    },
    setVisualBible(nextBible, nextRamp) {
      visualBible = nextBible;
      if (nextRamp !== undefined) defaultRamp = nextRamp;
    },
    setFeelBridge(nextFeel) {
      feel = nextFeel;
    },
    play(mod, playOptions) {
      if (disposed) {
        return {
          id: -1,
          actTiming: null,
          setPosition() {},
          setScale() {},
          stop() {},
          isDone: () => true,
          destroy() {},
        };
      }

      // Recycle oldest effect if pool limit reached.
      if (active.size >= maxActive) {
        const oldest = active.values().next().value;
        if (oldest) destroyEntry(oldest, false);
      }

      const [w, h] = mod.meta.size;
      const [ox, oy] = mod.meta.origin;
      const {
        x,
        y,
        scale = defaultScale,
        zIndex,
        backZIndex,
        ramp,
        emitFeelHits = true,
        durationSec,
        onComplete,
        ...restOpts
      } = playOptions;

      const resolvedPlayOpts = applyVisualBiblePalette(
        {
          ...restOpts,
          x: ox,
          y: oy,
          actor: restOpts.actor !== undefined ? restOpts.actor : null,
        },
        visualBible,
        ramp ?? defaultRamp,
      );

      // Stateful effects (including heavy-landing) declare drawBack on the factory result.
      // Observe that single instance, without constructing a second seeded simulation.
      let hasBack = typeof mod.drawBack === 'function';
      const instance = createFx(mod.create ? {
        ...mod,
        create(opts: PixelfxPlayOptions) {
          const impl = mod.create!(opts);
          hasBack = typeof impl.drawBack === 'function';
          return impl;
        },
      } : mod, resolvedPlayOpts);
      const frame = createFrame(w, h);
      const backFrame = hasBack ? createFrame(w, h) : null;

      const frontSurface = createPlaneSurface(stage as PixelStage<string>, w, h, ox, oy, false, false);
      const backSurface = hasBack
        ? createPlaneSurface(stage as PixelStage<string>, w, h, ox, oy, false, false)
        : null;
      const lightSurface = createPlaneSurface(
        stage as PixelStage<string>,
        w,
        h,
        ox,
        oy,
        true,
        Boolean(bloomRoot),
      );

      colorRoot.addChild(frontSurface.sprite);
      if (backSurface) backRoot.addChild(backSurface.sprite);
      lightRoot.addChild(lightSurface.sprite);
      if (bloomRoot && lightSurface.bloomSprite) bloomRoot.addChild(lightSurface.bloomSprite);

      const timing = extractActTiming(mod);
      const id = nextId++;
      const autoStopSec =
        typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0
          ? durationSec
          : null;

      const entry: ActiveLiveEffect = {
        id,
        instance,
        frame,
        backFrame,
        frontSurface,
        backSurface,
        lightSurface,
        rgbaScratch: new Uint8ClampedArray(w * h * 4),
        lightScratch: new Uint8ClampedArray(w * h * 4),
        actTiming: timing,
        hitDispatcher: createActHitDispatcher(timing),
        emitFeelHits,
        lightK: Number(resolvedPlayOpts.light ?? 1),
        autoStopSec,
        onComplete,
        elapsedSec: 0,
        stopRequested: false,
        x,
        y,
        scale,
        destroyed: false,
      };

      applyTransform(entry, zIndex, backZIndex);
      active.set(id, entry);
      renderEntry(entry);

      return {
        id,
        actTiming: timing,
        setPosition(nx, ny, nz) {
          if (entry.destroyed) return;
          entry.x = nx;
          entry.y = ny;
          applyTransform(entry, nz);
        },
        setScale(nextScale) {
          if (entry.destroyed) return;
          entry.scale = nextScale;
          applyTransform(entry);
        },
        stop() {
          if (!entry.destroyed) {
            entry.stopRequested = true;
            entry.instance.stop();
          }
        },
        isDone() {
          return entry.destroyed || entry.instance.done();
        },
        destroy() {
          destroyEntry(entry, false);
        },
      };
    },
    playOneShot(mod, playOptions) {
      const metaDuration = typeof mod.meta.duration === 'number' && mod.meta.duration > 0 ? mod.meta.duration : 1.0;
      const resolvedDuration =
        playOptions.durationSec !== undefined
          ? playOptions.durationSec
          : mod.meta.loop
            ? metaDuration
            : undefined;
      return this.play(mod, { ...playOptions, durationSec: resolvedDuration });
    },
    clear() {
      for (const entry of Array.from(active.values())) {
        destroyEntry(entry, false);
      }
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      unsubTick?.();
      unsubResize();
      for (const entry of Array.from(active.values())) {
        destroyEntry(entry, false);
      }
      colorRoot.destroy({ children: true });
      backRoot.destroy({ children: true });
      ownedLightRoot?.destroy({ children: true });
    },
  };
}
