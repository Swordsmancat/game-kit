import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { describe, expect, it, onTestFinished } from 'vitest';
import { createMemoryStorage } from '@game-kit/core';
import { compareValueForecast } from '@game-kit/plugin-dev-workbench/pure';
import { compareRandomOpportunities, type RandomOpportunity } from '@game-kit/sim-tools/pure';
import { projectContent } from '@game-kit/plugin-selector/generate';
import { createTuningSession } from '@game-kit/plugin-tuning/pure';
import { discoverWorkspaceAliases } from '../scripts/workspaceAliases.mjs';
import * as content from '../games/p1-2d-outpost/src/core/contentCatalog';
import * as rules from '../games/p1-2d-outpost/src/core/outpostState';
import * as saves from '../games/p1-2d-outpost/src/core/saveMigration';
import * as dev from '../games/p1-2d-outpost/src/dev/adapter';

const shop = dev.createOutpostDevAdapter().content!;
const source = { version: 1, tables: { items: content.SHOP_ROWS } } as const;
const dial = {
  id: 'lunar-dial', nameEn: 'Lunar Dial', nameZh: '月影盘', cost: 19, scoreBonus: 65,
  unlockMetaRuns: 1, requires: 'relic-compass', icon: 'sprites/outpost-hull.png', sfx: 'audio/trade-coin.aud',
};
const createDial = { operation: 'create', target: 'items', rows: [dial] };
const merchant = { kind: 'choose_opening', doctrine: 'merchant' } as const;
const buyCompass = { kind: 'buy_item', itemId: 'relic-compass' } as const;
const buyDial = { kind: 'buy_item', itemId: dial.id } as const;

// Load the real rules, adapter and migration code against a separate project document.
function loadRevision(candidate: unknown) {
  const root = resolve(import.meta.dirname, '..');
  const dir = mkdtempSync(join(tmpdir(), 'outpost-shop-'));
  onTestFinished(() => rmSync(dir, { force: true, recursive: true }));
  cpSync(join(root, 'games/p1-2d-outpost/src'), join(dir, 'src'), { recursive: true });
  writeFileSync(join(dir, shop.source), JSON.stringify(candidate));
  const outfile = join(dir, 'game.cjs');
  buildSync({
    stdin: { resolveDir: join(dir, 'src'), contents: `
      export * from './core/contentCatalog';
      export * from './core/outpostState';
      export * from './core/saveMigration';
      export * from './dev/adapter';` },
    outfile, platform: 'node', format: 'cjs', bundle: true, alias: discoverWorkspaceAliases(root),
  });
  return createRequire(import.meta.url)(outfile) as typeof content & typeof rules & typeof saves & typeof dev;
}

