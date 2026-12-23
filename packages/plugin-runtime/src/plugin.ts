import { createServiceToken, type GamePlugin } from '@game-kit/core';
import { createFixedStepClock, type FixedStepClock, type FixedStepClockOptions } from './clockPlayback';
import { createResourceRegistry, type ResourceRegistry } from './resourceScope';
import {
  createInputFocusStack,
  createSceneManager,
  type InputFocusStack,
  type SceneManager,
} from './sceneInput';

export const RUNTIME_PLUGIN_ID = 'runtime';

export interface RuntimeService<TIntent extends string = string> {
  readonly scenes: SceneManager;
  readonly input: InputFocusStack<TIntent>;
  readonly clock: FixedStepClock;
  readonly resources: ResourceRegistry;
}

export const RUNTIME_SERVICE = createServiceToken<RuntimeService>('runtime');

export interface RuntimePluginOptions<TIntent extends string = string> {
  readonly bindings?: Readonly<Record<string, TIntent>>;
  readonly clock?: FixedStepClockOptions;
}

/**
 * Opt-in shared runtime plugin for `@game-kit/core`'s `GameHost`.
 * Cleans up active scenes and ref-counted resource scopes automatically on `host.dispose()`.
 */
export function createRuntimePlugin<TIntent extends string = string>(
  options: RuntimePluginOptions<TIntent> = {},
): GamePlugin {
  return {
    id: RUNTIME_PLUGIN_ID,
    setup(ctx) {
      const scenes = createSceneManager();
      const input = createInputFocusStack<TIntent>(options.bindings);
      const clock = createFixedStepClock(options.clock);
      const resources = createResourceRegistry();

      const service: RuntimeService<TIntent> = { scenes, input, clock, resources };
      ctx.provide(RUNTIME_SERVICE, service as unknown as RuntimeService);
      // Host disposers run in reverse order and collect failures independently.
      ctx.onDispose(() => resources.disposeAll());
      ctx.onDispose(() => scenes.exitCurrent());
      ctx.onDispose(() => input.blur());
    },
  };
}
