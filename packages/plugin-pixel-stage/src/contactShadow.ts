import { Graphics } from 'pixi.js';
import { computeContactShadow, type ContactShadowOptions } from './juiceModel';
import type { PixelStage } from './stage';

export interface ContactShadowEntry {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly altitude?: number;
  readonly radiusX: number;
  readonly radiusY?: number;
}

export interface ContactShadowLayerOptions<TLayer extends string = string> {
  readonly color?: number;
  readonly baseAlpha?: number;
  readonly lightDirectionDeg?: number;
  readonly layerName?: TLayer;
}

export interface ContactShadowLayer {
  draw(entries: readonly ContactShadowEntry[]): void;
  clear(): void;
  destroy(): void;
}

/**
 * Single-batch contact shadow renderer on `groundMark` layer (eliminates floating-sticker look).
 * Zero shaders, zero per-frame allocations, software-renderer safe.
 */
export function createContactShadowLayer<TLayer extends string>(
  stage: PixelStage<TLayer>,
  options: ContactShadowLayerOptions<TLayer> = {},
): ContactShadowLayer {
  const layer = stage.getLayer((options.layerName ?? 'groundMark') as TLayer);
  const gfx = new Graphics();
  layer.addChild(gfx);
  const color = options.color ?? 0x05080f;
  const baseAlpha = options.baseAlpha ?? 0.38;
  const lightDirectionDeg = options.lightDirectionDeg ?? 315;

  return {
    draw(entries) {
      gfx.clear();
      for (const entry of entries) {
        const opts: ContactShadowOptions = {
          baseRadiusX: entry.radiusX,
          baseRadiusY: entry.radiusY,
          baseAlpha,
          lightDirectionDeg,
        };
        const tr = computeContactShadow(entry.x, entry.y, entry.altitude ?? 0, opts);
        gfx.ellipse(tr.x, tr.y, tr.radiusX, tr.radiusY).fill({ color, alpha: tr.alpha });
      }
    },
    clear() {
      gfx.clear();
    },
    destroy() {
      gfx.destroy();
    },
  };
}
