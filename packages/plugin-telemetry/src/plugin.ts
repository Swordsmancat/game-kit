import { createServiceToken, type GamePlugin } from '@game-kit/core';
import { createBlindTestRecorder, type BlindTestRecorder, type TelemetryOptions } from './pure';

export const TELEMETRY_PLUGIN_ID = 'telemetry';

export type TelemetryService = BlindTestRecorder;

export const TELEMETRY_SERVICE = createServiceToken<TelemetryService>('telemetry');

/**
 * Opt-in blind-test timeline plugin (`@game-kit/plugin-telemetry`).
 * Enable only in playtest builds; when `enabled: false` all operations are no-ops.
 */
export function createTelemetryPlugin(options: TelemetryOptions = {}): GamePlugin {
  return {
    id: TELEMETRY_PLUGIN_ID,
    setup(ctx) {
      const recorder = createBlindTestRecorder(options);
      ctx.provide(TELEMETRY_SERVICE, recorder);
      ctx.onDispose(() => {
        recorder.reset();
      });
    },
  };
}
