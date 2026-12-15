import { ImageSource, Rectangle, Texture } from 'pixi.js';
import type { PixelStage } from './stage';

export interface SpriteClipSpec {
  readonly cols: readonly number[];
  readonly fps: number;
}

export interface IndexedSpriteEntrySpec<TAnim extends string = string> {
  readonly id: string | number;
  readonly y: number;
  readonly cellW: number;
  readonly cellH: number;
  readonly footX?: number;
  readonly bodyH?: number;
  readonly sourcePalette: readonly string[];
  readonly anims: Readonly<Record<TAnim, SpriteClipSpec>>;
}

export interface SpriteClip {
  readonly frames: readonly Texture[];
  readonly fps: number;
  readonly footX: number;
  readonly cellW: number;
  readonly cellH: number;
  readonly bodyH: number;
}

export interface PaletteRemapRule {
  /** Replacement hex colours aligned by index with `entry.sourcePalette`. */
  readonly targetPalette?: readonly string[];
  /** Palette indices treated as emissive (`roleIdx -> alphaMultiplier`, e.g. `{ 7: 0.4, 8: 1, 9: 1 }`). */
  readonly emissiveAlphaByIndex?: Readonly<Record<number, number>>;
}

export interface IndexedAtlasBank<TVariant extends string, TAnim extends string> {
  readonly ready: Promise<void>;
  getClip(variant: TVariant, id: string | number, anim: TAnim): SpriteClip | null;
  getEmissiveClip(variant: TVariant, id: string | number, anim: TAnim): SpriteClip | null;
  destroy(): void;
}

export interface LoadIndexedSpriteAtlasOptions<TVariant extends string, TAnim extends string> {
  readonly stage: PixelStage<string>;
  readonly imageUrl: string;
  readonly entries: readonly IndexedSpriteEntrySpec<TAnim>[];
  readonly variants: readonly TVariant[];
  readonly remapFor: (variant: TVariant, entry: IndexedSpriteEntrySpec<TAnim>) => PaletteRemapRule;
  readonly fractionalMode?: 'linear' | 'nearest';
}

function parseHexRgb(hex: string): number {
  return parseInt(hex.startsWith('#') ? hex.slice(1) : hex, 16);
}

