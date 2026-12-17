import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@game-kit/core';
import {
  createResourceRegistry,
  createSceneManager,
  createVersionedSaveStore,
  reconcileCrossSlotSettlement,
  recordAppliedSettlementId,
} from '@game-kit/plugin-runtime/pure';
import {
  runBatchSimulation,
  validateAssetManifest,
  validateContentPack,
  type AssetProvenanceManifest,
} from '@game-kit/sim-tools';
import { createInitialState, createStarterSaveStore } from '../templates/starter-game/src/core/state';

describe('P2 shared content validator, asset provenance validator, batch simulator & save migration', () => {
  it('validates unique IDs, cross-table refs, i18n, assets, deps/cycles, formatVersion, and stable IDs', () => {
    const baseSpec = {
      formatVersion: 2,
      expectedFormatVersion: 2,
      tables: {
        items: [
          { id: 'item_a', nameKey: 'item.a', icon: 'sprites/a.png', requires: [] },
          { id: 'item_b', nameKey: 'item.b', icon: 'sprites/b.png', requires: ['item_a'] },
        ],
        recipes: [
          { id: 'rec_1', outputItemId: 'item_b', ingredientIds: ['item_a'] },
        ],
        quests: [
          { id: 'q_1', rewardRecipeId: 'rec_1', titleKey: 'quest.1' },
        ],
      },
      crossRefs: [
        { table: 'recipes', field: 'outputItemId', targetTable: 'items' },
        { table: 'recipes', field: 'ingredientIds', targetTable: 'items' },
        { table: 'quests', field: 'rewardRecipeId', targetTable: 'recipes' },
      ],
      i18nFields: [
        { table: 'items', field: 'nameKey' },
        { table: 'quests', field: 'titleKey' },
      ],
      locales: {
        'en-US': { 'item.a': 'A', 'item.b': 'B', 'quest.1': 'Q1' },
        'zh-CN': { 'item.a': '甲', 'item.b': '乙', 'quest.1': '任务1' },
      },
      assetFields: [{ table: 'items', field: 'icon' }],
      existingAssets: ['sprites/a.png', 'sprites/b.png'],
      dependencyFields: [{ table: 'items', field: 'requires' }],
      previousStableIds: { items: ['item_a'] },
    };

    const clean = validateContentPack(baseSpec);
    expect(clean.ok).toBe(true);
    expect(clean.totalEntries).toBe(4);

    // Deliberately delete a referenced asset and break refs/i18n/cycles/stable IDs
    const broken = validateContentPack({
      ...baseSpec,
      formatVersion: 1,
      tables: {
        ...baseSpec.tables,
        items: [
          { id: 'item_b', nameKey: 'item.b', icon: 'sprites/b.png', requires: ['item_c'] },
          { id: 'item_c', nameKey: 'item.missing', icon: 'sprites/missing.png', requires: ['item_b'] },
        ],
      },
      existingAssets: ['sprites/a.png'], // sprites/b.png deleted!
    });

    expect(broken.ok).toBe(false);
    const codes = new Set(broken.issues.map((i) => i.code));
    expect(codes.has('invalid_format_version')).toBe(true);
    expect(codes.has('removed_stable_id')).toBe(true);
    expect(codes.has('broken_ref')).toBe(true);
    expect(codes.has('missing_i18n')).toBe(true);
    expect(codes.has('cyclic_dep')).toBe(true);
    // Pinpoints exact table, entryId, and field for deleted asset
    const deletedAssetIssue = broken.issues.find(
      (i) => i.code === 'missing_asset' && i.target === 'sprites/b.png',
    );
    expect(deletedAssetIssue).toBeDefined();
    expect(deletedAssetIssue?.table).toBe('items');
    expect(deletedAssetIssue?.entryId).toBe('item_b');
    expect(deletedAssetIssue?.field).toBe('icon');
  });

  it('validates 2D/3D asset provenance manifest and detects unselected assets leaking into build', () => {
    const manifest: AssetProvenanceManifest = {
      formatVersion: 1,
      gameName: 'p2-demo',
      assets: [
        {
          id: 'hero-2d',
          kind: '2d-sprite',
          source: 'Kenney CC0',
          license: 'CC0-1.0',
          rawFile: 'art/raw/hero.png',
          importParams: { paletteSnap: true, trim: true },
          outputPath: 'sprites/hero.png',
          selectedInBuild: true,
          meta2d: { alphaEdgeClean: true, anchor: [0.5, 1], frameCount: 6, clips: ['idle', 'walk'] },
        },
        {
          id: 'explorer-3d',
          kind: '3d-model',
          source: 'Procedural GLB',
          license: 'MIT',
          rawFile: 'art/raw/explorer.glb',
          importParams: { unitScale: 1 },
          outputPath: 'models/explorer.glb',
          selectedInBuild: true,
          meta3d: {
            scale: 1,
            materials: ['mat_body'],
            textures: ['tex_checker'],
            skeleton: 'armature_root',
            clips: ['idle', 'run'],
            colliderProxy: 'capsule',
          },
        },
        {
          id: 'unused-sfx',
          kind: 'audio',
          source: 'OGA CC0',
          license: 'CC0-1.0',
          rawFile: 'art/raw/unused.wav',
          importParams: { rmsDb: -16 },
          outputPath: 'audio/unused.aud',
          selectedInBuild: false,
        },
      ],
    };

    const ok = validateAssetManifest(manifest, {
      packagedPaths: ['sprites/hero.png', 'models/explorer.glb'],
    });
    expect(ok.ok).toBe(true);
    expect(ok.selectedCount).toBe(2);

    const leaked = validateAssetManifest(manifest, {
      packagedPaths: ['sprites/hero.png', 'models/explorer.glb', 'audio/unused.aud'],
    });
    expect(leaked.ok).toBe(false);
    expect(leaked.issues.some((i) => i.field === 'packagedPaths' && i.message.includes('audio/unused.aud'))).toBe(true);

    const missingSelected = validateAssetManifest(manifest, {
      packagedPaths: ['sprites/hero.png'],
    });
    expect(missingSelected.ok).toBe(false);
    expect(missingSelected.issues.some((i) => i.message.includes('models/explorer.glb'))).toBe(true);
  });

  it('runs headless batch simulation, captures anomaly seeds/inputs/checkpoints, and flags unreachable content', () => {
    interface SimState { readonly seed: number; readonly step: number; readonly score: number; readonly visited: readonly string[] }
    const report = runBatchSimulation<SimState, 'inc' | 'boom', { step: number; score: number }>({
      gameVersion: '0.2.0',
      contentVersion: 'c2',
      seeds: [1, 2, 3, 4, 5],
      maxStepsPerRun: 4,
      createInitialState: (seed) => ({ seed, step: 0, score: 0, visited: ['content_a'] }),
      applyAction: (s, a) =>
        a === 'boom'
          ? { ...s, step: s.step + 1, score: -999 }
          : { ...s, step: s.step + 1, score: s.score + 10, visited: [...s.visited, 'content_b'] },
      decideAction: (s, idx) => (s.seed === 4 && idx === 2 ? 'boom' : 'inc'),
      detectAnomaly: (s) => (s.score < 0 ? 'negative_score' : null),
      snapshotCheckpoint: (s) => ({ step: s.step, score: s.score }),
      extractMetrics: (s) => ({ score: s.score }),
      extractVisitedContent: (s) => s.visited,
      allContentIds: ['content_a', 'content_b', 'content_unreachable'],
    });

    expect(report.runs).toBe(5);
    expect(report.anomalyCount).toBe(1);
    expect(report.anomalies[0]?.seed).toBe(4);
    expect(report.anomalies[0]?.stepIndex).toBe(3);
    expect(report.anomalies[0]?.inputs).toEqual(['inc', 'inc', 'boom']);
    expect(report.anomalies[0]?.checkpoint).toEqual({ step: 3, score: -999 });
    expect(report.unreachableContentIds).toEqual(['content_unreachable']);
    expect(report.metrics.score?.max).toBe(40);
  });

  it('preserves raw save on failed migration and refuses to overwrite incompatible future save', () => {
    const storage = createMemoryStorage();
    const rawV1 = JSON.stringify({ formatVersion: 1, gameVersion: '0.1.0', contentVersion: 'c1', state: { bad: true } });
    storage.setItem('p2.save', rawV1);

    const store = createVersionedSaveStore<{ readonly ok: true }>({
      key: 'p2.save',
      formatVersion: 2,
      gameVersion: '0.2.0',
      contentVersion: 'c2',
      migrations: {
        1: () => {
          throw new Error('migration boom');
        },
      },
      validate: (c) => (c && typeof c === 'object' && (c as { ok?: unknown }).ok === true ? { ok: true } : null),
      getStorage: () => storage,
    });

    const loaded = store.load();
    expect(loaded.status).toBe('corrupt');
    expect(storage.getItem('p2.save')).toBe(rawV1);
    expect(store.save({ ok: true })).toBe(false);

    // Future version save
    const rawV9 = JSON.stringify({ formatVersion: 9, gameVersion: '9.0.0', contentVersion: 'c9', state: { ok: true } });
    storage.setItem('p2.save', rawV9);
    expect(store.load().status).toBe('incompatible_future');
    expect(store.save({ ok: true })).toBe(false);
    expect(storage.getItem('p2.save')).toBe(rawV9);
  });

  it('rolls back partial SceneManager enter() on error and drains all cleanups/resources even when one throws', async () => {
    const sm = createSceneManager();
    const cleaned: string[] = [];
    await expect(
      sm.enter({
        id: 'failing-scene',
        enter(ctx) {
          ctx.onExit(() => {
            cleaned.push('first');
          });
          ctx.onExit(() => {
            cleaned.push('second');
          });
          throw new Error('enter failed');
        },
      }),
    ).rejects.toThrow('enter failed');
    expect(cleaned).toEqual(['second', 'first']);
    expect(sm.currentSceneId()).toBeNull();

    // ResourceScope releaseAll continues releasing remaining resources even if one dispose throws
    const registry = createResourceRegistry();
    const scope = registry.createScope('s1');
    const disposedKeys: string[] = [];
    await scope.acquire({
      key: 'res-a',
      load: () => 'A',
      dispose: () => {
        disposedKeys.push('res-a');
      },
    });
    await scope.acquire({
      key: 'res-b',
      load: () => 'B',
      dispose: () => {
        disposedKeys.push('res-b');
        throw new Error('dispose-b failed');
      },
    });
    await expect(scope.releaseAll()).rejects.toThrow('dispose-b failed');
    expect(disposedKeys).toEqual(['res-b', 'res-a']);
    expect(registry.stats().liveKeys).toEqual([]);
  });

  it('protects corrupt saves in starter-game template save store', () => {
    const storage = createMemoryStorage();
    storage.setItem('starter.save.v1', '{corrupt-json');
    const store = createStarterSaveStore({ key: 'starter.save.v1', getStorage: () => storage });
    expect(store.load().status).toBe('corrupt');
    expect(store.save(createInitialState(42))).toBe(false);
    expect(storage.getItem('starter.save.v1')).toBe('{corrupt-json');
  });

  it('reconciles cross-slot settlements idempotently across meta failure, run-confirm failure, and bounded history', () => {
    let applied: readonly string[] = [];
    let metaTokens = 0;
    let pending: { readonly settlementId: string; readonly tokens: number } | null = {
      settlementId: 'run-1:settle',
      tokens: 15,
    };

    // 1. Meta write fails (e.g. corrupt meta slot) -> run remains pending, zero reward granted
    const failedMeta = reconcileCrossSlotSettlement({
      pending,
      isApplied: (id) => applied.includes(id),
      applyToMeta: () => false,
      confirmInRun: () => {
        pending = null;
        return true;
      },
    });
    expect(failedMeta.status).toBe('meta_write_failed');
    expect(pending).not.toBeNull();
    expect(metaTokens).toBe(0);

    // 2. Meta succeeds, run confirm fails -> meta committed once, run still pending for retry
    const failedConfirm = reconcileCrossSlotSettlement({
      pending,
      isApplied: (id) => applied.includes(id),
      applyToMeta: (s) => {
        metaTokens += s.tokens;
        applied = recordAppliedSettlementId(applied, s.settlementId, 3);
        return true;
      },
      confirmInRun: () => false,
    });
    expect(failedConfirm.status).toBe('run_confirm_failed');
    expect(metaTokens).toBe(15);
    expect(pending).not.toBeNull();

    // 3. Retry after restart -> already_applied skips applyToMeta and clears pending without double-granting
    const retried = reconcileCrossSlotSettlement({
      pending,
      isApplied: (id) => applied.includes(id),
      applyToMeta: (s) => {
        metaTokens += s.tokens;
        return true;
      },
      confirmInRun: () => {
        pending = null;
        return true;
      },
    });
    expect(retried.status).toBe('already_applied');
    expect(metaTokens).toBe(15);
    expect(pending).toBeNull();

    // 4. Bounded settlement history keeps most recent entries
    let hist: readonly string[] = [];
    for (const id of ['s1', 's2', 's3', 's4', 's3']) {
      hist = recordAppliedSettlementId(hist, id, 3);
    }
    expect(hist).toEqual(['s2', 's3', 's4']);
  });
});
