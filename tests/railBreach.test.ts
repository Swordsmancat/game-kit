import { describe, expect, it } from 'vitest';
import {
  applyRailBreachAction,
  computeBoardAffordances,
  createClimaxReproState,
  createInitialRailBreachState,
  previewRailBreachAction,
  validateRailBreachState,
} from '../games/rail-breach/src/core/railBreach';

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
