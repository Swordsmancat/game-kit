import { createServiceToken, type GamePlugin } from '@game-kit/core';
import {
  applyLastStandGrace,
  computePrdConstant,
  createBagState,
  drawFromBag,
  rollPrd,
  rollWithPity,
  type FairnessOptions,
} from './pure';

export const FAIRNESS_PLUGIN_ID = 'fairness';

export interface FairnessService {
  readonly enabled: boolean;
  readonly createBagState: typeof createBagState;
  readonly drawFromBag: typeof drawFromBag;
  readonly computePrdConstant: typeof computePrdConstant;
  readonly rollPrd: typeof rollPrd;
  readonly rollWithPity: typeof rollWithPity;
  readonly applyLastStandGrace: typeof applyLastStandGrace;
}

export const FAIRNESS_SERVICE = createServiceToken<FairnessService>('fairness');

export function createFairnessPlugin(options: FairnessOptions = {}): GamePlugin {
  return {
    id: FAIRNESS_PLUGIN_ID,
    setup(ctx) {
      ctx.provide(FAIRNESS_SERVICE, {
        enabled: options.enabled !== false,
        createBagState,
        drawFromBag,
        computePrdConstant,
        rollPrd,
        rollWithPity,
        applyLastStandGrace,
      });
    },
  };
}
