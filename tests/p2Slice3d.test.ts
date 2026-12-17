import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@game-kit/core';
import {
  createVersionedSaveStore,
  validateAssetManifest,
  type AssetProvenanceManifest,
} from '@game-kit/plugin-runtime/pure';
import {
  createInitialExplorerState,
  migrateExplorerSaveV1ToV2,
  stepExplorer,
  validateExplorerState,
  type ExplorerState,
} from '../experiments/p1-3d-explorer/src/core/explorerState';

describe('P2 3D Explorer: 3-zone traversal, v1->v2 save migration & 3D asset provenance manifest', () => {
  it('traverses courtyard -> sanctum -> observatory and collects star-lens without duplication', () => {
    let state = createInitialExplorerState(303);
    // Walk right 210 steps @ 20ms (speed 6 -> 0.12m/step -> x = 25.2 in observatory)
    for (let i = 0; i < 210; i += 1) {
      state = stepExplorer(state, { kind: 'step', moveX: 1, moveZ: 0, yawDelta: 0, stepSec: 0.02 }).state;
    }
    expect(state.zone).toBe('observatory');
    state = stepExplorer(state, { kind: 'interact' }).state;
    state = stepExplorer(state, { kind: 'interact' }).state;
    expect(state.bag).toEqual(['star-lens']);
    expect(state.collectedItemIds).toEqual(['star-lens']);
  });

  it('upgrades a v1 3D save with renamed item, removed item, and invalid zone, then continues exploration', () => {
    const storage = createMemoryStorage();
    const v1Save = {
      formatVersion: 1,
      gameVersion: '0.1.0',
      contentVersion: 'explorer-c1',
      state: {
        seed: 303,
        tick: 42,
        zone: 'deleted-cavern',
        x: 2.5,
        z: 0,
        cameraYaw: 0,
        bag: ['old-sun-shard', 'deleted-key'],
        collectedItemIds: ['old-sun-shard', 'deleted-key'],
        shrineActivated: false,
        objectiveCompleted: false,
        triggerCount: 0,
      },
    };
    storage.setItem('explorer.p2.save', JSON.stringify(v1Save));

    const store = createVersionedSaveStore<ExplorerState>({
      key: 'explorer.p2.save',
      formatVersion: 2,
      gameVersion: '0.2.0',
      contentVersion: 'explorer-c2',
      migrations: { 1: migrateExplorerSaveV1ToV2 },
      validate: validateExplorerState,
      getStorage: () => storage,
    });

    const loaded = store.load();
    expect(loaded.status).toBe('migrated');
    expect(loaded.state?.zone).toBe('courtyard');
    expect(loaded.state?.bag).toEqual(['sun-shard']);
    expect(loaded.state?.collectedItemIds).toEqual(['sun-shard']);

    // Continue moving forward after migration
    const stepped = stepExplorer(loaded.state!, { kind: 'step', moveX: 1, moveZ: 0, yawDelta: 0, stepSec: 0.02 });
    expect(stepped.state.tick).toBe(43);
    expect(stepped.state.x).toBeGreaterThan(2.5);
  });

  it('validates 3D asset provenance manifest (scale, materials, textures, skeleton, clips, colliderProxy)', () => {
    const manifest: AssetProvenanceManifest = {
      formatVersion: 1,
      gameName: 'p1-3d-explorer',
      assets: [
        {
          id: 'explorer-avatar',
          kind: '3d-model',
          source: 'Procedural Rigged GLB',
          license: 'MIT',
          rawFile: 'art/raw/explorer.glb',
          importParams: { unitScale: 1, yUp: true },
          outputPath: 'models/explorer.glb',
          selectedInBuild: true,
          meta3d: {
            scale: 1,
            materials: ['mat_suit'],
            textures: ['tex_stone_shared'],
            skeleton: 'rig_root',
            clips: ['idle', 'run'],
            colliderProxy: 'capsule',
          },
        },
      ],
    };
    const res = validateAssetManifest(manifest, { packagedPaths: ['models/explorer.glb'] });
    expect(res.ok).toBe(true);
  });
});
