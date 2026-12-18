import { Graphics } from 'pixi.js';
import { createParticlePoolModel, type ActiveParticle, type ParticlePoolModel } from './juiceModel';
import type { PixelStage } from './stage';

export interface ParticleStagePoolOptions<TLayer extends string = string> {
  readonly capacity?: number;
  readonly layerName?: TLayer;
  readonly onFlyToArrive?: (particle: ActiveParticle) => void;
}

export interface ParticleStagePool {
  readonly model: ParticlePoolModel;
  spawnAmbient: ParticlePoolModel['spawnAmbient'];
  spawnBurst: ParticlePoolModel['spawnBurst'];
  spawnFlyTo: ParticlePoolModel['spawnFlyTo'];
  clear(): void;
  destroy(): void;
}

/**
 * Pooled single-Graphics 2D particle renderer (ambient dust, hit sparks, Bezier fly-to-HUD).
 * Automatically scales down pool capacity on software renderers for stable 60fps.
 */
export function createParticleStagePool<TLayer extends string>(
  stage: PixelStage<TLayer>,
  options: ParticleStagePoolOptions<TLayer> = {},
): ParticleStagePool {
  const requested = options.capacity ?? 128;
  const effectiveCapacity = stage.isSoftwareRenderer ? Math.min(48, requested) : requested;
  const model = createParticlePoolModel(effectiveCapacity);
  const layer = stage.getLayer((options.layerName ?? 'fx') as TLayer);
  const gfx = new Graphics();
  layer.addChild(gfx);

  const unsubTick = stage.onTick((dtSec) => {
    model.tick(dtSec, options.onFlyToArrive);
    gfx.clear();
    if (stage.reducedMotion && model.activeCount === 0) return;
    for (const p of model.slots) {
      if (!p.active) continue;
      if (stage.reducedMotion && p.mode === 'ambient') continue;
      const half = p.size * 0.5;
      gfx.rect(p.x - half, p.y - half, p.size, p.size).fill({ color: p.color, alpha: p.alpha });
    }
  });

  return {
    model,
    spawnAmbient: (...args) => model.spawnAmbient(...args),
    spawnBurst: (...args) => model.spawnBurst(...args),
    spawnFlyTo: (...args) => model.spawnFlyTo(...args),
    clear() {
      model.clear();
      gfx.clear();
    },
    destroy() {
      unsubTick();
      model.clear();
      gfx.destroy();
    },
  };
}