describe('Outpost authored shop', () => {
  it('traces the actual shop stream without consuming another draw and separates cosmetics from shifted rewards', () => {
    const draws: RandomOpportunity[] = [];
    const observed = rules.buildShopFromCatalog(101, 0, undefined, draw => draws.push(draw));
    expect(observed).toEqual(rules.createInitialOutpostState(101).shop);
    expect(draws.map(draw => draw.result)).toEqual(observed.slice(3).map(item => item.id));
    const extra = { ...draws[0]!, purpose: 'sparkle', opportunity: 'first' };
    const separate = compareRandomOpportunities(draws, [{ ...extra, stream: 'cosmetic' }, ...draws]);
    expect(separate.firstDivergence).toEqual({ cosmetic: 0 });
    const shifted = compareRandomOpportunities(draws, [extra, ...draws.map(draw => ({ ...draw, ordinal: draw.ordinal + 1 }))]);
    expect(shifted.firstDivergence).toEqual({ shop: 0 });
    expect(shifted.pairs.map(pair => pair.status)).toEqual(['shifted', 'shifted', 'added']);
    const changed = compareRandomOpportunities(draws, [{ ...draws[0]!, pool: 'new pool' }]);
    expect(changed.pairs.map(pair => pair.status)).toEqual(['different-pool', 'removed']);
    expect(() => compareRandomOpportunities(draws, [extra, ...draws])).toThrow(/ambiguous/);
  });

  it('honors the card at creation, the hull floor and the difference between a wrong label and a wrong settlement', () => {
    let state = rules.applyOutpostAction(rules.createInitialOutpostState(), merchant).state;
    const scout = { kind: 'decide', decision: 'scout' } as const;
    state = rules.applyOutpostAction(state, scout).state;
    state = rules.applyOutpostAction(state, scout, { convoyHullDamage: 8 }).state;
    expect(state.hull).toBe(6);
    expect(state.activeEvent?.hullDelta).toBe(-8);
    const expected = rules.acceptedEventHull(state.hull, state.activeEvent!);
    expect(expected).toBe(1);
    const result = rules.applyOutpostAction(state, { kind: 'resolve_event', accept: true }, { convoyHullDamage: 2 });
    expect(result.state.hull).toBe(1);
    const forecast = { field: 'hull', before: 6, expected, shown: -5, after: result.state.hull };
    expect(compareValueForecast(forecast)).toBe('matched');
    expect(compareValueForecast({ ...forecast, shown: -1 })).toBe('display-mismatch');
    expect(compareValueForecast({ ...forecast, after: 2 })).toBe('settlement-mismatch');
    expect(compareValueForecast({ ...forecast, shown: null })).toBe('unknown');
  });

  it('charges the saved quote until restart and uses the edited price on both fresh entry paths', () => {
    const price = projectContent(shop, source, 'base', { intent: '把远征罗盘的价格改为12' });
    expect(price.issues).toEqual([]);
    expect(price.changes).toMatchObject([{ id: 'relic-compass', before: { cost: 15 }, after: { cost: 12 } }]);
    expect(price.links).toContainEqual({ table: 'items', id: 'ember-flask', field: 'requires', target: 'items', key: 'relic-compass' });
    const edit = projectContent(shop, price.candidate, 'priced', { edit: createDial });
    expect(edit.issues).toEqual([]);
    const storage = createMemoryStorage();
    const options = { getStorage: () => storage };
    const previous = rules.createInitialOutpostState(101, { metaCompletedRuns: 1 });
    expect(saves.createOutpostSaveStore(options).save(previous)).toBe(true);
    const game = loadRevision(edit.candidate);
    const adapter = game.createOutpostDevAdapter();
    const tuning = createTuningSession(game.OUTPOST_PARAMETER_SCHEMA);
    expect(tuning.getValue('shop.relic-compass.cost')).toBe(12);
    expect(tuning.set({ 'shop.ember-flask.cost': 11 }).ok).toBe(false);
    const { applyOutpostAction: apply } = game;
    const saved = game.createOutpostSaveStore(options).load().state!;
    expect(saved.shop).toEqual(previous.shop);
    expect(apply(apply(saved, merchant).state, buyCompass).state.gold).toBe(25);
    expect(game.migrateOutpostSaveV1ToV2(previous).shop).toEqual(previous.shop);
    const fresh = apply(saved, { kind: 'restart', seed: 101 }).state;
    expect(fresh.shop.some(item => item.id === dial.id)).toBe(false);
    expect(fresh.shop).toEqual(adapter.scenarios[0]!.createInitialState(101, {}, storage).shop);
    expect(apply(apply(fresh, merchant).state, buyCompass).state.gold).toBe(28);

    const unlocked = game.createInitialOutpostState(101, { metaCompletedRuns: 1 });
    expect(unlocked.shop.filter(item => item.id !== dial.id)).toEqual(previous.shop.map(item =>
      item.id === 'relic-compass' ? { ...item, cost: 12 } : item));
    expect(game.OUTPOST_QUESTS).toEqual(content.OUTPOST_QUESTS);
    const opened = apply(unlocked, merchant).state;
    expect(apply(opened, buyDial).state).toBe(opened);
    const withCompass = apply(opened, buyCompass).state;
    const purchase = apply(withCompass, buyDial);
    expect(purchase.events).toEqual([{ kind: 'item_bagged', itemId: dial.id, cost: 19, bagCount: 2 }]);
    expect(purchase.state).toMatchObject({ gold: 9, score: 105, bag: ['relic-compass', dial.id] });
    expect(apply({ ...purchase.state, gold: 40 }, buyDial).events).toEqual([]);
    const catalog = game.buildOutpostLocales();
    expect(catalog['zh-CN']['item.lunar_dial']).toBe(dial.nameZh);
    expect(catalog['en-US']['item.lunar_dial']).toBe(dial.nameEn);
    expect(game.OUTPOST_ITEMS.find(item => item.id === dial.id)).toMatchObject({ icon: dial.icon, sfx: dial.sfx });
  });

  it('rejects missing or mismatched resources, unavailable prerequisites and conflicting stable IDs', () => {
    for (const [changes, field] of [
      [{ nameZh: ' ' }, 'nameZh'], [{ nameEn: '' }, 'nameEn'], [{ icon: dial.sfx }, 'icon'],
      [{ sfx: 'audio/scratch-bgm.aud' }, 'sfx'], [{ requires: 'removed' }, 'requires'],
      [{ id: 'relic-012' }, 'id'], [{ id: 'compass' }, 'id'], [{ id: 'old-compass' }, 'id'],
      [{ cost: 1.5 }, 'cost'], [{ requires: 'solar-astrolabe', unlockMetaRuns: 0 }, 'unlockMetaRuns'],
      [{ requires: 'aegis-plate', cost: 60 }, 'cost'],
    ] as const) {
      const result = projectContent(shop, source, 'base', { edit: { ...createDial, rows: [{ ...dial, ...changes }] } });
      expect(result.issues).toContainEqual(expect.objectContaining({ field }));
    }
    const loop = projectContent(shop, source, 'base', { edit: { ...createDial, rows: [
      { ...dial, requires: 'moon-key' }, { ...dial, id: 'moon-key', requires: dial.id },
    ] } });
    expect(loop.issues).toContainEqual(expect.objectContaining({ code: 'CYCLIC_REQUIREMENT' }));
    const flask = { target: 'items', where: { id: 'ember-flask' } };
    const change = projectContent(shop, source, 'base', { edit: { ...flask, operation: 'update', changes: { requires: '', cost: 10 } } });
    expect(change.issues.map(issue => issue.code)).toEqual(expect.arrayContaining(['PROTECTED_REQUIREMENT', 'PRICE_ORDER']));
    expect(() => projectContent(shop, source, 'base', { edit: { ...flask, operation: 'delete' } })).toThrow(/FORBIDDEN/u);
  });
});
