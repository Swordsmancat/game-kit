import { createServiceToken, type GamePlugin } from '@game-kit/core';
import { createEmissiveOverlay, type EmissiveOverlay, type EmissiveOverlayOptions } from './emissive';
import type { DefaultStageLayerName } from './layers';
import { createLightPass, type LightPass, type LightPassOptions } from './lightPass';
import { createPixelStage, type PixelStage, type PixelStageOptions } from './stage';

export const PIXEL_STAGE_PLUGIN_ID = 'pixel-stage';

export interface PixelStageService<TLayer extends string = DefaultStageLayerName> {
  readonly stage: PixelStage<TLayer>;
  createLightPass(options: LightPassOptions<TLayer>): LightPass;
  createEmissiveOverlay(options?: EmissiveOverlayOptions<TLayer>): EmissiveOverlay;
}

export const PIXEL_STAGE_SERVICE = createServiceToken<PixelStageService>('pixel-stage');

export interface PixelStagePluginOptions<TLayer extends string = DefaultStageLayerName>
  extends Omit<PixelStageOptions<TLayer>, 'host'> {
  /** Mount host element or selector (e.g. `'#stage-root'` or a created `HTMLElement`). */
  readonly host: HTMLElement | (() => HTMLElement);
}

/**
 * Opt-in HD-Pixel stage plugin for `@game-kit/core`'s `GameHost`.
 * Creates the WebGL PixiJS stage on `host.start()` and tears it down automatically on `host.dispose()`.
 */
export function createPixelStagePlugin<TLayer extends string = DefaultStageLayerName>(
  options: PixelStagePluginOptions<TLayer>,
): GamePlugin {
  return {
    id: PIXEL_STAGE_PLUGIN_ID,
    async setup(ctx) {
      const mountHost = typeof options.host === 'function' ? options.host() : options.host;
      const stage = await createPixelStage<TLayer>({
        ...options,
        host: mountHost,
      });
      if (ctx.isDisposed) {
        stage.destroy();
        return;
      }

      const service: PixelStageService<TLayer> = {
        stage,
        createLightPass: (lightOpts) => createLightPass(stage, lightOpts),
        createEmissiveOverlay: (emissiveOpts) => createEmissiveOverlay(stage, emissiveOpts),
      };

      ctx.provide(PIXEL_STAGE_SERVICE, service as unknown as PixelStageService);
      ctx.onDispose(() => {
        stage.destroy();
      });
    },
  };
}
