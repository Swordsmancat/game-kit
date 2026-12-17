import { createServiceToken, type GamePlugin } from '@game-kit/core';
import type { ParameterSchema, ParameterValue } from './schema';
import { createTuningSession, type TuningSession } from './store';

export const TUNING_PLUGIN_ID = 'tuning';

export const TUNING_SERVICE = createServiceToken<TuningSession>('tuning');

export interface TuningPluginOptions {
  readonly schema: ParameterSchema;
  readonly initialOverrides?: Readonly<Record<string, ParameterValue>>;
}

/**
 * Opt-in parameter tuning plugin for `@game-kit/core`'s `GameHost`.
 * Isolates session parameter overrides from official game defaults and cleans up on dispose.
 */
export function createTuningPlugin(options: TuningPluginOptions): GamePlugin {
  return {
    id: TUNING_PLUGIN_ID,
    setup(ctx) {
      const session = createTuningSession(options.schema, options.initialOverrides);
      ctx.provide(TUNING_SERVICE, session);
      ctx.onDispose(() => {
        session.reset();
      });
    },
  };
}
