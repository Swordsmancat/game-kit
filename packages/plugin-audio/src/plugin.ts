import { createServiceToken, type GamePlugin } from '@game-kit/core';
import { createAudioEngine, type AudioEngine, type AudioEngineConfig } from './engine';

export const AUDIO_PLUGIN_ID = 'audio';

export const AUDIO_SERVICE = createServiceToken<AudioEngine>('audio');

export interface AudioPluginOptions<
  TAssetKey extends string = string,
  TScene extends string = string,
  TFxKind extends string = string,
> extends AudioEngineConfig<TAssetKey, TScene, TFxKind> {
  /** Automatically bind first gesture (`pointerdown`/`keydown` or mini-game `tt.onTouchStart`) to unlock audio. Default: `true`. */
  readonly autoUnlockOnGesture?: boolean;
  /** Automatically suspend/resume audio on background/foreground (`visibilitychange` or `tt.onHide`/`tt.onShow`). Default: `true`. */
  readonly autoSuspendOnBackground?: boolean;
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

      const root: Record<string, unknown> = globalThis;
      const scope = globalThis as {
        addEventListener?: (type: string, fn: () => void, opts?: { capture?: boolean; once?: boolean }) => void;
        removeEventListener?: (type: string, fn: () => void, opts?: { capture?: boolean }) => void;
      };
      const doc = root['document'] as
        | {
            hidden?: boolean;
            addEventListener?: (type: string, fn: () => void) => void;
            removeEventListener?: (type: string, fn: () => void) => void;
          }
        | undefined;
      const tt = root['tt'] as
        | {
            createCanvas?: unknown;
            onHide?: (cb: () => void) => void;
            offHide?: (cb: () => void) => void;
            onShow?: (cb: () => void) => void;
            offShow?: (cb: () => void) => void;
            onTouchStart?: (cb: () => void) => void;
            offTouchStart?: (cb: () => void) => void;
          }
        | undefined;
      const inMiniGame = Boolean(tt && typeof tt.createCanvas === 'function');

      const onGesture = (): void => {
        engine.unlockFromGesture();
      };
      const onPageHide = (): void => {
        engine.destroy();
      };
      const onHide = (): void => {
        engine.suspend();
      };
      const onShow = (): void => {
        engine.resume();
      };
      const onVisibilityChange = (): void => {
        if (doc?.hidden) engine.suspend();
        else engine.resume();
      };

      const bindGestures = options.autoUnlockOnGesture !== false;
      const bindDomGestures = bindGestures && typeof scope.addEventListener === 'function';
      if (bindDomGestures) {
        scope.addEventListener!('pointerdown', onGesture, { capture: true, once: true });
        scope.addEventListener!('keydown', onGesture, { capture: true, once: true });
        scope.addEventListener!('pagehide', onPageHide, { once: true });
      }
      const bindTtTouch = bindGestures && inMiniGame && typeof tt?.onTouchStart === 'function';
      if (bindTtTouch) {
        tt!.onTouchStart!(onGesture);
      }

      const bindBackground = options.autoSuspendOnBackground !== false;
      const bindTtLifecycle = bindBackground && inMiniGame;
      if (bindTtLifecycle) {
        tt?.onHide?.(onHide);
        tt?.onShow?.(onShow);
      }
      const bindVisibility = bindBackground && !inMiniGame && typeof doc?.addEventListener === 'function';
      if (bindVisibility) {
        doc!.addEventListener!('visibilitychange', onVisibilityChange);
      }

      ctx.onDispose(() => {
        if (bindDomGestures && typeof scope.removeEventListener === 'function') {
          scope.removeEventListener('pointerdown', onGesture, { capture: true });
          scope.removeEventListener('keydown', onGesture, { capture: true });
          scope.removeEventListener('pagehide', onPageHide);
        }
        if (bindTtTouch) {
          tt?.offTouchStart?.(onGesture);
        }
        if (bindTtLifecycle) {
          tt?.offHide?.(onHide);
          tt?.offShow?.(onShow);
        }
        if (bindVisibility && typeof doc?.removeEventListener === 'function') {
          doc.removeEventListener('visibilitychange', onVisibilityChange);
        }
        engine.destroy();
      });
    },
  };
}
