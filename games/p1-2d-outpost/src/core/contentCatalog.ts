/**
 * P2 2D Outpost expanded content catalog (Batch 1 stable IDs + Batch 2 expansion).
 * - 3 cross-referenced tables: items (120), events (100), quests (100) = 320 entries.
 * - Full en-US & zh-CN localization dictionaries.
 * - Asset provenance manifest with 2D sprites & audio.
 * Pure, deterministic, ZERO DOM / ZERO Node I/O.
 */
import type { AssetProvenanceManifest, ContentPackSpec } from '@game-kit/plugin-runtime/pure';

export interface OutpostItemDef {
  readonly id: string;
  readonly nameKey: string;
  readonly icon: string;
  readonly sfx: string;
  readonly cost: number;
  readonly scoreBonus: number;
  readonly unlockMetaRuns: number;
  readonly requires: readonly string[];
}

export interface OutpostEventDef {
  readonly id: string;
  readonly titleKey: string;
  readonly rewardGold: number;
  readonly hullDelta: number;
  readonly rewardItemId: string;
}

export interface OutpostQuestDef {
  readonly id: string;
  readonly titleKey: string;
  readonly targetEventId: string;
  readonly rewardItemId: string;
  readonly rewardScore: number;
}

export const OUTPOST_CONTENT_FORMAT_VERSION = 2;
export const OUTPOST_CONTENT_VERSION = 'outpost-c2';

export const BATCH1_STABLE_IDS: Readonly<Record<string, readonly string[]>> = {
  items: ['relic-compass', 'ember-flask', 'aegis-plate', 'starter-vial'],
  events: ['convoy-t2'],
};

export const EXISTING_OUTPOST_ASSETS: readonly string[] = [
  'sprites/outpost-relics.png',
  'sprites/outpost-hull.png',
  'audio/pickup-chime.aud',
  'audio/trade-coin.aud',
];

const BATCH1_ITEMS: readonly OutpostItemDef[] = [
  {
    id: 'relic-compass',
    nameKey: 'item.compass',
    icon: 'sprites/outpost-relics.png',
    sfx: 'audio/pickup-chime.aud',
    cost: 15,
    scoreBonus: 40,
    unlockMetaRuns: 0,
    requires: [],
  },
  {
    id: 'ember-flask',
    nameKey: 'item.flask',
    icon: 'sprites/outpost-relics.png',
    sfx: 'audio/trade-coin.aud',
    cost: 20,
    scoreBonus: 55,
    unlockMetaRuns: 0,
    requires: ['relic-compass'],
  },
  {
    id: 'aegis-plate',
    nameKey: 'item.plate',
    icon: 'sprites/outpost-hull.png',
    sfx: 'audio/trade-coin.aud',
    cost: 25,
    scoreBonus: 70,
    unlockMetaRuns: 0,
    requires: ['ember-flask'],
  },
  {
    id: 'starter-vial',
    nameKey: 'item.starter_vial',
    icon: 'sprites/outpost-relics.png',
    sfx: 'audio/pickup-chime.aud',
    cost: 0,
    scoreBonus: 15,
    unlockMetaRuns: 0,
    requires: [],
  },
];

const BATCH2_ITEMS: readonly OutpostItemDef[] = Array.from({ length: 116 }, (_, idx) => {
  const n = idx + 1;
  const id = `relic-${String(n).padStart(3, '0')}`;
  const prevId = n === 1 ? 'relic-compass' : `relic-${String(n - 1).padStart(3, '0')}`;
  return {
    id,
    nameKey: `item.${id}`,
    icon: n % 2 === 0 ? 'sprites/outpost-hull.png' : 'sprites/outpost-relics.png',
    sfx: n % 2 === 0 ? 'audio/trade-coin.aud' : 'audio/pickup-chime.aud',
    cost: 10 + (n % 25),
    scoreBonus: 25 + (n % 40),
    unlockMetaRuns: n > 100 ? 1 : 0,
    requires: n % 10 === 0 ? [prevId] : [],
  };
});

export const OUTPOST_ITEMS: readonly OutpostItemDef[] = [
  ...BATCH1_ITEMS,
  ...BATCH2_ITEMS,
  {
    id: 'solar-astrolabe',
    nameKey: 'item.solar_astrolabe',
    icon: 'sprites/outpost-relics.png',
    sfx: 'audio/pickup-chime.aud',
    cost: 30,
    scoreBonus: 85,
    unlockMetaRuns: 1,
    requires: ['relic-compass'],
  },
];

const BATCH1_EVENTS: readonly OutpostEventDef[] = [
  {
    id: 'convoy-t2',
    titleKey: 'event.convoy',
    rewardGold: 18,
    hullDelta: -1,
    rewardItemId: 'relic-compass',
  },
];

const BATCH2_EVENTS: readonly OutpostEventDef[] = Array.from({ length: 99 }, (_, idx) => {
  const n = idx + 1;
  const id = `event-${String(n).padStart(3, '0')}`;
  const targetItem = OUTPOST_ITEMS[n % OUTPOST_ITEMS.length]!;
  return {
    id,
    titleKey: `event.${id}`,
    rewardGold: 10 + (n % 20),
    hullDelta: n % 3 === 0 ? -1 : 1,
    rewardItemId: targetItem.id,
  };
});

export const OUTPOST_EVENTS: readonly OutpostEventDef[] = [...BATCH1_EVENTS, ...BATCH2_EVENTS];

