import { describe, expect, it } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters } from '@game-kit/game-cli';
import {
  STORM_NODE_IDS,
  applyMagStormAction,
  createInitialMagStormState,
  listAvailableMagStormActions,
  resampleMagStormHidden,
  validateMagStormState,
} from '../games/mag-storm/src/core/magStormState';
import { splitExactDrop } from '../games/mag-storm/src/core/nodeFactory';
import { SECTOR_IDS } from '../games/mag-storm/src/core/sectors';
import { createMagStormDevAdapter, heuristicPolicy } from '../games/mag-storm/src/dev/adapter';
import type { MagStormState } from '../games/mag-storm/src/core/types';

describe('MagStorm (games/mag-storm) Core, Economy & Audit', () => {
  it('auto-discovers mag-storm adapter via workspaceAdapters', () => {
    const adapters = loadBuiltinGameAdapters();
    expect(adapters.map((a) => a.id)).toContain('mag-storm');
  });

  it('has 4 sectors and 30 skill nodes', () => {
    expect(SECTOR_IDS).toEqual([1, 2, 3, 4]);
    expect(STORM_NODE_IDS.length).toBe(30);
  });

  it('splits drop values with exact integer conservation (no rounding inflation)', () => {
    for (const total of [1, 2, 4, 7, 15, 24, 180, 1100]) {
      for (const count of [1, 3, 5, 8, 24]) {
        const parts = splitExactDrop(total, count);
        const sum = parts.reduce((a, b) => a + b, 0);
        expect(sum).toBe(total);
        expect(parts.every((p) => Number.isInteger(p) && p >= 1)).toBe(true);
      }
    }
  });

  it('lasers nodes, spawns magnetic bits, supports Overdrive, and transitions to skill tree', () => {
    let state = createInitialMagStormState(101);
    const target = state.nodes[0]!;
    state = applyMagStormAction(state, {
      kind: 'step',
      dt: 2.0,
      cursorX: target.x,
      cursorY: target.y,
    }).state;
    expect(state.totalDestroyed).toBeGreaterThan(0);
    state = applyMagStormAction(state, { kind: 'end_run_early' }).state;
    expect(state.phase).toBe('tree');
    expect(state.lifetimeBits).toBeGreaterThan(0);
  });

  it('progresses through 4 sectors over a multi-run campaign (never 3-run trivial clear)', () => {
    const summaries: Array<Record<string, unknown>> = [];
    for (const seed of [101, 202, 303]) {
      let st = createInitialMagStormState(seed);
      const milestones: Record<string, unknown> = {};
      let steps = 0;
      while (st.phase !== 'won' && st.runNumber <= 45 && steps < 6000) {
        const prevSec = st.unlockedSector;
        const act = heuristicPolicy.decideAction(st, steps, null as never);
        if (!act) break;
        const out = applyMagStormAction(st, act);
        st = out.state;
        steps += 1;
        if (st.unlockedSector > prevSec) {
          milestones[`S${st.unlockedSector}`] = {
            run: st.runNumber,
            bits: st.bits,
            lifetime: st.lifetimeBits,
          };
        }
      }
      const totalLv = Object.values(st.skills).reduce((a, b) => a + b, 0);
      summaries.push({
        seed,
        phase: st.phase,
        runs: st.runNumber,
        unlockedSector: st.unlockedSector,
        totalLv,
        lifetime: st.lifetimeBits,
        milestones,
      });
    }
    console.log('[MagStorm 4-Sector Sim]', JSON.stringify(summaries, null, 2));
    for (const s of summaries) {
      expect(s.phase).toBe('won');
      expect(s.runs as number).toBeGreaterThanOrEqual(16);
      expect(s.runs as number).toBeLessThanOrEqual(32);
    }
  });

  it('passes P0-1 floor audit with 0 invalid states and healthy skillGap', () => {
    const adapters = loadBuiltinGameAdapters();
    const dispatcher = createGameCliDispatcher({ adapters });
    const res = dispatcher.dispatch({ command: 'audit', game: 'mag-storm' });
    expect(res.ok).toBe(true);
    const data = res.data as {
      gateStatuses?: { invalidStates?: string; actionEntropy?: string; skillGap?: string; tension?: string };
      gates?: { invalidStateCount?: number };
      advisoryDiagnostics?: { firstSynergyTiming?: unknown; burstConcentration?: unknown; droughtTail?: unknown };
    };
    expect(data.gateStatuses?.invalidStates).toBe('pass');
    expect(data.gates?.invalidStateCount).toBe(0);
    expect(data.gateStatuses?.actionEntropy).toBe('pass');
    expect(data.gateStatuses?.skillGap).toBe('pass');
    expect(data.gateStatuses?.tension).toBe('pass');
    expect(data.advisoryDiagnostics?.firstSynergyTiming).toBeTruthy();
    expect(data.advisoryDiagnostics?.burstConcentration).toBeTruthy();
    expect(data.advisoryDiagnostics?.droughtTail).toBeTruthy();
    // Verify that a low authored win rate can be challenged by actual completed runs.
    expect(res.data).toMatchObject({ gates: {
      expertPlay: { status: 'pass', improvedSeeds: expect.arrayContaining([expect.any(Number)]) },
      challenge: { classification: 'healthy', unfinishedRuns: 0 },
    } });
  }, 60_000);
});

describe('resampleHidden', () => {
  const visible = (s: MagStormState): Omit<MagStormState, 'seed'> => {
    const { seed: _seed, ...rest } = s;
    return rest;
  };

  it('redraws only the future RNG and keeps the visible arena and legal actions', () => {
    const adapter = createMagStormDevAdapter();
    const listActions = adapter.listAvailableActions!;
    let futureDiffers = false;
    let checked = 0;
    for (const seed of [101, 202, 303]) {
      let st = createInitialMagStormState(seed);
      for (let step = 0; step < 60 && st.phase !== 'won'; step += 1) {
        const snapshot = structuredClone(st);
        const a = resampleMagStormHidden(st, 7 + step);
        const b = resampleMagStormHidden(st, 9001 + step);
        expect(resampleMagStormHidden(st, 7 + step)).toEqual(a);
        expect(st).toEqual(snapshot);
        expect(listAvailableMagStormActions(a)).toEqual(listAvailableMagStormActions(st));
        expect(listActions(a, {})).toEqual(listActions(st, {}));
        expect(visible(a)).toEqual(visible(st));
        expect(validateMagStormState(a)).not.toBeNull();
        const act = heuristicPolicy.decideAction(st, step, null as never);
        if (!act) break;
        if (
          !futureDiffers &&
          JSON.stringify(applyMagStormAction(a, act).state.nodes) !==
            JSON.stringify(applyMagStormAction(b, act).state.nodes)
        ) {
          futureDiffers = true;
        }
        checked += 1;
        st = applyMagStormAction(st, act).state;
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(futureDiffers).toBe(true);
  });
});
