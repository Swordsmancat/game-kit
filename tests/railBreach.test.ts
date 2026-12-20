import { describe, expect, it } from 'vitest';
import { Rng } from '@game-kit/core';
import {
  applyRailBreachAction,
  computeBoardAffordances,
  createClimaxReproState,
  createInitialRailBreachState,
  previewRailBreachAction,
  resampleRailBreachHidden,
  validateRailBreachState,
} from '../games/rail-breach/src/core/railBreach';
import type { RailBreachState } from '../games/rail-breach/src/core/types';
import { createRailBreachDevAdapter } from '../games/rail-breach/src/dev/adapter';

describe('rail-breach (promoted Gate 1 winner)', () => {
  it('Wave 1 opening board teaches domino ram-and-ricochet double kill on click #1', () => {
    const s0 = createInitialRailBreachState(101);
    expect(validateRailBreachState(s0)).not.toBeNull();
    const aff = computeBoardAffordances(s0);
    expect(aff.ramTargets.some((r) => r.dir === 'right')).toBe(true);

    const preview = previewRailBreachAction(s0, { kind: 'ram', dir: 'right' });
    expect(preview.legal).toBe(true);
    expect(preview.killedIds.length).toBeGreaterThanOrEqual(2);
    expect(preview.chainCount).toBeGreaterThanOrEqual(2);
    expect(preview.impacts.length).toBeGreaterThanOrEqual(1);

    const res = applyRailBreachAction(s0, { kind: 'ram', dir: 'right' });
    expect(validateRailBreachState(res.state)).not.toBeNull();
    expect(res.state.totalKills).toBe(preview.killedIds.length);
    expect(res.events.some((e) => e.type === 'unit_slide')).toBe(true);
  });

  it('climax repro triggers shield 3x3 shockwave + ricochet + laser friendly-fire chain', () => {
    const s0 = createClimaxReproState();
    expect(validateRailBreachState(s0)).not.toBeNull();
    const preview = previewRailBreachAction(s0, { kind: 'ram', dir: 'right' });
    expect(preview.legal).toBe(true);
    expect(preview.chainCount).toBeGreaterThanOrEqual(2);
    expect(preview.killedIds.length).toBeGreaterThanOrEqual(2);

    const res = applyRailBreachAction(s0, { kind: 'ram', dir: 'right' });
    expect(validateRailBreachState(res.state)).not.toBeNull();
    expect(res.state.totalKills - s0.totalKills).toBe(preview.killedIds.length);
    expect(res.events.some((e) => e.type === 'shockwave')).toBe(true);
  });

  it('is deterministic across procedural seeds', () => {
    expect(createInitialRailBreachState(202)).toEqual(createInitialRailBreachState(202));
    expect(createInitialRailBreachState(303)).toEqual(createInitialRailBreachState(303));
  });
});

describe('resampleHidden', () => {
  const adapter = createRailBreachDevAdapter();
  const policy = adapter.policies.find((p) => p.id === 'heuristic-bot')!;
  const listActions = adapter.listAvailableActions!;
  const visible = ({ seed: _seed, rngState: _hidden, ...rest }: RailBreachState) => rest;

  it('redraws only the wave-spawn RNG and keeps everything visible', () => {
    let futureDiffered = false;
    for (const start of [101, 202, 303, 404]) {
      let state = createInitialRailBreachState(start);
      const rng = new Rng(start);
      for (let step = 0; step < 40 && state.phase === 'play'; step++) {
        const snapshot = structuredClone(state);
        const a = resampleRailBreachHidden(state, 7 + step);
        const b = adapter.resampleHidden!({ ...state, seed: 0, rngState: 0 }, 7 + step);
        expect(a).toEqual(b);
        expect(state).toEqual(snapshot);
        expect(listActions(a, {})).toEqual(listActions(state, {}));
        expect(visible(a)).toEqual(visible(state));
        expect(validateRailBreachState(a)).not.toBeNull();

        const action = policy.decideAction(state, step, rng)!;
        const outcomes = [1, 2, 3].map(
          (s) => applyRailBreachAction(resampleRailBreachHidden(state, s), action).state,
        );
        if (outcomes.some((o) => JSON.stringify(visible(o)) !== JSON.stringify(visible(outcomes[0]!)))) {
          futureDiffered = true;
        }
        state = applyRailBreachAction(state, action).state;
      }
    }
    expect(futureDiffered).toBe(true);
  });
});