export const OUTPOST_QUESTS: readonly OutpostQuestDef[] = Array.from({ length: 100 }, (_, idx) => {
  const n = idx + 1;
  const id = `quest-${String(n).padStart(3, '0')}`;
  const ev = OUTPOST_EVENTS[idx % OUTPOST_EVENTS.length]!;
  const item = OUTPOST_ITEMS[(idx * 3) % OUTPOST_ITEMS.length]!;
  return {
    id,
    titleKey: `quest.${id}`,
    targetEventId: ev.id,
    rewardItemId: item.id,
    rewardScore: 30 + (n % 50),
  };
});

export function buildOutpostLocales(): Readonly<Record<'en-US' | 'zh-CN', Readonly<Record<string, string>>>> {
  const en: Record<string, string> = {
    'item.compass': 'Relic Compass',
    'item.flask': 'Ember Flask',
    'item.plate': 'Aegis Plate',
    'item.starter_vial': 'Starter Vial',
    'item.solar_astrolabe': 'Solar Astrolabe',
    'event.convoy': 'Stranded Convoy',
  };
  const zh: Record<string, string> = {
    'item.compass': '遗物罗盘',
    'item.flask': '余烬烧瓶',
    'item.plate': '神盾装甲',
    'item.starter_vial': '起始药瓶',
    'item.solar_astrolabe': '日晷星盘',
    'event.convoy': '遇险商队',
  };

  for (const item of BATCH2_ITEMS) {
    en[item.nameKey] = `Outpost Relic ${item.id}`;
    zh[item.nameKey] = `前哨遗物 ${item.id}`;
  }
  for (const ev of BATCH2_EVENTS) {
    en[ev.titleKey] = `Frontier Incident ${ev.id}`;
    zh[ev.titleKey] = `边境事件 ${ev.id}`;
  }
  for (const q of OUTPOST_QUESTS) {
    en[q.titleKey] = `Dispatch Contract ${q.id}`;
    zh[q.titleKey] = `调度委托 ${q.id}`;
  }
  return { 'en-US': en, 'zh-CN': zh };
}

export const OUTPOST_ASSET_MANIFEST: AssetProvenanceManifest = {
  formatVersion: 1,
  gameName: 'p1-2d-outpost',
  assets: [
    {
      id: 'outpost-relics-atlas',
      kind: '2d-sprite',
      source: 'Kenney CC0 Tiny Dungeon',
      license: 'CC0-1.0',
      rawFile: 'art/raw/outpost-relics.png',
      importParams: { paletteSnap: true, trim: true, grid: 16 },
      outputPath: 'sprites/outpost-relics.png',
      selectedInBuild: true,
      meta2d: { alphaEdgeClean: true, anchor: [0.5, 0.5], frameCount: 8, clips: ['idle', 'sparkle'] },
    },
    {
      id: 'outpost-hull-atlas',
      kind: '2d-sprite',
      source: 'Kenney CC0 Sci-Fi RTS',
      license: 'CC0-1.0',
      rawFile: 'art/raw/outpost-hull.png',
      importParams: { paletteSnap: true, trim: true, grid: 16 },
      outputPath: 'sprites/outpost-hull.png',
      selectedInBuild: true,
      meta2d: { alphaEdgeClean: true, anchor: [0.5, 1], frameCount: 4, clips: ['idle'] },
    },
    {
      id: 'pickup-chime-sfx',
      kind: 'audio',
      source: 'OpenGameArt CC0 UI Pack',
      license: 'CC0-1.0',
      rawFile: 'art/raw/pickup-chime.wav',
      importParams: { mono: true, rmsDb: -16 },
      outputPath: 'audio/pickup-chime.aud',
      selectedInBuild: true,
    },
    {
      id: 'trade-coin-sfx',
      kind: 'audio',
      source: 'OpenGameArt CC0 RPG Sound',
      license: 'CC0-1.0',
      rawFile: 'art/raw/trade-coin.wav',
      importParams: { mono: true, rmsDb: -16 },
      outputPath: 'audio/trade-coin.aud',
      selectedInBuild: true,
    },
    {
      id: 'scratch-unselected-bgm',
      kind: 'audio',
      source: 'Internal Scratch',
      license: 'CC0-1.0',
      rawFile: 'art/raw/scratch-bgm.wav',
      importParams: { mono: true, rmsDb: -20 },
      outputPath: 'audio/scratch-bgm.aud',
      selectedInBuild: false,
    },
  ],
};

export function buildOutpostContentPack(overrides?: Partial<ContentPackSpec>): ContentPackSpec {
  return {
    formatVersion: OUTPOST_CONTENT_FORMAT_VERSION,
    expectedFormatVersion: OUTPOST_CONTENT_FORMAT_VERSION,
    tables: {
      items: OUTPOST_ITEMS as unknown as readonly Readonly<Record<string, unknown>>[],
      events: OUTPOST_EVENTS as unknown as readonly Readonly<Record<string, unknown>>[],
      quests: OUTPOST_QUESTS as unknown as readonly Readonly<Record<string, unknown>>[],
    },
    crossRefs: [
      { table: 'events', field: 'rewardItemId', targetTable: 'items' },
      { table: 'quests', field: 'targetEventId', targetTable: 'events' },
      { table: 'quests', field: 'rewardItemId', targetTable: 'items' },
    ],
    i18nFields: [
      { table: 'items', field: 'nameKey' },
      { table: 'events', field: 'titleKey' },
      { table: 'quests', field: 'titleKey' },
    ],
    locales: buildOutpostLocales(),
    assetFields: [
      { table: 'items', field: 'icon' },
      { table: 'items', field: 'sfx' },
    ],
    existingAssets: EXISTING_OUTPOST_ASSETS,
    dependencyFields: [{ table: 'items', field: 'requires' }],
    previousStableIds: BATCH1_STABLE_IDS,
    ...overrides,
  };
}
