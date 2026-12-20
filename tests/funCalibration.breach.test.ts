import { describe, expect, it } from 'vitest';
import { Rng, mixSeed } from '@game-kit/core';
import { createCalibrationAdapter } from '../packages/fun-calibration/src/games/breach/adapter';
import { scoreActions } from '../packages/fun-calibration/src/games/breach/bots';
import { createWork, forecastEnemyPhase, type Forecast } from '../packages/fun-calibration/src/games/breach/combat';
import { VARIANT_RULES } from '../packages/fun-calibration/src/games/breach/content';
import {
  applyAction,
  createInitialState,
  listActions,
  resampleHidden,
  simulateAct,
} from '../packages/fun-calibration/src/games/breach/rules';
import type { BreachAction, BreachEvent, BreachState } from '../packages/fun-calibration/src/games/breach/types';
import { CALIBRATION_VARIANTS, type CalibrationVariant } from '../packages/fun-calibration/src/variants';

const adapter = createCalibrationAdapter();
type Act = Extract<BreachAction, { kind: 'act' }>;

function policy(id: string) {
  const found = adapter.policies.find((p) => p.id === id);
  if (!found) throw new Error(`missing policy ${id}`);
  return found;
}

function play(start: BreachState, policyId: string, rngSeed: number, onState?: (s: BreachState) => void): BreachState {
  const p = policy(policyId);
  const rng = new Rng(mixSeed(rngSeed, 7));
  let state = start;
  onState?.(state);
  for (let step = 0; step < 200 && !adapter.isTerminal!(state); step += 1) {
    const action = p.decideAction(state, step, rng);
    if (!action) break;
    state = adapter.applyAction(state, action, {}).state;
    onState?.(state);
  }
  return state;
}

function run(variant: CalibrationVariant, seed: number, policyId: string, onState?: (s: BreachState) => void): BreachState {
  return play(createInitialState(seed, { variant }), policyId, seed, onState);
}

function winRate(variant: CalibrationVariant, policyId: string, seeds = 20): number {
  let wins = 0;
  for (let seed = 1; seed <= seeds; seed += 1) wins += run(variant, seed, policyId).phase === 'won' ? 1 : 0;
  return wins / seeds;
}

function std(values: readonly number[]): number {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length);
}

function forecast(state: BreachState, action?: Act, events: BreachEvent[] | null = null): Forecast {
  const w = action ? simulateAct(state, action, events) : createWork(state, VARIANT_RULES[state.variant], null);
  return forecastEnemyPhase(w, state.spawns);
}

const FIELDS = ['gridAfter', 'mechHp', 'mechsAlive', 'enemyHp', 'enemiesAlive', 'kills'] as const;

/** Start-of-turn states reached by the heuristic. */
function turnStarts(variant: CalibrationVariant, seeds: number): BreachState[] {
  const out: BreachState[] = [];
  for (let seed = 1; seed <= seeds; seed += 1) {
    run(variant, seed, 'heuristic-bot', (s) => {
      if (s.phase === 'play' && s.units.every((u) => !u.acted)) out.push(s);
    });
  }
  return out;
}

/** Pairs of acts by different mechs hitting disjoint enemies; counts how many are not additive. */
function additivity(variant: CalibrationVariant): { checked: number; nonAdditive: number } {
  const rng = new Rng(mixSeed(17, variant.length));
  const damaged = (events: readonly BreachEvent[]): string =>
    events
      .filter((e) => e.type === 'damage' || e.type === 'killed')
      .map((e) => e.unitId)
      .sort()
      .join(',');
  let checked = 0;
  let nonAdditive = 0;
  for (const state of turnStarts(variant, 6)) {
    const acts = listActions(state).filter((a): a is Act => a.kind === 'act');
    const base = forecast(state);
    for (let i = 0; i < 40; i += 1) {
      const a = rng.pick(acts);
      const others = acts.filter((b) => b.mechId !== a.mechId);
      const b = rng.pick(others);
      const afterA = applyAction(state, a).state;
      if (afterA.phase !== 'play') continue;
      const key = JSON.stringify(b);
      if (!listActions(afterA).some((x) => JSON.stringify(x) === key)) continue;
      const eventsA: BreachEvent[] = [];
      const eventsB: BreachEvent[] = [];
      const eventsBA: BreachEvent[] = [];
      const fa = forecast(state, a, eventsA);
      const fb = forecast(state, b, eventsB);
      const fab = forecast(afterA, b, eventsBA);
      const hitA = damaged(eventsA);
      const hitB = damaged(eventsB);
      if (hitB !== damaged(eventsBA)) continue;
      if (hitA && hitB && hitA.split(',').some((id) => hitB.split(',').includes(id))) continue;
      if (fab.gridAfter <= 0 || fa.gridAfter <= 0 || fb.gridAfter <= 0) continue;
      checked += 1;
      if (FIELDS.some((f) => fab[f] - base[f] !== fa[f] - base[f] + (fb[f] - base[f]))) nonAdditive += 1;
    }
  }
  return { checked, nonAdditive };
}

