import { createServiceToken, type GamePlugin } from '@game-kit/core';
import { button, classes, el, fitText } from './dom';
import { createPopoverManager, type PopoverManager, type PopoverManagerOptions } from './popover';
import type { PopoverContentBase } from './popoverModel';

export const UI_CORE_PLUGIN_ID = 'ui-core';

export interface UiCoreService {
  readonly el: typeof el;
  readonly button: typeof button;
  readonly classes: typeof classes;
  readonly fitText: typeof fitText;
  createPopoverManager<TContent extends PopoverContentBase>(
    options: PopoverManagerOptions<TContent>,
  ): PopoverManager<TContent>;
}

export const UI_CORE_SERVICE = createServiceToken<UiCoreService>('ui-core');

/**
 * Opt-in UI primitive plugin for `@game-kit/core`'s `GameHost`.
 * Tracks any popover managers created through it and cleans up their document/window listeners on `host.dispose()`.
 */
export function createUiCorePlugin(): GamePlugin {
  return {
    id: UI_CORE_PLUGIN_ID,
    setup(ctx) {
      const managers: Array<{ destroy(): void }> = [];
      const service: UiCoreService = {
        el,
        button,
        classes,
        fitText,
        createPopoverManager<TContent extends PopoverContentBase>(options: PopoverManagerOptions<TContent>) {
          const mgr = createPopoverManager(options);
          managers.push(mgr);
          return mgr;
        },
      };
      ctx.provide(UI_CORE_SERVICE, service);
      ctx.onDispose(() => {
        for (const mgr of managers) mgr.destroy();
        managers.length = 0;
      });
    },
  };
}
