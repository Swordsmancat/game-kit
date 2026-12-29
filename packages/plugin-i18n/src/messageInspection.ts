import { interpolate, messagePlaceholder, type MessageParams } from './i18n';

export interface PseudoLocaleOptions {
  /** Extra padding as a fraction of literal code points per line. Defaults to 0.35. */
  readonly expansion?: number;
  /** Add visible boundaries to non-empty lines. Defaults to true. */
  readonly wrap?: boolean;
  /** Stress bidi ordering; also set the preview container's dir to rtl. */
  readonly rtl?: boolean;
}

export interface MessageSample {
  readonly key: string;
  readonly source: string;
  /** Use the raw table entry, not the resolved fallback. Pass source for a source-locale preview. */
  readonly translation?: string;
  readonly params?: MessageParams;
  /** Source parameters intentionally omitted by this particular translation. */
  readonly hidden?: readonly string[];
}

export interface MessageInspection {
  readonly key: string;
  readonly ok: boolean;
  readonly text: string;
  readonly preview: string;
  readonly dir: 'rtl' | 'ltr';
  readonly untranslated: boolean;
  readonly missing: string[];
  readonly extra: string[];
  readonly hidden: string[];
  /** Unknown source names or exceptions that no longer correspond to an omission. */
  readonly invalidHidden: string[];
  readonly missingParams: string[];
  readonly extraParams: string[];
}

/** Transform literals before interpolation so values and placeholder names stay intact. */
export function pseudoLocalize(template: string, options: PseudoLocaleOptions = {}): string {
  const { expansion = 0.35, wrap = true, rtl = false } = options;
  if (!Number.isFinite(expansion) || expansion < 0) {
    throw new RangeError('Pseudo-locale expansion must be finite and non-negative');
  }
  return template.replace(/[^\r\n\u2028\u2029]+/g, (line) => {
    let length = 0;
    for (const _ of line) length++;
    let result = line.replace(messagePlaceholder, (raw) => {
      length -= raw.length; // Placeholder syntax is ASCII only.
      return rtl ? `\u2068${raw}\u2069` : raw;
    });
    result += '~'.repeat(Math.ceil(length * expansion));
    if (wrap) result = `⟦${result}⟧`;
    return rtl ? `\u2067${result}\u2069` : result;
  });
}

function placeholders(template: string): Set<string> {
  const names = new Set<string>();
  for (const match of template.matchAll(messagePlaceholder)) names.add(match[1]!);
  return names;
}

/** Check one call-site sample without changing the active locale, document or data tables. */
export function inspectMessage(sample: MessageSample, options: PseudoLocaleOptions = {}): MessageInspection {
  const { key, source, translation, params } = sample;
  const template = translation ?? source;
  const untranslated = translation === undefined || (!translation.trim() && !!source.trim());
  const expected = placeholders(source);
  const actual = template === source ? expected : placeholders(template);
  const omissions = new Set(sample.hidden);
  const hidden: string[] = [];
  const missing: string[] = [];
  const extra: string[] = [];
  const missingParams: string[] = [];
  for (const name of expected) {
    if (actual.has(name)) continue;
    if (omissions.delete(name)) hidden.push(name);
    else missing.push(name);
  }
  for (const name of actual) {
    if (!expected.has(name)) extra.push(name);
    if (!params || !Object.hasOwn(params, name) || params[name] === undefined) missingParams.push(name);
  }
  const extraParams = params ? Object.keys(params).filter((name) => !expected.has(name)) : [];
  const invalidHidden = [...omissions];
  const marked = untranslated ? `[UNTRANSLATED] ${template}` : template;
  return {
    key,
    ok: !untranslated && !missing.length && !extra.length && !invalidHidden.length
      && !missingParams.length && !extraParams.length,
    text: interpolate(template, params),
    preview: interpolate(pseudoLocalize(marked, options), params),
    dir: options.rtl ? 'rtl' : 'ltr',
    untranslated,
    missing,
    extra,
    hidden,
    invalidHidden,
    missingParams,
    extraParams,
  };
}
