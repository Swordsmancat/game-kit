import { createServiceToken, type GamePlugin } from '@game-kit/core';
import { createI18n, type I18nConfig, type I18nService } from './i18n';

export const I18N_PLUGIN_ID = 'i18n';

export const I18N_SERVICE = createServiceToken<I18nService>('i18n');

export interface I18nPluginOptions<TLocale extends string> extends I18nConfig<TLocale> {
  /** Optional hook run once on setup to register shared entity tables with `i18n.data`. */
  readonly configureData?: (i18n: I18nService<TLocale>) => void;
}

export function createI18nPlugin<TLocale extends string>(options: I18nPluginOptions<TLocale>): GamePlugin {
  return {
    id: I18N_PLUGIN_ID,
    setup(ctx) {
      const i18n = createI18n(options);
      options.configureData?.(i18n);
      i18n.setLocale(i18n.getLocale());
      ctx.provide(I18N_SERVICE, i18n as unknown as I18nService);
    },
  };
}
