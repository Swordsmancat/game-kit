import type { ContentDocument, ContentIssue, ProjectContent } from '@game-kit/plugin-dev-console/pure';
import {
  EXISTING_OUTPOST_ASSETS, OUTPOST_ASSET_MANIFEST, PUBLISHED_SHOP_IDS, ROTATING_ITEMS, SHOP_ROWS, shopNameKey,
} from '../core/contentCatalog';
import { MERCHANT_OPENING_GOLD, MAX_SHOP_GOLD } from '../core/outpostState';

const domain = 'outpost-shop/v1';
const maxChanges = 16;
const costBounds = { min: 1, max: 60, integer: true } as const;
const shippedRules: Record<typeof PUBLISHED_SHOP_IDS[number], readonly [string, number]> = {
  'relic-compass': ['', 0], 'ember-flask': ['relic-compass', 0], 'aegis-plate': ['ember-flask', 0],
  'solar-astrolabe': ['relic-compass', 1],
};
const reservedIds = new Set(['starter-vial', 'legacy-flask', 'old-compass', 'constructor', 'prototype',
  ...ROTATING_ITEMS.map(item => item.id)]);
const assets = (kind: '2d-sprite' | 'audio') => OUTPOST_ASSET_MANIFEST.assets
  .filter(asset => asset.kind === kind && asset.selectedInBuild && EXISTING_OUTPOST_ASSETS.includes(asset.outputPath))
  .map(asset => asset.outputPath);
const resources = { icon: assets('2d-sprite'), sfx: assets('audio') };

function validateShop(catalog: ContentDocument): ContentIssue[] {
  const rows = catalog.tables.items ?? [];
  const items = new Map(rows.map(row => [row.id, row]));
  const issues: ContentIssue[] = [];
  const names = new Set<string>();
  for (const row of rows) {
    const id = String(row.id);
    const problem = (code: string, field: string, expected: string, actual: unknown = row[field]) =>
      issues.push({ code, table: 'items', id, field, expected, actual });
    const published = PUBLISHED_SHOP_IDS.find(key => key === id);
    if (published) {
      const [requires, runs] = shippedRules[published];
      if (row.requires !== requires) problem('PROTECTED_REQUIREMENT', 'requires', requires || 'empty string');
      if (row.unlockMetaRuns !== runs) problem('PROTECTED_UNLOCK', 'unlockMetaRuns', String(runs));
    } else if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u.test(id) || reservedIds.has(id)) {
      problem('RESERVED_ID', 'id', 'new kebab-case ID outside starter, rotation and legacy save IDs');
    }
    const key = shopNameKey(id);
    if (names.has(key)) problem('DUPLICATE_LOCALE_KEY', 'id', 'distinct item locale key', key);
    names.add(key);
    for (const field of ['nameZh', 'nameEn'] as const) {
      if (typeof row[field] !== 'string' || !row[field].trim()) problem('MISSING_LOCALE', field, 'nonempty localized name');
    }
    for (const field of ['icon', 'sfx'] as const) {
      if (!resources[field].includes(String(row[field]))) problem('INVALID_ASSET', field, resources[field].join(' | '));
    }
    if (id === 'relic-compass') {
      const flask = items.get('ember-flask');
      if (flask && Number(row.cost) > Number(flask.cost)) problem('PRICE_ORDER', 'cost', `<= ember-flask (${flask.cost})`);
      if (Number(row.cost) > MERCHANT_OPENING_GOLD) problem('OPENING_COST', 'cost', `<= merchant opening gold (${MERCHANT_OPENING_GOLD})`);
    }
    const prerequisite = items.get(row.requires);
    if (prerequisite && Number(prerequisite.unlockMetaRuns) > Number(row.unlockMetaRuns)) {
      problem('LOCKED_REQUIREMENT', 'unlockMetaRuns', `>= ${row.requires} unlock (${prerequisite.unlockMetaRuns})`);
    }
    // The last decision settles immediately. The entire chain must fit before that decision.
    let total = Number(row.cost);
    let next = prerequisite;
    const path = new Set([id]);
    while (next) {
      if (path.has(String(next.id))) {
        problem('CYCLIC_REQUIREMENT', 'requires', 'acyclic item prerequisites');
        break;
      }
      path.add(String(next.id));
      total += Number(next.cost);
      next = items.get(next.requires);
    }
    if (total > MAX_SHOP_GOLD) problem('UNREACHABLE_PRICE', 'cost', `chain cost <= ${MAX_SHOP_GOLD} gold`, total);
  }
  return issues;
}

export const shopContent: ProjectContent = {
  source: 'src/core/shop.json', domain, maxChanges,
  tables: {
    items: {
      schema: {
        key: 'id',
        facts: { id: 'string', nameZh: 'string', nameEn: 'string', cost: 'number', scoreBonus: 'number',
          unlockMetaRuns: 'number', requires: 'string', icon: 'string', sfx: 'string' },
        terms: {
          names: ['商品', '物品'],
          facts: {
            id: { values: Object.fromEntries(SHOP_ROWS.map(({ id, nameZh, nameEn }) => [id,
              [nameZh, nameEn].filter(name => name?.trim()).map(name => name.replace(/\s+/gu, ''))
                .concat(id === 'relic-compass' ? ['远征罗盘', '罗盘'] : [])])) },
            cost: { names: ['价格', '售价'], unit: '金币', asc: ['最便宜'], desc: ['最贵'] },
            unlockMetaRuns: { names: ['解锁局数'], unit: '局' },
          },
        },
      },
      fields: {
        id: { description: 'Stable kebab-case item ID. Only set on creation.' },
        nameZh: { writable: true, description: 'zh-CN shop name' },
        nameEn: { writable: true, description: 'en-US shop name' },
        cost: { writable: true, ...costBounds, description: 'Gold. Compass must be affordable for merchant and cost no more than flask.' },
        scoreBonus: { writable: true, min: 0, max: 10000, integer: true },
        unlockMetaRuns: { writable: true, min: 0, max: 1000, integer: true, description: 'Completed runs before offering. Published unlocks are fixed.' },
        requires: { writable: true, references: 'items', optional: true,
          description: 'Required bag item ID or empty string. Published prerequisites are fixed.' },
        icon: { writable: true, description: resources.icon.join(' | ') },
        sfx: { writable: true, description: resources.sfx.join(' | ') },
      },
      requiredIds: PUBLISHED_SHOP_IDS, create: true, delete: true,
      consumers: ['src/core/contentCatalog.ts', 'src/core/outpostState.ts', 'src/core/saveMigration.ts',
        'src/dev/adapter.ts', 'src/main.ts', 'src/ui/outpostView.ts'],
      checks: ['Merchant seed 101, verify price and gold, reject missing prerequisites and repeat purchases',
        'Complete a run and restart to check unlocks. Saved offers retain their original price.',
        'Check both locales and selected sprite/audio paths. Verify the outpost-buy replay.'],
    },
  },
  actions: [{ kind: 'cost', semantic: {
    aliases: ['调整售价', '调整价格'],
    patterns: ['把{target}的价格{value}', '把{target}的售价{value}', '将{target}的价格{value}', '将{target}的售价{value}'],
    target: { domain, kind: 'items', parameter: 'id', maxTargets: maxChanges },
    parameters: { value: { type: 'number', relativeTo: 'cost', ...costBounds } },
  } }],
  validate: validateShop,
};
