import { describe, expect, it } from 'vitest';
import { createI18n, inspectMessage, pseudoLocalize } from '@game-kit/plugin-i18n';

describe('development message inspection', () => {
  it('expands literal code points per line without padding or renaming placeholders', () => {
    expect(pseudoLocalize('𠮷{_2}\r\n\n{3}AB', { expansion: 1 })).toBe('⟦𠮷{_2}~⟧\r\n\n⟦{3}AB~~⟧');
    expect(pseudoLocalize('A{name}', { expansion: 0, wrap: false })).toBe('A{name}');
    expect(() => pseudoLocalize('X', { expansion: -1 })).toThrow(RangeError);
  });

  it('isolates RTL dynamic values and preserves runtime syntax, reordering and repetition', () => {
    const sample = {
      key: 'result',
      source: '{player_1} +{n}',
      translation: '{n} for {player_1}: {n} {not-a-token}',
      params: { n: 0, player_1: 'A{n}$&' },
    };
    const runtime = createI18n({
      sourceLocale: 'zh', defaultLocale: 'en', supportedLocales: ['zh', 'en'],
      messages: { en: { result: sample.translation } },
    });
    const report = inspectMessage(sample, { rtl: true, expansion: 0 });
    expect(report).toMatchObject({
      ok: true, dir: 'rtl', text: '0 for A{n}$&: 0 {not-a-token}',
      preview: '\u2067⟦\u20680\u2069 for \u2068A{n}$&\u2069: \u20680\u2069 {not-a-token}⟧\u2069',
    });
    expect(runtime.t(sample.key, sample.source, sample.params)).toBe(report.text);
  });

  it('marks absent or blank target entries without altering the actual fallback', () => {
    const sample = { key: 'trade', source: '金币{amount}', params: { amount: 15 } };
    const absent = inspectMessage(sample);
    expect(absent).toMatchObject({ ok: false, untranslated: true, text: '金币15', dir: 'ltr' });
    expect(absent.preview).toContain('[UNTRANSLATED] 金币15');
    expect(inspectMessage({ ...sample, translation: '' })).toMatchObject({ untranslated: true, text: '' });
    expect(inspectMessage({ ...sample, translation: sample.source }).ok).toBe(true);
  });

  it('accepts only explicitly omitted source names and rejects stale or unknown exceptions', () => {
    const sample = {
      key: 'offer', source: '{coins} 金币，扣 {hp} 船体', translation: 'Gain {coins}',
      params: { coins: 18, hp: 4 }, hidden: ['hp'],
    };
    const report = inspectMessage(sample);
    expect(report).toMatchObject({ ok: true, hidden: ['hp'], missing: [], extraParams: [] });
    expect(report.preview).not.toContain('4');
    expect(inspectMessage({ ...sample, hidden: ['coins', 'hull'] })).toMatchObject({
      ok: false, missing: ['hp'], hidden: [], invalidHidden: ['coins', 'hull'],
    });
  });

  it('distinguishes translation drift from unresolved or unused dynamic inputs', () => {
    const sample = { key: 'offer', source: '{price} / {hp}', params: { price: 15, hull: -4 } };
    expect(inspectMessage({ ...sample, translation: '{price} / {hp}' })).toMatchObject({
      ok: false, missing: [], extra: [], missingParams: ['hp'], extraParams: ['hull'],
    });
    expect(inspectMessage({ ...sample, translation: '{price} / {hull}' })).toMatchObject({
      ok: false, missing: ['hp'], extra: ['hull'], missingParams: [], extraParams: ['hull'],
    });
  });
});
