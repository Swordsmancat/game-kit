type AnyRecord = Record<string, unknown>;

export type LocaleFieldMap<TLocale extends string> = Partial<Record<TLocale, Readonly<Record<string, unknown>>>>;

export interface DataLocalizer<TLocale extends string> {
  /**
   * Registers an array of shared definition objects (units, items, relics, achievements...).
   * Originals are captured once via `WeakMap` before the first write, so switching back to `sourceLocale`
   * restores exact original references with zero loss.
   */
  registerTable<TItem extends object, TKey extends string | number>(
    items: readonly TItem[],
    keyOf: (item: TItem) => TKey,
    fields: readonly (keyof TItem & string)[],
    translationsByLocale: Partial<
      Record<TLocale, Readonly<Partial<Record<NoInfer<TKey>, Partial<Record<keyof TItem & string, unknown>>>>>>
    >,
  ): void;

  /** Registers a single shared label dictionary object for in-place localization. */
  registerObject<TObj extends object>(
    target: TObj,
    fields: readonly (keyof TObj & string)[],
    translationsByLocale: LocaleFieldMap<TLocale>,
  ): void;

  /** Rewrites all registered objects for `locale`, restoring original values for `sourceLocale`. */
  apply(locale: TLocale): void;
}

/**
 * Lossless in-place entity table localizer using `WeakMap` original-field capture.
 * Keeps game core definitions clean of locale branching while allowing deep references (`unit.name`)
 * to always read the active language.
 */
export function createDataLocalizer<TLocale extends string>(sourceLocale: TLocale): DataLocalizer<TLocale> {
  const captured = new WeakMap<object, Readonly<Record<string, unknown>>>();
  const appliers: Array<(locale: TLocale) => void> = [];

  const captureOriginals = (obj: object, fields: readonly string[]): Readonly<Record<string, unknown>> => {
    const existing = captured.get(obj);
    if (existing) return existing;
    const snapshot: Record<string, unknown> = {};
    for (const field of fields) snapshot[field] = (obj as AnyRecord)[field];
    captured.set(obj, snapshot);
    return snapshot;
  };

  const applyFields = (
    obj: object,
    fields: readonly string[],
    translatedValues: Readonly<Record<string, unknown>> | undefined,
    useTranslation: boolean,
  ): void => {
    const originals = captureOriginals(obj, fields);
    const target = obj as AnyRecord;
    for (const field of fields) {
      const value =
        useTranslation && translatedValues && Object.prototype.hasOwnProperty.call(translatedValues, field)
          ? translatedValues[field]
          : originals[field];
      if (value === undefined) {
        delete target[field];
      } else {
        target[field] = value;
      }
    }
  };

  return {
    registerTable(items, keyOf, fields, translationsByLocale) {
      appliers.push((locale) => {
        const useTranslation = locale !== sourceLocale;
        const table = useTranslation ? translationsByLocale[locale] : undefined;
        for (const item of items) {
          const entry = table ? table[keyOf(item)] : undefined;
          applyFields(item, fields, entry as Readonly<Record<string, unknown>> | undefined, useTranslation);
        }
      });
    },

    registerObject(target, fields, translationsByLocale) {
      appliers.push((locale) => {
        const useTranslation = locale !== sourceLocale;
        applyFields(target, fields, useTranslation ? translationsByLocale[locale] : undefined, useTranslation);
      });
    },

    apply(locale) {
      for (const fn of appliers) fn(locale);
    },
  };
}
