import { Container, Sprite, type Texture } from 'pixi.js';
import type { PixelStage } from './stage';

export interface ReflectionPassOptions<TLayer extends string = string> {
  readonly layerName?: TLayer;
  readonly alpha?: number;
  readonly tint?: number;
  readonly squashY?: number;
}

export interface ReflectionItem {
  readonly id: string;
  readonly texture: Texture;
  readonly x: number;
  readonly footY: number;
  readonly scaleX?: number;
  readonly scaleY?: number;
}

export interface ReflectionPass {
  sync(items: readonly ReflectionItem[]): void;
  clear(): void;
  destroy(): void;
}

/**
 * Lightweight shader-free horizontal reflection pass realizing the pre-reserved `reflection` layer.
 * Renders vertically inverted low-alpha silhouettes beneath grounded entities at full frame rate.
 */
export function createReflectionPass<TLayer extends string>(
  stage: PixelStage<TLayer>,
  options: ReflectionPassOptions<TLayer> = {},
): ReflectionPass {
  const layer = stage.getLayer((options.layerName ?? 'reflection') as TLayer);
  const root = new Container();
  layer.addChild(root);

  const alpha = Math.max(0.05, Math.min(0.6, options.alpha ?? 0.24));
  const tint = options.tint ?? 0x9bb3cc;
  const squashY = Math.max(0.25, Math.min(1, options.squashY ?? 0.65));
  const pool = new Map<string, Sprite>();

  return {
    sync(items) {
      const layout = stage.getLayout();
      const sc = layout.scale;
      const activeIds = new Set<string>();
      for (const item of items) {
        activeIds.add(item.id);
        let sp = pool.get(item.id);
        if (!sp) {
          sp = new Sprite(item.texture);
          sp.anchor.set(0.5, 1);
          sp.alpha = alpha;
          sp.tint = tint;
          root.addChild(sp);
          pool.set(item.id, sp);
        } else if (sp.texture !== item.texture) {
          sp.texture = item.texture;
        }
        sp.position.set(item.x * sc, item.footY * sc);
        sp.scale.set((item.scaleX ?? 1) * sc, -Math.abs(item.scaleY ?? 1) * squashY * sc);
      }
      for (const [id, sp] of pool) {
        if (!activeIds.has(id)) {
          sp.destroy();
          pool.delete(id);
        }
      }
    },
    clear() {
      for (const sp of pool.values()) sp.destroy();
      pool.clear();
    },
    destroy() {
      for (const sp of pool.values()) sp.destroy();
      pool.clear();
      root.destroy({ children: true });
    },
  };
}
