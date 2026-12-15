import { createServiceToken, type GamePlugin } from '@game-kit/core';
import { createTutorialEngine, type TutorialEngine, type TutorialEngineOptions, type TutorialStepView } from './model';
import { createTutorialOverlay, type TutorialOverlay, type TutorialOverlayOptions } from './overlay';

export const TUTORIAL_PLUGIN_ID = 'tutorial';

export interface TutorialService<TSnapshot = unknown, TStepId extends string = string> {
  readonly engine: TutorialEngine<TSnapshot, TStepId>;
  readonly overlay: TutorialOverlay | null;
  /** Resolves the active step from `snapshot` and updates the DOM overlay when enabled. */
  sync(snapshot: TSnapshot): TutorialStepView<TStepId> | null;
}

export const TUTORIAL_SERVICE = createServiceToken<TutorialService>('tutorial');

export interface TutorialPluginOptions<TSnapshot, TStepId extends string = string>
  extends TutorialEngineOptions<TSnapshot, TStepId> {
  /** Mount the built-in DOM highlight & coachmark overlay. Default: `true` in DOM environments. */
  readonly overlay?: boolean | Omit<TutorialOverlayOptions, 'onAck' | 'onSkip'>;
}

export function createTutorialPlugin<TSnapshot, TStepId extends string = string>(
  options: TutorialPluginOptions<TSnapshot, TStepId>,
): GamePlugin {
  return {
    id: TUTORIAL_PLUGIN_ID,
    setup(ctx) {
      const engine = createTutorialEngine<TSnapshot, TStepId>(options);
      let overlay: TutorialOverlay | null = null;

      if (options.overlay !== false && typeof document !== 'undefined') {
        const overlayOpts = typeof options.overlay === 'object' ? options.overlay : {};
        overlay = createTutorialOverlay({
          ...overlayOpts,
          onAck: (stepId) => {
            engine.acknowledge(stepId as TStepId);
            overlay?.clear();
          },
          onSkip: () => {
            engine.complete();
            overlay?.clear();
          },
        });
      }

      const service: TutorialService<TSnapshot, TStepId> = {
        engine,
        overlay,
        sync(snapshot) {
          const step = engine.resolve(snapshot);
          overlay?.sync(step);
          return step;
        },
      };

      ctx.provide(TUTORIAL_SERVICE, service as unknown as TutorialService);
      ctx.onDispose(() => {
        overlay?.destroy();
      });
    },
  };
}
