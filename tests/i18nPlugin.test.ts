import { describe, expect, it } from 'vitest';
import { createGameHost } from '@game-kit/core';
import { createDataLocalizer, createI18n, createI18nPlugin, I18N_SERVICE } from '@game-kit/plugin-i18n';

describe('@game-kit/plugin-i18n', () => {
  it('translates keys with placeholder reordering, aliases, and source fallback', () => {
    const i18n = createI18n({
      sourceLocale: 'zh-CN',
      defaultLocale: 'en-US',
      supportedLocales: ['zh-CN', 'en-US'] as const,
      aliases: { zh: 'zh-CN', cn: 'zh-CN', en: 'en-US' },
      listSeparators: { 'zh-CN': '、' },
      messages: {
        'en-US': {
          'battle.hit': '{target} took {dmg} damage from {source}',
        },
      },
    });

    expect(i18n.normalizeLocale('zh')).toBe('zh-CN');
    expect(i18n.normalizeLocale('en')).toBe('en-US');
    expect(i18n.normalizeLocale('fr')).toBeNull();

    // English template reorders placeholders freely
    expect(
      i18n.t('battle.hit', '{source}对{target}造成了{dmg}点伤害', { source: 'Archer', target: 'Slime', dmg: 12 }),
    ).toBe('Slime took 12 damage from Archer');

    // Missing English key falls back safely to source Chinese template
    expect(i18n.t('untranslated.key', '共 {n} 回合', { n: 5 })).toBe('共 5 回合');

    // Switching back to source locale uses exact source string
    const observed: string[] = [];
    const unsub = i18n.onLocaleChange((loc) => observed.push(loc));
    i18n.setLocale('zh-CN');
    expect(
      i18n.t('battle.hit', '{source}对{target}造成了{dmg}点伤害', { source: '弓手', target: '史莱姆', dmg: 12 }),
    ).toBe('弓手对史莱姆造成了12点伤害');
    expect(i18n.listAnd(['铁盾', '长矛', '号角'])).toBe('铁盾、长矛、号角');
    expect(observed).toEqual(['zh-CN']);
    unsub();
  });

  it('rewrites shared entity definition tables in place and restores originals losslessly', () => {
    interface UnitDef {
      readonly id: number;
      name: string;
      tag?: string;
    }

    const units: UnitDef[] = [
      { id: 1, name: '重装步兵', tag: '前排' },
      { id: 2, name: '轻骑兵' },
    ];
    const grades = { common: '普通', mythic: '神话' };

    const localizer = createDataLocalizer<'zh-CN' | 'en-US' | 'ja-JP'>('zh-CN');
    localizer.registerTable(units, (u) => u.id, ['name', 'tag'], {
      'en-US': {
        1: { name: 'Heavy Infantry', tag: 'Frontline' },
        2: { name: 'Light Cavalry', tag: 'Flanker' },
      },
      'ja-JP': {
        1: { name: '重装歩兵', tag: '前衛' },
      },
    });
    localizer.registerObject(grades, ['common', 'mythic'], {
      'en-US': { common: 'Common', mythic: 'Mythic' },
    });

    localizer.apply('en-US');
    expect(units[0]).toEqual({ id: 1, name: 'Heavy Infantry', tag: 'Frontline' });
    expect(units[1]).toEqual({ id: 2, name: 'Light Cavalry', tag: 'Flanker' });
    expect(grades).toEqual({ common: 'Common', mythic: 'Mythic' });

    // Partial Japanese table falls back per missing entry to source originals
    localizer.apply('ja-JP');
    expect(units[0]).toEqual({ id: 1, name: '重装歩兵', tag: '前衛' });
    expect(units[1]).toEqual({ id: 2, name: '轻骑兵' });
    expect('tag' in units[1]!).toBe(false);

    // Restoring source locale is exact and idempotent
    localizer.apply('zh-CN');
    expect(units[0]).toEqual({ id: 1, name: '重装步兵', tag: '前排' });
    expect(units[1]).toEqual({ id: 2, name: '轻骑兵' });
    expect(grades).toEqual({ common: '普通', mythic: '神话' });
  });

  it('mounts on GameHost via createI18nPlugin and initializes data tables immediately', async () => {
    const items = [{ id: 'potion', name: '治疗药剂' }];
    const host = createGameHost({ appId: 'i18n-test', hostBridge: null, storage: null }).use(
      createI18nPlugin({
        sourceLocale: 'zh-CN',
        defaultLocale: 'en-US',
        supportedLocales: ['zh-CN', 'en-US'] as const,
        configureData: (i18n) => {
          i18n.data.registerTable(items, (i) => i.id, ['name'], {
            'en-US': { potion: { name: 'Healing Potion' } },
          });
        },
      }),
    );

    await host.start();
    expect(items[0]!.name).toBe('Healing Potion');
    host.require(I18N_SERVICE).setLocale('zh-CN');
    expect(items[0]!.name).toBe('治疗药剂');
  });
});
