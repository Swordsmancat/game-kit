import { BlurFilter, Container } from 'pixi.js';
import type { PixelStage } from './stage';
import type { StageLayout } from './viewport';

export type EmissivePixelPredicate = (r: number, g: number, b: number, a: number) => boolean;

/** Default HD-pixel emissive rule: keep bright saturated pixels or hot near-white cores. */
export const defaultEmissivePredicate: EmissivePixelPredicate = (r, g, b) => {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const v = max / 255;
  const s = max === 0 ? 0 : (max - min) / max;
  return (s > 0.5 && v > 0.64) || (v > 0.94 && s > 0.14);
};

export function createEmissiveCanvas(
  src: CanvasImageSource,
  w: number,
  h: number,
  predicate: EmissivePixelPredicate = defaultEmissivePredicate,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.drawImage(src, 0, 0);
  const data = ctx.getImageData(0, 0, w, h);
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] ?? 0;
    if (a === 0) continue;
    if (!predicate(d[i]!, d[i + 1]!, d[i + 2]!, a)) {
      d[i + 3] = 0;
    }
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}

/** Measures the non-transparent pixel bounding box of a loaded image for exact ground-foot anchoring. */
export function opaqueBounds(img: HTMLImageElement): {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
} {
  const c = document.createElement('canvas');
  c.width = Math.max(1, img.naturalWidth || img.width);
  c.height = Math.max(1, img.naturalHeight || img.height);
  const ctx = c.getContext('2d');
  if (!ctx) return { left: 0, right: c.width, top: 0, bottom: c.height };
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let left = c.width;
  let right = 0;
  let top = c.height;
  let bottom = 0;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if ((d[(y * c.width + x) * 4 + 3] ?? 0) > 0) {
        if (x < left) left = x;
        if (x + 1 > right) right = x + 1;
        if (y < top) top = y;
        if (y + 1 > bottom) bottom = y + 1;
      }
    }
  }
  if (right <= left || bottom <= top) {
    return { left: 0, right: c.width, top: 0, bottom: c.height };
  }
  return { left, right, top, bottom };
}

export interface EmissiveOverlayOptions<TLayer extends string = string> {
  readonly layerName?: TLayer;
  readonly blurStrength?: number;
  readonly blurQuality?: number;
  readonly bloomAlpha?: number;
}

export interface EmissiveOverlay {
  readonly glowRoot: Container;
  readonly bloomRoot: Container;
  destroy(): void;
}

/**
 * Mounts crisp emissive restoration (`glowRoot`) plus a soft additive bloom (`bloomRoot`) above
 * the multiply light map. Automatically disables expensive blur bloom on software WebGL renderers.
 */
export function createEmissiveOverlay<TLayer extends string>(
  stage: PixelStage<TLayer>,
  options: EmissiveOverlayOptions<TLayer> = {},
): EmissiveOverlay {
  const lighting = stage.getLayer((options.layerName ?? 'lighting') as TLayer);
  const glowRoot = new Container();
  glowRoot.sortableChildren = true;
  const bloomRoot = new Container();
  bloomRoot.sortableChildren = true;

  if (stage.isSoftwareRenderer) {
    bloomRoot.visible = false;
  } else {
    bloomRoot.filters = [
      new BlurFilter({
        strength: options.blurStrength ?? 6,
        quality: options.blurQuality ?? 2,
      }),
    ];
    bloomRoot.blendMode = 'add';
    bloomRoot.alpha = options.bloomAlpha ?? 0.85;
  }

  lighting.addChild(glowRoot, bloomRoot);

  const syncScale = (layout: StageLayout): void => {
    glowRoot.scale.set(layout.scale);
    bloomRoot.scale.set(layout.scale);
  };
  syncScale(stage.getLayout());
  const unsubResize = stage.onResize(syncScale);

  return {
    glowRoot,
    bloomRoot,
    destroy() {
      unsubResize();
      glowRoot.destroy({ children: true });
      bloomRoot.destroy({ children: true });
    },
  };
}
