import { describe, expect, it } from 'vitest';
import { createFixedStepClock } from '@game-kit/plugin-runtime/pure';
import { replayRepro, type ReproRecord } from '@game-kit/sim-tools';
import {
  applyOutpostAction,
  createInitialOutpostState,
  type OutpostAction,
  type OutpostState,
} from '../games/p1-2d-outpost/src/core/outpostState';
import { createRealtimeStressState, stepRealtimeStress } from '../games/p1-2d-outpost/src/core/realtimeStress';
import { createOutpostDevAdapter } from '../games/p1-2d-outpost/src/dev/adapter';
import { createMemoryStorage, Rng } from '@game-kit/core';

describe('P1 2D Outpost vertical slice: headless repro & realtime fixed-step determinism', () => {
  it('verifies unified repro (item bagged mid-animation exit) and full strategy loop headlessly', () => {
    const repro: ReproRecord<
      OutpostState,
      OutpostAction,
      { readonly phase: string; readonly bagCount: number; readonly gold: number }
    > = {
      gameVersion: '0.1.0',
      contentVersion: 'outpost-c1',
      sceneId: 'outpost-strategy',
      seed: 101,
      initialState: createInitialOutpostState(101),
      steps: [
        { input: { kind: 'choose_opening', doctrine: 'merchant' } },
        { input: { kind: 'buy_item', itemId: 'relic-compass' } },
        // Rapid duplicate buy click must be a no-op (bag count stays 1).
        { input: { kind: 'buy_item', itemId: 'relic-compass' } },
        { input: { kind: 'decide', decision: 'harvest' } },
        { input: { kind: 'decide', decision: 'scout' } },
        { input: { kind: 'resolve_event', accept: true } },
        { input: { kind: 'decide', decision: 'fortify' } },
        { input: { kind: 'decide', decision: 'harvest' } },
      ],
      checkpoints: [
        { stepIndex: 1, value: { phase: 'playing', bagCount: 0, gold: 40 } },
        { stepIndex: 2, value: { phase: 'playing', bagCount: 1, gold: 25 } },
        { stepIndex: 3, value: { phase: 'playing', bagCount: 1, gold: 25 } },
      ],
    };

    const res = replayRepro(
      repro,
      (state, action) => applyOutpostAction(state, action).state,
      (s) => ({ phase: s.phase, bagCount: s.bag.length, gold: s.gold }),
    );
    expect(res.ok).toBe(true);
    expect(res.firstDivergence).toBeNull();
    expect(res.finalState.phase).toBe('settled');
    expect(res.finalState.bag).toEqual(['relic-compass']);
    expect(res.finalState.settledRewardGranted).toBe(true);

    // Calling settle again after settlement is idempotent (no duplicate reward event).
    const dupSettle = applyOutpostAction(res.finalState, { kind: 'settle' });
    expect(dupSettle.events).toEqual([]);
  });

  it('produces identical realtime 2D stress simulation checkpoints across 25Hz, 50Hz, and 100Hz frame rates', () => {
    const simulate = (frameMs: number): { tick: number; px: number; py: number; collisions: number } => {
      const clock = createFixedStepClock({ stepMs: 20 });
      let st = createRealtimeStressState(2026, 120);
      let elapsed = 0;
      const totalMs = 1000;
      while (elapsed < totalMs) {
        const dt = Math.min(frameMs, totalMs - elapsed);
        clock.advance(dt, (_step, stepSec) => {
          st = stepRealtimeStress(st, { moveX: 1, moveY: 0.5 }, stepSec);
        });
        elapsed += dt;
      }
      return {
        tick: st.tick,
        px: Math.round(st.playerX * 1000) / 1000,
        py: Math.round(st.playerY * 1000) / 1000,
        collisions: st.collisionCount,
      };
    };

    const r50 = simulate(20);
    const r25 = simulate(40);
    const r100 = simulate(10);
    expect(r50.tick).toBe(50);
    expect(r25).toEqual(r50);
    expect(r100).toEqual(r50);
  });
});

describe('resampleHidden', () => {
  it('redraws only the future-roll seed and keeps everything visible and legal identical', () => {
    const adapter = createOutpostDevAdapter();
    const resample = adapter.resampleHidden!;
    const params = {};
    const visible = (s: OutpostState) => {
      const { seed: _hidden, ...rest } = s;
      return rest;
    };
    let redrawn = false;
    for (const scenario of adapter.scenarios) {
      for (const policyId of ['merchant-first', 'engineer-first', 'alchemist-first']) {
        const policy = adapter.policies!.find((p) => p.id === policyId)!;
        for (const runSeed of [101, 7, 4242]) {
          let state = scenario.createInitialState(runSeed, params, createMemoryStorage());
          for (let step = 0; step < 20; step += 1) {
            const snapshot = structuredClone(state);
            const a = resample(state, 11);
            expect(resample(state, 11)).toEqual(a);
            expect(state).toEqual(snapshot);
            expect(adapter.listAvailableActions!(a, params)).toEqual(adapter.listAvailableActions!(state, params));
            expect(visible(a)).toEqual(visible(state));
            expect(adapter.validateState!(a)).not.toBeNull();
            const action = policy.decideAction(state, step, new Rng(step));
            if (!action) break;
            const nextA = adapter.applyAction(a, action, params).state;
            const nextB = adapter.applyAction(resample(state, 12), action, params).state;
            if (JSON.stringify(visible(nextA)) !== JSON.stringify(visible(nextB))) redrawn = true;
            state = adapter.applyAction(state, action, params).state;
          }
          expect(state.phase).toBe('settled');
        }
      }
    }
    expect(redrawn).toBe(true);
  });
});
