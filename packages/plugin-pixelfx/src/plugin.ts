import { createServiceToken, type GamePlugin } from '@game-kit/core';
import { PIXEL_STAGE_SERVICE, type EmissiveOverlay } from '@game-kit/plugin-pixel-stage';
import { loadDualPlanePixelfxSheet, type DualPlaneSpriteClip, type LoadDualPlanePixelfxSheetOptions } from './sheetLoader';
import {
  createPixelfxStageHost,
  type LivePixelfxHandle,
  type PixelfxStageHost,
  type PixelfxStageHostOptions,
  type SpawnPixelfxOptions,
} from './stageRenderer';
import type {
  ExtractVisualBibleRampOptions,
  PixelfxFeelBridge,
  PixelfxModule,
  VisualBibleLike,
} from './pure';

export const PIXELFX_PLUGIN_ID = 'pixelfx';

export interface PixelfxService {
  readonly host: PixelfxStageHost;
  readonly emissiveOverlay: EmissiveOverlay | null;
  readonly activeCount: number;
  play(mod: PixelfxModule, options: SpawnPixelfxOptions): LivePixelfxHandle;
  loadSheet(options: Omit<LoadDualPlanePixelfxSheetOptions, 'stage'>): DualPlaneSpriteClip;
  setVisualBible(bible: VisualBibleLike | null, defaultRamp?: ExtractVisualBibleRampOptions): void;
  setFeelBridge(feel: PixelfxFeelBridge | null): void;
  clear(): void;
}

export const PIXELFX_SERVICE = createServiceToken<PixelfxService>('pixelfx');

export interface PixelfxPluginOptions extends PixelfxStageHostOptions {
  /** Automatically create an `EmissiveOverlay` on the stage when none is passed (default: true). */
  readonly autoEmissiveOverlay?: boolean;
}

/**
 * Opt-in `pixelfx` VFX plugin for `@game-kit/core`'s `GameHost`.
 * Requires `@game-kit/plugin-pixel-stage` and disposes all GPU textures and tick listeners cleanly on `host.dispose()`.
 */
export function createPixelfxPlugin(options: PixelfxPluginOptions = {}): GamePlugin {
  return {
    id: PIXELFX_PLUGIN_ID,
    requires: [PIXEL_STAGE_SERVICE],
    setup(ctx) {
      const stageService = ctx.require(PIXEL_STAGE_SERVICE);
      const ownedEmissive =
        options.emissiveOverlay === undefined && options.autoEmissiveOverlay !== false
          ? stageService.createEmissiveOverlay()
          : null;
      const emissiveOverlay = options.emissiveOverlay ?? ownedEmissive;

      const stageHost = createPixelfxStageHost(stageService.stage, {
        ...options,
        emissiveOverlay,
      });

      const ownedSheets = new Set<DualPlaneSpriteClip>();

      const service: PixelfxService = {
        host: stageHost,
        emissiveOverlay,
        get activeCount() {
          return stageHost.activeCount;
        },
        play: (mod, playOpts) => stageHost.play(mod, playOpts),
        loadSheet: (sheetOpts) => {
          const clip = loadDualPlanePixelfxSheet({
            ...sheetOpts,
            stage: stageService.stage,
          });
          ownedSheets.add(clip);
          return clip;
        },
        setVisualBible: (bible, ramp) => stageHost.setVisualBible(bible, ramp),
        setFeelBridge: (feel) => stageHost.setFeelBridge(feel),
        clear: () => stageHost.clear(),
      };

      ctx.provide(PIXELFX_SERVICE, service);
      ctx.onDispose(() => {
        stageHost.destroy();
        for (const sheet of ownedSheets) sheet.destroy();
        ownedSheets.clear();
        ownedEmissive?.destroy();
      });
    },
  };
}
