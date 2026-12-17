import { Graphics } from 'pixi.js';
import type { PixelStage } from '@game-kit/plugin-pixel-stage';
import type { RealtimeStressState } from '../core/realtimeStress';

export interface StressStageRenderer {
  draw(state: RealtimeStressState): void;
  destroy(): void;
}

/**
 * Renders the 2D realtime stress scene onto `@game-kit/plugin-pixel-stage`'s `actors` layer
 * using a single reusable PixiJS `Graphics` batch (zero per-frame allocations).
 */
export function createStressStageRenderer(stage: PixelStage): StressStageRenderer {
  const layer = stage.getLayer('units');
  const gfx = new Graphics();
  layer.addChild(gfx);

  return {
    draw(state) {
      gfx.clear();
      gfx.rect(0, 0, state.width, state.height).fill(0x0b1220);

      for (const sp of state.sprites) {
        gfx.circle(sp.x, sp.y, sp.radius).fill(0x4ea8de);
      }

      for (const p of state.particles) {
        gfx.rect(p.x - 2, p.y - 2, 4, 4).fill(0xffd166);
      }

      gfx.circle(state.playerX, state.playerY, state.playerRadius).fill(0x80ffdb);
    },
    destroy() {
      gfx.destroy();
    },
  };
}