function buildVariantCanvases<TAnim extends string>(
  img: HTMLImageElement,
  entries: readonly IndexedSpriteEntrySpec<TAnim>[],
  resolveRule: (entry: IndexedSpriteEntrySpec<TAnim>) => PaletteRemapRule,
): { readonly base: HTMLCanvasElement; readonly emissive: HTMLCanvasElement } | null {
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  const base = document.createElement('canvas');
  base.width = width;
  base.height = height;
  const ctx = base.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0);
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const mask = ctx.createImageData(width, height);
  const stride = width * 4;

  for (const entry of entries) {
    const rule = resolveRule(entry);
    const swap = new Map<number, { readonly rgb: number; readonly emissiveAlpha: number }>();
    entry.sourcePalette.forEach((hex, idx) => {
      const srcRgb = parseHexRgb(hex);
      const dstHex = rule.targetPalette?.[idx] ?? hex;
      swap.set(srcRgb, {
        rgb: parseHexRgb(dstHex),
        emissiveAlpha: rule.emissiveAlphaByIndex?.[idx] ?? 0,
      });
    });

    const yEnd = Math.min(height, entry.y + entry.cellH);
    for (let y = entry.y; y < yEnd; y++) {
      for (let x = 0, idx = y * stride; x < width; x++, idx += 4) {
        const alpha = data[idx + 3]!;
        if (!alpha) continue;
        const key = (data[idx]! << 16) | (data[idx + 1]! << 8) | data[idx + 2]!;
        const mapped = swap.get(key);
        if (!mapped) continue;
        data[idx] = (mapped.rgb >> 16) & 255;
        data[idx + 1] = (mapped.rgb >> 8) & 255;
        data[idx + 2] = mapped.rgb & 255;
        if (mapped.emissiveAlpha > 0) {
          mask.data[idx] = data[idx]!;
          mask.data[idx + 1] = data[idx + 1]!;
          mask.data[idx + 2] = data[idx + 2]!;
          mask.data[idx + 3] = Math.round(alpha * mapped.emissiveAlpha);
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const emissive = document.createElement('canvas');
  emissive.width = width;
  emissive.height = height;
  emissive.getContext('2d')?.putImageData(mask, 0, 0);
  return { base, emissive };
}

/**
 * Loads one palette-snapped sprite sheet once and derives recoloured team/skin variants plus
 * isolated emissive-accent texture planes automatically.
 */
export function loadIndexedSpriteAtlas<TVariant extends string, TAnim extends string>(
  options: LoadIndexedSpriteAtlasOptions<TVariant, TAnim>,
): IndexedAtlasBank<TVariant, TAnim> {
  let disposed = false;
  const clipsByVariant = new Map<TVariant, Map<string | number, Record<TAnim, SpriteClip>>>();
  const emissiveByVariant = new Map<TVariant, Map<string | number, Record<TAnim, SpriteClip>>>();
  const ownedSources: ImageSource[] = [];
  const ownedTextures: Texture[] = [];

  for (const variant of options.variants) {
    clipsByVariant.set(variant, new Map());
    emissiveByVariant.set(variant, new Map());
  }

  const ready = new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (disposed) {
        resolve();
        return;
      }
      const register = (resource: HTMLImageElement | HTMLCanvasElement): ImageSource => {
        const source = new ImageSource({ resource });
        options.stage.trackPixelSource(source, options.fractionalMode ?? 'nearest');
        ownedSources.push(source);
        return source;
      };

      const populate = (
        targetMap: Map<string | number, Record<TAnim, SpriteClip>>,
        source: ImageSource,
      ): void => {
        for (const entry of options.entries) {
          const frameCache = new Map<number, Texture>();
          const frameAt = (col: number): Texture => {
            const hit = frameCache.get(col);
            if (hit) return hit;
            const tex = new Texture({
              source,
              frame: new Rectangle(col * entry.cellW, entry.y, entry.cellW, entry.cellH),
            });
            frameCache.set(col, tex);
            ownedTextures.push(tex);
            return tex;
          };

          const animClips = {} as Record<TAnim, SpriteClip>;
          for (const animName of Object.keys(entry.anims) as TAnim[]) {
            const spec = entry.anims[animName];
            animClips[animName] = {
              frames: spec.cols.map(frameAt),
              fps: spec.fps,
              footX: entry.footX ?? Math.floor(entry.cellW / 2),
              cellW: entry.cellW,
              cellH: entry.cellH,
              bodyH: entry.bodyH ?? entry.cellH,
            };
          }
          targetMap.set(entry.id, animClips);
        }
      };

      for (const variant of options.variants) {
        const built = buildVariantCanvases(img, options.entries, (entry) => options.remapFor(variant, entry));
        const baseSource = register(built ? built.base : img);
        populate(clipsByVariant.get(variant)!, baseSource);
        if (built) {
          const glowSource = register(built.emissive);
          populate(emissiveByVariant.get(variant)!, glowSource);
        }
      }
      resolve();
    };
    img.onerror = () => resolve();
    img.src = options.imageUrl;
  });

  return {
    ready,
    getClip(variant, id, anim) {
      return clipsByVariant.get(variant)?.get(id)?.[anim] ?? null;
    },
    getEmissiveClip(variant, id, anim) {
      return emissiveByVariant.get(variant)?.get(id)?.[anim] ?? null;
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      for (const tex of ownedTextures) tex.destroy(false);
      for (const src of ownedSources) src.destroy();
      clipsByVariant.clear();
      emissiveByVariant.clear();
    },
  };
}
