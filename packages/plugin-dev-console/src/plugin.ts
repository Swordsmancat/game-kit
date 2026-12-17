import { createServiceToken, type GamePlugin } from '@game-kit/core';
import type { GameAdapter } from './protocol';
import { createSessionManager, type SessionManager } from './sessionManager';

export const DEV_CONSOLE_PLUGIN_ID = 'dev-console';

export const DEV_CONSOLE_SERVICE = createServiceToken<SessionManager>('dev-console');

export interface DevConsolePluginOptions {
  readonly enabled: boolean;
  readonly adapters?: readonly GameAdapter[];
}

/**
 * Opt-in dev-only Game Debug Console plugin for `@game-kit/core`'s `GameHost`.
 * No-ops when `enabled` is false so production builds never expose debug controls.
 */
export function createDevConsolePlugin(options: DevConsolePluginOptions): GamePlugin {
  return {
    id: DEV_CONSOLE_PLUGIN_ID,
    setup(ctx) {
      const manager = createSessionManager();
      if (options.enabled && options.adapters) {
        for (const adapter of options.adapters) {
          manager.registerAdapter(adapter);
        }
      }
      ctx.provide(DEV_CONSOLE_SERVICE, manager);
      ctx.onDispose(() => {
        const list = manager.listSessions();
        for (const s of list.data ?? []) {
          manager.stopSession(s.session);
        }
      });
    },
  };
}
