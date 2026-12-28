import { createServiceToken, type GamePlugin } from '@game-kit/core';
import { createPixelWorld, type PixelWorld, type PixelWorldOptions } from './world';

export const PIXEL_WORLD_PLUGIN_ID = 'pixel-world';
export const PIXEL_WORLD_SERVICE = createServiceToken<PixelWorld>(PIXEL_WORLD_PLUGIN_ID);

export function createPixelWorldPlugin(options: PixelWorldOptions): GamePlugin {
  return {
    id: PIXEL_WORLD_PLUGIN_ID,
    requires: [],
    setup(ctx) {
      const world = createPixelWorld(options);
      ctx.onDispose(world.dispose);
      ctx.provide(PIXEL_WORLD_SERVICE, world);
    },
  };
}
