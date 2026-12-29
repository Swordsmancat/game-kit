import { createServiceToken, type GamePlugin } from '@game-kit/core';
import { createSelectorLanguage, type SelectorOptions, type SelectorLanguage } from './pure';

export const SELECTOR_PLUGIN_ID = 'selector';

export type SelectorService = SelectorLanguage;

export const SELECTOR_SERVICE = createServiceToken<SelectorService>('selector');

export function createSelectorPlugin(options: SelectorOptions = {}): GamePlugin {
  return {
    id: SELECTOR_PLUGIN_ID,
    setup(ctx) {
      ctx.provide(SELECTOR_SERVICE, createSelectorLanguage(options));
    },
  };
}
