import { createServiceToken, type GamePlugin } from '@game-kit/core';
import { createDevWorkbench, type DevWorkbench, type DevWorkbenchOptions } from './router';

export const DEV_WORKBENCH_PLUGIN_ID = 'dev-workbench';

export const DEV_WORKBENCH_SERVICE = createServiceToken<DevWorkbench>('dev-workbench');

export function createDevWorkbenchPlugin(options: DevWorkbenchOptions): GamePlugin {
  return {
    id: DEV_WORKBENCH_PLUGIN_ID,
    setup(ctx) {
      const workbench = createDevWorkbench(options);
      ctx.provide(DEV_WORKBENCH_SERVICE, workbench);
    },
  };
}