describe('cal-breach', () => {
  it('is deterministic for a fixed seed and policy', () => {
    for (const policyId of ['random-bot', 'softmax-human', 'heuristic-bot']) {
      expect(run('original', 3, policyId)).toEqual(run('original', 3, policyId));
    }
  });

  it('keeps every state valid across variants under random play', () => {
    for (const variant of CALIBRATION_VARIANTS) {
      for (let seed = 1; seed <= 6; seed += 1) {
        run(variant, seed, 'random-bot', (s) => expect(adapter.detectAnomaly!(s, 0)).toBeNull());
        run(variant, seed, 'heuristic-bot', (s) => expect(adapter.validateState!(s)).not.toBeNull());
      }
    }
  });

  it('original: heuristic wins most seeds, random clearly fewer', () => {
    const heuristic = winRate('original', 'heuristic-bot');
    const random = winRate('original', 'random-bot');
    expect(heuristic).toBeGreaterThanOrEqual(0.5);
    expect(heuristic).toBeLessThanOrEqual(0.95);
    expect(heuristic).toBeGreaterThan(random);
  });

  it('trivial: random play nearly always wins; hopeless: the heuristic almost never does', () => {
    expect(winRate('trivial', 'random-bot')).toBeGreaterThanOrEqual(0.9);
    expect(winRate('hopeless', 'heuristic-bot')).toBeLessThanOrEqual(0.1);
  });

  it('luck: whether the run is won depends on rolls, not on how well it is played', () => {
    const heuristic = winRate('luck', 'heuristic-bot', 40);
    const random = winRate('luck', 'random-bot', 40);
    for (const rate of [heuristic, random]) {
      expect(rate).toBeGreaterThanOrEqual(0.1);
      expect(rate).toBeLessThanOrEqual(0.9);
    }
    expect(Math.abs(heuristic - random)).toBeLessThanOrEqual(0.2);
  });

  it('luck: rolls outside the player\'s control spread the score more than sensible choices do', () => {
    let luckSpread = 0;
    let choiceSpread = 0;
    for (let seed = 1; seed <= 8; seed += 1) {
      const start = createInitialState(seed, { variant: 'luck' });
      const byLuck = [1, 2, 3, 4, 5, 6].map((luckSeed) => play({ ...start, luckSeed }, 'heuristic-bot', seed).score);
      const byChoice = [
        play(start, 'heuristic-bot', seed).score,
        ...[1, 2, 3, 4, 5].map((rngSeed) => play(start, 'softmax-human', rngSeed).score),
      ];
      luckSpread += std(byLuck);
      choiceSpread += std(byChoice);
    }
    expect(luckSpread).toBeGreaterThan(1.5 * choiceSpread);
    // The luck stream is inert outside the luck variant.
    const start = createInitialState(4, { variant: 'original' });
    expect(play({ ...start, luckSeed: 999 }, 'heuristic-bot', 4)).toEqual({ ...play(start, 'heuristic-bot', 4), luckSeed: 999 });
  });

  it('dominant: the shared cannon is worth at least every alternative whenever a mech can act', () => {
    const sample = (variant: CalibrationVariant): { states: number; cannonBest: number; shots: number; cannonShots: number } => {
      let states = 0;
      let cannonBest = 0;
      let shots = 0;
      let cannonShots = 0;
      for (let seed = 1; seed <= 6; seed += 1) {
        for (const policyId of ['heuristic-bot', 'random-bot']) {
          const final = run(variant, seed, policyId, (s) => {
            if (s.phase !== 'play' || !s.units.some((u) => u.side === 'mech' && !u.acted)) return;
            let cannon = -Infinity;
            let other = -Infinity;
            for (const { action, score } of scoreActions(s)) {
              if (action.kind === 'act' && action.itemId === 'taurus-cannon') cannon = Math.max(cannon, score);
              else other = Math.max(other, score);
            }
            states += 1;
            if (cannon >= other) cannonBest += 1;
          });
          if (policyId !== 'heuristic-bot') continue;
          const used = final.stats.weaponsUsed;
          shots += used['titan-fist'] + used['taurus-cannon'] + used.artemis;
          cannonShots += used['taurus-cannon'];
        }
      }
      return { states, cannonBest, shots, cannonShots };
    };
    const dominant = sample('dominant');
    expect(dominant.states).toBeGreaterThan(30);
    // Rare exceptions are emergent push combos (e.g. shoving an enemy into another's firing line).
    expect(dominant.cannonBest).toBeGreaterThanOrEqual(dominant.states * 0.9);
    expect(dominant.cannonShots).toBeGreaterThanOrEqual(dominant.shots * 0.75);
    const original = sample('original');
    expect(original.cannonBest).toBeLessThan(original.states * 0.7);
    expect(original.cannonShots).toBeLessThan(original.shots * 0.5);
  });

  it('flat: two mechs\' contributions add up; the original has interacting combos', () => {
    const flat = additivity('flat');
    expect(flat.checked).toBeGreaterThan(50);
    expect(flat.nonAdditive).toBe(0);
    const original = additivity('original');
    expect(original.nonAdditive).toBeGreaterThan(0);
  });

  describe('resampleHidden', () => {
    const hidden = (s: BreachState): Omit<BreachState, 'seed' | 'luckSeed'> => {
      const { seed: _seed, luckSeed: _luck, ...visible } = s;
      return visible;
    };

    it('redraws only the hidden seeds and keeps every visible field and legal action', () => {
      for (const variant of CALIBRATION_VARIANTS) {
        let diverged = 0;
        for (let seed = 1; seed <= 3; seed += 1) {
          const states: BreachState[] = [];
          run(variant, seed, 'heuristic-bot', (s) => states.push(s));
          for (const state of states) {
            const snapshot = structuredClone(state);
            const a = resampleHidden(state, 11);
            expect(resampleHidden(state, 11)).toEqual(a);
            expect(state).toEqual(snapshot);
            expect(hidden(a)).toEqual(hidden(state));
            expect(listActions(a)).toEqual(listActions(state));
            expect(adapter.validateState!(a)).not.toBeNull();
            if (state.phase !== 'play') continue;
            const b = resampleHidden(state, 12);
            const next = { kind: 'end-turn' } as const;
            const ra = hidden(applyAction(a, next).state);
            const rb = hidden(applyAction(b, next).state);
            if (JSON.stringify(ra) !== JSON.stringify(rb)) diverged += 1;
          }
        }
        expect(diverged, variant).toBeGreaterThan(0);
      }
    });
  });

  it('stays within the action budget and reports pacing in range', () => {
    for (const variant of CALIBRATION_VARIANTS) {
      for (const policyId of adapter.policies.map((p) => p.id)) {
        const history: BreachState[] = [];
        const final = run(variant, 2, policyId, (s) => history.push(s));
        expect(adapter.isTerminal!(final)).toBe(true);
        expect(history.length).toBeLessThanOrEqual(201);
        history.forEach((s, i) => {
          const pacing = adapter.extractPacing!(s, i, history);
          expect(pacing.pressure).toBeGreaterThanOrEqual(0);
          expect(pacing.pressure).toBeLessThanOrEqual(1);
        });
      }
    }
  });
});
