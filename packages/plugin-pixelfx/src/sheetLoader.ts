import { ImageSource, Rectangle, Texture } from 'pixi.js';
import type { PixelStage } from '@game-kit/plugin-pixel-stage';
import type { DualPlaneSheetManifest, PixelfxActTiming } from './types';

export interface DualPlaneSpriteClip {
  readonly manifest: DualPlaneSheetManifest;
  readonly colorFrames: readonly Texture[];
  readonly lightFrames: readonly Texture[];
  readonly fps: number;
  readonly loop: boolean;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly pivotX: number;
  readonly pivotY: number;
  readonly act: PixelfxActTiming | null;
  readonly ready: Promise<void>;
  destroy(): void;
}

export interface LoadDualPlanePixelfxSheetOptions {
  readonly stage: PixelStage<string>;
  readonly manifest: DualPlaneSheetManifest;
  /** Resolved URL for `<slug>.color.png`. */
  readonly colorUrl: string;
  /** Resolved URL for `<slug>.light.png` (required when `manifest.hasLight` is true and glow is desired). */
  readonly lightUrl?: string | null;
  readonly fractionalMode?: 'linear' | 'nearest';
}

function loadHtmlImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function sliceGridTextures(
  stage: PixelStage<string>,
  img: HTMLImageElement,
  manifest: DualPlaneSheetManifest,
  fractionalMode: 'linear' | 'nearest',
  ownedSources: ImageSource[],
  ownedTextures: Texture[],
): Texture[] {
  const source = new ImageSource({ resource: img });
  stage.trackPixelSource(source, fractionalMode);
  ownedSources.push(source);

  const [w, h] = manifest.frameSize;
  const cols = Math.max(1, manifest.columns);
  const out: Texture[] = [];
  for (let i = 0; i < manifest.frameCount; i += 1) {
    const x = (i % cols) * w;
    const y = Math.floor(i / cols) * h;
    const tex = new Texture({
      source,
      frame: new Rectangle(x, y, w, h),
    });
    ownedTextures.push(tex);
    out.push(tex);
  }
  return out;
}

/**
 * Loads an offline-exported dual-plane pixelfx sprite sheet (`color.png` + optional `light.png`)
 * into crisp nearest-neighbor PixiJS v8 textures tracked by `PixelStage`.
 */
export function loadDualPlanePixelfxSheet(
  options: LoadDualPlanePixelfxSheetOptions,
): DualPlaneSpriteClip {
  const { stage, manifest, colorUrl, lightUrl } = options;
  const fractionalMode = options.fractionalMode ?? 'nearest';
  let disposed = false;

  const ownedSources: ImageSource[] = [];
  const ownedTextures: Texture[] = [];
  const colorFrames: Texture[] = [];
  const lightFrames: Texture[] = [];

  const ready = (async () => {
    const [colorImg, lightImg] = await Promise.all([
      loadHtmlImage(colorUrl),
      manifest.hasLight && lightUrl ? loadHtmlImage(lightUrl) : Promise.resolve(null),
    ]);
    if (disposed) return;

    if (colorImg) {
      colorFrames.push(
        ...sliceGridTextures(stage, colorImg, manifest, fractionalMode, ownedSources, ownedTextures),
      );
    }
    if (lightImg) {
      lightFrames.push(
        ...sliceGridTextures(stage, lightImg, manifest, fractionalMode, ownedSources, ownedTextures),
      );
    }
  })();

  return {
    manifest,
    colorFrames,
    lightFrames,
    fps: manifest.fps,
    loop: manifest.loop,
    frameWidth: manifest.frameSize[0],
    frameHeight: manifest.frameSize[1],
    pivotX: manifest.pivot[0],
    pivotY: manifest.pivot[1],
    act: manifest.act,
    ready,
    destroy() {
      if (disposed) return;
      disposed = true;
      for (const tex of ownedTextures) tex.destroy(false);
      for (const src of ownedSources) src.destroy();
      ownedTextures.length = 0;
      ownedSources.length = 0;
      colorFrames.length = 0;
      lightFrames.length = 0;
    },
  };
}
