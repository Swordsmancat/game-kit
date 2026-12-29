import { createDataLocalizer, type DataLocalizer } from './dataLocale';

export type MessageParams = Readonly<Record<string, string | number>>;

export interface I18nConfig<TLocale extends string> {
  /** Canonical fallback language passed directly at call sites (e.g. `'zh-CN'`). */
  readonly sourceLocale: TLocale;
  /** Initial active locale (e.g. `'en-US'` or `'zh-CN'`). Defaults to `sourceLocale`. */
  readonly defaultLocale?: TLocale;
  readonly supportedLocales: readonly TLocale[];
  /** Optional shorthand alias map (e.g. `{ zh: 'zh-CN', cn: 'zh-CN', en: 'en-US' }`). */
  readonly aliases?: Readonly<Record<string, TLocale>>;
  /** Translation tables keyed by locale (non-source locales override source fallback strings). */
  readonly messages?: Partial<Record<TLocale, Readonly<Record<string, string>>>>;
  /** Optional custom list separator for locales where `Intl.ListFormat` is unavailable or overridden (e.g. `{ 'zh-CN': '、' }`). */
  readonly listSeparators?: Partial<Record<TLocale, string>>;
}

export interface I18nService<TLocale extends string = string> {
  readonly sourceLocale: TLocale;
  readonly supportedLocales: readonly TLocale[];
  readonly data: DataLocalizer<TLocale>;
  getLocale(): TLocale;
  setLocale(locale: TLocale): void;
  normalizeLocale(value: unknown): TLocale | null;
  /** Translates one player-facing message; falls back to `sourceFallback` when no override exists. */
  t(key: string, sourceFallback: string, params?: MessageParams): string;
  /** Locale-aware list conjunction (e.g. `'A, B, and C'` or `'A、B、C'`). */
  listAnd(items: readonly string[]): string;
  onLocaleChange(listener: (locale: TLocale) => void): () => void;
}

export const messagePlaceholder = /\{([A-Za-z0-9_]+)\}/g;

export function interpolate(template: string, params: MessageParams | undefined): string {
  if (!params) return template;
  return template.replace(messagePlaceholder, (raw, name: string) => {
    const value = params[name];
    return value === undefined ? raw : String(value);
  });
}

export function createI18n<TLocale extends string>(config: I18nConfig<TLocale>): I18nService<TLocale> {
  const supported = new Set<string>(config.supportedLocales);
  const aliases: Readonly<Record<string, TLocale>> = config.aliases ?? {};
  const messages: Partial<Record<TLocale, Readonly<Record<string, string>>>> = config.messages ?? {};
  const listSeparators: Partial<Record<TLocale, string>> = config.listSeparators ?? {};
  const data = createDataLocalizer<TLocale>(config.sourceLocale);
  const listeners = new Set<(locale: TLocale) => void>();

  let activeLocale: TLocale = config.defaultLocale ?? config.sourceLocale;

  const syncDocumentLang = (locale: TLocale): void => {
    const doc = (globalThis as { document?: { documentElement?: { lang: string } } }).document;
    if (doc?.documentElement) doc.documentElement.lang = locale;
  };

  const setLocale = (locale: TLocale): void => {
    if (!supported.has(locale)) {
      throw new Error(`Unsupported locale "${locale}"`);
    }
    activeLocale = locale;
    data.apply(locale);
    syncDocumentLang(locale);
    for (const listener of listeners) listener(locale);
  };

  syncDocumentLang(activeLocale);

  return {
    sourceLocale: config.sourceLocale,
    supportedLocales: [...config.supportedLocales],
    data,

    getLocale() {
      return activeLocale;
    },

    setLocale,

    normalizeLocale(value) {
      if (typeof value !== 'string') return null;
      if (supported.has(value)) return value as TLocale;
      if (Object.prototype.hasOwnProperty.call(aliases, value)) return aliases[value]!;
      return null;
    },

    t(key, sourceFallback, params) {
      const table = activeLocale === config.sourceLocale ? undefined : messages[activeLocale];
      const template = table && Object.prototype.hasOwnProperty.call(table, key) ? table[key]! : sourceFallback;
      return interpolate(template, params);
    },

    listAnd(items) {
      const sep = listSeparators[activeLocale];
      if (sep !== undefined) return items.join(sep);
      if (typeof Intl !== 'undefined' && typeof Intl.ListFormat === 'function') {
        try {
          return new Intl.ListFormat(activeLocale, { style: 'short', type: 'conjunction' }).format(items);
        } catch {
          // Fall through to comma join if runtime lacks ICU data for this locale.
        }
      }
      return items.join(', ');
    },

    onLocaleChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
