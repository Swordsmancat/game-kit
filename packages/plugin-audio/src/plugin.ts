import { createServiceToken, type GamePlugin } from '@game-kit/core';
import { createAudioEngine, type AudioEngine, type AudioEngineConfig } from './engine';

export const AUDIO_PLUGIN_ID = 'audio';

export const AUDIO_SERVICE = createServiceToken<AudioEngine>('audio');

export interface AudioPluginOptions<
  TAssetKey extends string = string,
  TScene extends string = string,
  TFxKind extends string = string,
> extends AudioEngineConfig<TAssetKey, TScene, TFxKind> {
  /** Automatically bind first `pointerdown` / `keydown` gesture on `window` to unlock Web Audio. Default: `true`. */
  readonly autoUnlockOnGesture?: boolean;
}

/**
 * Opt-in audio plugin for `@game-kit/core`'s `GameHost`.
 * Provides `AUDIO_SERVICE` and cleanly aborts preloads / stops loops on `host.dispose()`.
 */
export function createAudioPlugin<
  TAssetKey extends string = string,
  TScene extends string = string,
  TFxKind extends string = string,
>(options: AudioPluginOptions<TAssetKey, TScene, TFxKind>): GamePlugin {
  return {
    id: AUDIO_PLUGIN_ID,
    setup(ctx) {
      const engine = createAudioEngine(options);
      ctx.provide(AUDIO_SERVICE, engine as unknown as AudioEngine);

      const scope = globalThis as {
        addEventListener?: (type: string, fn: () => void, opts?: { capture?: boolean; once?: boolean }) => void;
        removeEventListener?: (type: string, fn: () => void, opts?: { capture?: boolean }) => void;
      };

      const onGesture = (): void => {
        engine.unlockFromGesture();
      };
      const onPageHide = (): void => {
        engine.destroy();
      };

      const bindGestures = options.autoUnlockOnGesture !== false && typeof scope.addEventListener === 'function';
      if (bindGestures) {
        scope.addEventListener!('pointerdown', onGesture, { capture: true, once: true });
        scope.addEventListener!('keydown', onGesture, { capture: true, once: true });
        scope.addEventListener!('pagehide', onPageHide, { once: true });
      }

      ctx.onDispose(() => {
        if (bindGestures && typeof scope.removeEventListener === 'function') {
          scope.removeEventListener('pointerdown', onGesture, { capture: true });
          scope.removeEventListener('keydown', onGesture, { capture: true });
          scope.removeEventListener('pagehide', onPageHide);
        }
        engine.destroy();
      });
    },
  };
}
