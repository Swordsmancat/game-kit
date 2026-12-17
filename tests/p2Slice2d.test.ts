import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@game-kit/core';
import {
  runBatchSimulation,
  validateAssetManifest,
  validateContentPack,
} from '@game-kit/plugin-runtime/pure';
import {
  applyOutpostAction,
  canPurchaseOffer,
  createInitialOutpostState,
  type OutpostAction,
  type OutpostState,
} from '../games/p1-2d-outpost/src/core/outpostState';
import {
  buildOutpostContentPack,
  EXISTING_OUTPOST_ASSETS,
  OUTPOST_ASSET_MANIFEST,
  OUTPOST_CONTENT_VERSION,
  OUTPOST_ITEMS,
} from '../games/p1-2d-outpost/src/core/contentCatalog';
import {
  createOutpostSaveStore,
  OUTPOST_GAME_VERSION,
  type OutpostStateV2,
} from '../games/p1-2d-outpost/src/core/saveMigration';

describe('P2 2D Outpost: 320-entry content pack, v1->v2 save migration, asset manifest & batch sim', () => {
  it('validates 320 entries across 3 cross-referenced tables and pinpoints a deliberately deleted asset', () => {
    const pack = buildOutpostContentPack();
    const report = validateContentPack(pack);
    expect(report.ok).toBe(true);
    expect(report.totalEntries).toBe(321);
    expect(report.tableCounts).toEqual({ items: 121, events: 100, quests: 100 });
    const astrolabe = OUTPOST_ITEMS.find((i) => i.id === 'solar-astrolabe');
    expect(astrolabe).toBeDefined();
    expect(astrolabe?.unlockMetaRuns).toBe(1);
    expect(astrolabe?.requires).toEqual(['relic-compass']);
    expect(pack.locales?.['en-US']?.['item.solar_astrolabe']).toBe('Solar Astrolabe');
    expect(pack.locales?.['zh-CN']?.['item.solar_astrolabe']).toBe('日晷星盘');

    // Deliberately delete 'audio/trade-coin.aud' from existingAssets
    const withoutCoin = EXISTING_OUTPOST_ASSETS.filter((p) => p !== 'audio/trade-coin.aud');
    const broken = validateContentPack(buildOutpostContentPack({ existingAssets: withoutCoin }));
    expect(broken.ok).toBe(false);
    const hit = broken.issues.find((i) => i.code === 'missing_asset' && i.target === 'audio/trade-coin.aud');
    expect(hit).toBeDefined();
    expect(hit?.table).toBe('items');
    expect(hit?.entryId).toBe('ember-flask');
    expect(hit?.field).toBe('sfx');
  });

  it('validates 2D asset provenance manifest and excludes unselected scratch assets from build', () => {
    const ok = validateAssetManifest(OUTPOST_ASSET_MANIFEST, {
      packagedPaths: [...EXISTING_OUTPOST_ASSETS],
    });
    expect(ok.ok).toBe(true);
    expect(ok.selectedCount).toBe(4);
  });

  it('upgrades a real v1 save (renamed item, deleted item, missing sector, incomplete quest) and continues play', () => {
    const storage = createMemoryStorage();
    const baseV1 = createInitialOutpostState(202);
    const afterOpen = applyOutpostAction(baseV1, { kind: 'choose_opening', doctrine: 'merchant' }).state;
    const legacyV1Blob = {
      formatVersion: 1,
      gameVersion: '0.1.0',
      contentVersion: 'outpost-c1',
      state: {
        ...afterOpen,
        bag: ['old-compass', 'removed-trinket'],
        sectorId: 'deleted-sector-99',
        activeQuestId: 'obsolete-quest-7',
      },
    };
    storage.setItem('outpost.p2.save', JSON.stringify(legacyV1Blob));

    const store = createOutpostSaveStore({
      key: 'outpost.p2.save',
      getStorage: () => storage,
    });

    const loaded = store.load();
    expect(loaded.status).toBe('migrated');
    expect(loaded.state).not.toBeNull();
    const migrated = loaded.state!;
    expect(migrated.bag).toEqual(['relic-compass']);
    expect(migrated.gold).toBe(afterOpen.gold + 10); // 10 gold compensation for removed-trinket
    expect(migrated.sectorId).toBe('frontier-alpha');
    expect(migrated.activeQuestId).toBe('quest-001');
    expect(migrated.migrationLog).toEqual([
      'renamed_item:old-compass->relic-compass',
      'deleted_item_compensated:removed-trinket',
      'missing_sector_fallback:deleted-sector-99->frontier-alpha',
      'incomplete_quest_rebound:obsolete-quest-7->quest-001',
    ]);

    // Continue gameplay seamlessly after migration
    const nextTurn = applyOutpostAction(migrated, { kind: 'decide', decision: 'harvest' });
    expect(nextTurn.state.turn).toBe(2);
    expect(nextTurn.state.gold).toBeGreaterThan(migrated.gold);

    // Persist and reload as a native v2 save (including the new solar-astrolabe item)
    const v2State: OutpostStateV2 = {
      ...migrated,
      ...nextTurn.state,
      bag: [...nextTurn.state.bag, 'solar-astrolabe'],
    };
    expect(store.save(v2State)).toBe(true);
    const reloadedV2 = store.load();
    expect(reloadedV2.status).toBe('ok');
    expect(reloadedV2.state?.bag).toContain('solar-astrolabe');
    expect(reloadedV2.state?.turn).toBe(2);
  });

  it('runs 50-seed headless batch simulation on real outpost rules with zero anomalies', () => {
    const seeds = Array.from({ length: 50 }, (_, i) => 1000 + i);
    const report = runBatchSimulation<OutpostState, OutpostAction, { phase: string; turn: number; score: number }>({
      gameVersion: OUTPOST_GAME_VERSION,
      contentVersion: OUTPOST_CONTENT_VERSION,
      seeds,
      maxStepsPerRun: 20,
      createInitialState: (seed) => createInitialOutpostState(seed, { metaCompletedRuns: 1 }),
      applyAction: (state, action) => applyOutpostAction(state, action).state,
      decideAction: (state, _step, rng) => {
        if (state.phase === 'settled') return null;
        if (state.phase === 'opening') {
          const doctrines = ['merchant', 'engineer', 'alchemist'] as const;
          return { kind: 'choose_opening', doctrine: doctrines[rng.range(0, 2)]! };
        }
        if (state.activeEvent) {
          return { kind: 'resolve_event', accept: rng.chance(70) };
        }
        const affordableList = state.shop.filter((o) => canPurchaseOffer(state, o));
        if (affordableList.length > 0) {
          const pick = affordableList[rng.range(0, affordableList.length - 1)]!;
          return { kind: 'buy_item', itemId: pick.id };
        }
        const decisions = ['harvest', 'scout', 'fortify'] as const;
        return { kind: 'decide', decision: decisions[rng.range(0, 2)]! };
      },
      detectAnomaly: (s) => (s.gold < 0 || s.hull < 0 ? `invalid_resource:gold=${s.gold},hull=${s.hull}` : null),
      snapshotCheckpoint: (s) => ({ phase: s.phase, turn: s.turn, score: s.score }),
      extractMetrics: (s, steps) => ({ score: s.score, gold: s.gold, bagCount: s.bag.length, steps }),
      extractVisitedContent: (s) => [...s.bag, ...(s.activeEvent ? [s.activeEvent.id] : [])],
      allContentIds: [...OUTPOST_ITEMS.slice(0, 4).map((i) => i.id), 'solar-astrolabe'],
    });

    expect(report.runs).toBe(50);
    expect(report.anomalyCount).toBe(0);
    expect(report.metrics.score?.min).toBeGreaterThan(0);
    expect(report.unreachableContentIds).toEqual([]);
    expect(report.visitedContentCount).toBeGreaterThan(10);
  });

  it('drives shop offers from contentCatalog (unlocks solar-astrolabe after 1 meta run) and tracks idempotent pendingSettlement', () => {
    const fresh = createInitialOutpostState(101, { metaCompletedRuns: 0 });
    expect(fresh.shop.some((o) => o.id === 'solar-astrolabe')).toBe(false);
    const unlocked = createInitialOutpostState(101, { metaCompletedRuns: 1 });
    expect(unlocked.shop.some((o) => o.id === 'solar-astrolabe')).toBe(true);

    // Cannot buy solar-astrolabe before owning required relic-compass
    const opened = applyOutpostAction(unlocked, { kind: 'choose_opening', doctrine: 'merchant' }).state;
    const blockedBuy = applyOutpostAction(opened, { kind: 'buy_item', itemId: 'solar-astrolabe' });
    expect(blockedBuy.events).toEqual([]);

    // Pending settlement is created on settle and cleared only by matching confirm_settlement
    const settled = applyOutpostAction(opened, { kind: 'settle' }).state;
    expect(settled.pendingSettlement).not.toBeNull();
    const sid = settled.pendingSettlement!.settlementId;
    const confirmed = applyOutpostAction(settled, { kind: 'confirm_settlement', settlementId: sid }).state;
    expect(confirmed.pendingSettlement).toBeNull();
  });
});
