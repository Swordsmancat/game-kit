import { createServiceToken, type GamePlugin } from '@game-kit/core';
import { createFeelBus, type FeelBus, type FeelOptions } from './pure';

export const FEEL_PLUGIN_ID = 'feel';

export type FeelService = FeelBus;

export const FEEL_SERVICE = createServiceToken<FeelService>('feel');

/**
 * Opt-in renderer-agnostic feedback plugin (`@game-kit/plugin-feel`).
 * Bridges semantic events from `src/core/` to DOM UI, PixiJS, and `@game-kit/plugin-audio`
 * via `FeedbackPort`, with zero reverse coupling into simulation state.
 */
export function createFeelPlugin(options: FeelOptions = {}): GamePlugin {
  return {
    id: FEEL_PLUGIN_ID,
    setup(ctx) {
      const bus = createFeelBus(options);
      ctx.provide(FEEL_SERVICE, bus);
      ctx.onDispose(() => {
        bus.clear();
        bus.setPort(null);
      });
    },
  };
}
