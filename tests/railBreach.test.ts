import { describe, expect, it } from 'vitest';
import {
  applyRailBreachV1Action,
  createClimaxReproStateV1,
  createInitialRailBreachV1State,
  previewRailBreachV1Action,
  validateRailBreachV1State,
} from '../experiments/rail-breach-v1/src/core/railBreachV1';
import {
  applyRailBreachV2Action,
  createClimaxReproStateV2,
  createInitialRailBreachV2State,
  previewRailBreachV2Action,
  validateRailBreachV2State,
} from '../experiments/rail-breach-v2/src/core/railBreachV2';
import {
  applyRailBreachV3Action,
  createClimaxReproStateV3,
  createInitialRailBreachV3State,
  previewRailBreachV3Action,
  validateRailBreachV3State,
} from '../experiments/rail-breach-v3/src/core/railBreachV3';

describe('rail-breach v1..v3 orthogonal whitebox cores', () => {
  it('V1: climax ram right triggers shield shockwave + ricochet + laser friendly-fire chain', () => {
    const s0 = createClimaxReproStateV1();
    expect(validateRailBreachV1State(s0)).not.toBeNull();
    const preview = previewRailBreachV1Action(s0, { kind: 'ram', dir: 'right' });
    expect(preview.legal).toBe(true);
    expect(preview.chainCount).toBeGreaterThanOrEqual(2);
    expect(preview.killedIds.length).toBeGreaterThanOrEqual(2);

    const res = applyRailBreachV1Action(s0, { kind: 'ram', dir: 'right' });
    expect(validateRailBreachV1State(res.state)).not.toBeNull();
    expect(res.state.totalKills - s0.totalKills).toBe(preview.killedIds.length);
  });

  it('V2: climax overheat strike on thermal anchor triggers relay kills and auto-vents to 0', () => {
    const s0 = createClimaxReproStateV2();
    expect(validateRailBreachV2State(s0)).not.toBeNull();
    const preview = previewRailBreachV2Action(s0, { kind: 'strike', enemyId: 1 });
    expect(preview.legal).toBe(true);
    expect(preview.killedIds.length).toBeGreaterThanOrEqual(2);
    expect(preview.autoVentTriggered).toBe(true);
    expect(preview.nextOverheat).toBe(0);

    const res = applyRailBreachV2Action(s0, { kind: 'strike', enemyId: 1 });
    expect(validateRailBreachV2State(res.state)).not.toBeNull();
    expect(res.state.overheat).toBe(0);
    expect(res.state.autoVentCount).toBe(s0.autoVentCount + 1);
  });

  it('V3: swapping bomber ahead of boss laser causes laser friendly-fire detonation chain', () => {
    const s0 = createClimaxReproStateV3();
    expect(validateRailBreachV3State(s0)).not.toBeNull();
    const swapPreview = previewRailBreachV3Action(s0, { kind: 'swap_slots', indexA: 0, indexB: 1 });
    expect(swapPreview.legal).toBe(true);
    expect(swapPreview.killedIds.length).toBeGreaterThanOrEqual(2);
    expect(swapPreview.friendlyFireKills).toBeGreaterThanOrEqual(1);

    const swapped = applyRailBreachV3Action(s0, { kind: 'swap_slots', indexA: 0, indexB: 1 }).state;
    const exec = applyRailBreachV3Action(swapped, { kind: 'execute_timeline' });
    expect(validateRailBreachV3State(exec.state)).not.toBeNull();
    expect(exec.state.totalKills - s0.totalKills).toBe(swapPreview.killedIds.length);
  });

  it('initial states across v1..v3 are valid and deterministic for identical seeds', () => {
    expect(createInitialRailBreachV1State(101)).toEqual(createInitialRailBreachV1State(101));
    expect(createInitialRailBreachV2State(202)).toEqual(createInitialRailBreachV2State(202));
    expect(createInitialRailBreachV3State(303)).toEqual(createInitialRailBreachV3State(303));
  });
});
