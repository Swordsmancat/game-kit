import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@game-kit/core';
import {
  createFixedStepClock,
  createVersionedSaveStore,
} from '@game-kit/plugin-runtime/pure';
import {
  replayRepro,
  type ReproRecord,
} from '@game-kit/sim-tools';
import {
  createInitialExplorerState,
  stepExplorer,
  validateExplorerState,
  type ExplorerInput,
  type ExplorerState,
} from '../experiments/p1-3d-explorer/src/core/explorerState';

describe('P1 3D Zone Explorer vertical slice: headless repro, low-FPS safety & save recovery', () => {
  it('verifies unified repro (3D item picked up mid-animation exit) and full cross-zone objective loop headlessly', () => {
    const moveRightSteps: Array<{ input: ExplorerInput }> = Array.from({ length: 25 }, () => ({
      input: { kind: 'step', moveX: 1, moveZ: 0, yawDelta: 0, stepSec: 0.02 },
    }));
    const crossToShrineSteps: Array<{ input: ExplorerInput }> = Array.from({ length: 75 }, () => ({
      input: { kind: 'step', moveX: 1, moveZ: 0, yawDelta: 0, stepSec: 0.02 },
    }));
    const returnToAltarSteps: Array<{ input: ExplorerInput }> = Array.from({ length: 125 }, () => ({
      input: { kind: 'step', moveX: -1, moveZ: 0, yawDelta: 0, stepSec: 0.02 },
    }));

    const repro: ReproRecord<
      ExplorerState,
      ExplorerInput,
      { readonly zone: string; readonly bagCount: number; readonly shrine: boolean; readonly done: boolean }
    > = {
      gameVersion: '0.1.0',
      contentVersion: 'explorer-c1',
      sceneId: 'explorer-courtyard',
      seed: 303,
      initialState: createInitialExplorerState(303),
      steps: [
        ...moveRightSteps,
        { input: { kind: 'interact' } },
        // Duplicate interact right after pickup must NOT double-bag the item.
        { input: { kind: 'interact' } },
        ...crossToShrineSteps,
        ...returnToAltarSteps,
      ],
      checkpoints: [
        { stepIndex: 26, value: { zone: 'courtyard', bagCount: 1, shrine: false, done: false } },
        { stepIndex: 27, value: { zone: 'courtyard', bagCount: 1, shrine: false, done: false } },
        { stepIndex: 102, value: { zone: 'sanctum', bagCount: 1, shrine: true, done: false } },
        { stepIndex: 227, value: { zone: 'courtyard', bagCount: 1, shrine: true, done: true } },
      ],
    };

    const res = replayRepro(
      repro,
      (state, input) => stepExplorer(state, input).state,
      (s) => ({
        zone: s.zone,
        bagCount: s.bag.length,
        shrine: s.shrineActivated,
        done: s.objectiveCompleted,
      }),
    );

    expect(res.ok).toBe(true);
    expect(res.firstDivergence).toBeNull();
    expect(res.finalState.bag).toEqual(['sun-shard']);
    expect(res.finalState.collectedItemIds).toEqual(['sun-shard']);
    expect(res.finalState.triggerCount).toBe(2);
  });

  it('produces identical movement/trigger results at low FPS (100ms frames) vs 50Hz and prevents item respawn after save/reload', () => {
    const runWithFrameDelta = (frameMs: number): ExplorerState => {
      const clock = createFixedStepClock({ stepMs: 20, maxCatchUpSteps: 5 });
      let state = createInitialExplorerState(303);
      // 500ms moving right -> reaches x=3.0 (sun-shard)
      let elapsed = 0;
      while (elapsed < 500) {
        const dt = Math.min(frameMs, 500 - elapsed);
        clock.advance(dt, (_step, stepSec) => {
          state = stepExplorer(state, { kind: 'step', moveX: 1, moveZ: 0, yawDelta: 0, stepSec }).state;
        });
        elapsed += dt;
      }
      state = stepExplorer(state, { kind: 'interact' }).state;

      // Save & reload mid-run
      const storage = createMemoryStorage();
      const store = createVersionedSaveStore<ExplorerState>({
        key: 'explorer.save',
        formatVersion: 1,
        gameVersion: '0.1.0',
        contentVersion: 'explorer-c1',
        validate: validateExplorerState,
        getStorage: () => storage,
      });
      expect(store.save(state)).toBe(true);
      const reloaded = store.load();
      expect(reloaded.status).toBe('ok');
      state = reloaded.state!;

      // Interacting again at x=3.0 after reload must NOT respawn or re-collect sun-shard
      state = stepExplorer(state, { kind: 'interact' }).state;
      expect(state.bag).toEqual(['sun-shard']);

      // 1500ms moving right -> crosses into sanctum & activates shrine strictly once
      elapsed = 0;
      while (elapsed < 1500) {
        const dt = Math.min(frameMs, 1500 - elapsed);
        clock.advance(dt, (_step, stepSec) => {
          state = stepExplorer(state, { kind: 'step', moveX: 1, moveZ: 0, yawDelta: 0, stepSec }).state;
        });
        elapsed += dt;
      }
      return state;
    };

    const smooth = runWithFrameDelta(20);
    const lowFps = runWithFrameDelta(100);
    expect(lowFps).toEqual(smooth);
    expect(lowFps.shrineActivated).toBe(true);
    expect(lowFps.triggerCount).toBe(1);
  });
});
