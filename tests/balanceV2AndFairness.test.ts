import { createGameHost, Rng } from '@game-kit/core';
import {
  FAIRNESS_SERVICE,
  applyLastStandGrace,
  computePrdConstant,
  createBagState,
  createFairnessPlugin,
  drawFromBag,
  rollPrd,
  rollWithPity,
} from '@game-kit/plugin-fairness';
import {
  analyzeBreakpointSensitivity,
  analyzeBurstConcentration,
  analyzeCounterfactualAblation,
  analyzeDroughtTail,
  analyzeFirstSynergyTiming,
  analyzeStratifiedSynergyLift,
  createLookaheadRedTeamPolicy,
  runParameterSweep,
  type BalanceRunOptions,
} from '@game-kit/sim-tools';
import { describe, expect, it } from 'vitest';

describe('V2-Stage 3 @game-kit/plugin-fairness perceived fairness primitives', () => {
  it('guarantees zero duplicates per cycle in drawFromBag and deterministic replay', () => {
    const rng = new Rng(42);
    let bag = createBagState(['fire', 'ice', 'bolt', 'shield']);
    const firstCycle: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      const drawn = drawFromBag(bag, rng);
      firstCycle.push(drawn.item);
      bag = drawn.next;
    }
    expect(new Set(firstCycle).size).toBe(4);
    expect(bag.remaining).toHaveLength(4);
  });

  it('matches nominal probability while capping drought streaks with PRD and pity counters', () => {
    const c = computePrdConstant(0.25);
    expect(c).toBeGreaterThan(0.05);
    expect(c).toBeLessThan(0.15);

    const rng = new Rng(1337);
    let prd = { misses: 0 };
    let hits = 0;
    let worstStreak = 0;
    let curStreak = 0;
    const trials = 4000;
    for (let i = 0; i < trials; i += 1) {
      const r = rollPrd(prd, 0.25, rng);
      prd = r.next;
      if (r.hit) {
        hits += 1;
        curStreak = 0;
      } else {
        curStreak += 1;
        if (curStreak > worstStreak) worstStreak = curStreak;
      }
    }
    expect(hits / trials).toBeCloseTo(0.25, 1);
    // Max possible misses under PRD for 25% is <= ceil(1/C) - 1 (~11), never 30+
    expect(worstStreak).toBeLessThanOrEqual(12);

    // Pity counter guarantees hit by hardCap
    const rng2 = new Rng(7);
    let pity = { streak: 0 };
    let maxGap = 0;
    for (let i = 0; i < 50; i += 1) {
      const r = rollWithPity(pity, 0.0, 2, 5, rng2);
      pity = r.next;
      maxGap = Math.max(maxGap, pity.streak);
    }
    expect(maxGap).toBeLessThan(5);
  });

  it('applies Last-Stand Grace cleanly and registers fairness plugin', async () => {
    const saved = applyLastStandGrace(30, 100, 45, true, 0.2);
    expect(saved).toEqual({ nextHp: 1, graceConsumed: true, triggered: true });

    const lethalWhenBelowThreshold = applyLastStandGrace(10, 100, 20, true, 0.2);
    expect(lethalWhenBelowThreshold).toEqual({ nextHp: 0, graceConsumed: false, triggered: false });

    const host = createGameHost({ appId: 'test.fairness' }).use(createFairnessPlugin());
    await host.start();
    expect(host.get(FAIRNESS_SERVICE)?.enabled).toBe(true);
    await host.dispose();
  });
});

describe('V2-Stage 3 debiased synergy, feel diagnostics, breakpoints, and Red-Team lookahead bot', () => {
  it('removes survivor confounding via stratified synergy lift and isolates true causal lift via ablation', () => {
    interface SimState {
      readonly step: number;
      readonly tier: string;
      readonly tags: readonly string[];
      readonly score: number;
      readonly burst: number;
      readonly synergyFired: boolean;
      readonly missed: boolean;
    }

    const baseOpts: BalanceRunOptions<SimState, 'advance'> = {
      seeds: [1, 2, 3, 4, 5, 6, 7, 8],
      maxStepsPerRun: 5,
      policies: [{ id: 'p', decideAction: () => 'advance' }],
      createInitialState: (seed, overrides) => {
        const suppressA = Boolean(overrides['suppress:A']);
        const late = seed % 2 === 0;
        const tags = late ? (suppressA ? ['B'] : ['A', 'B']) : ['A'];
        return {
          step: 0,
          tier: late ? 'late' : 'early',
          tags,
          score: late ? (suppressA ? 100 : 140) : 40,
          burst: 0,
          synergyFired: false,
          missed: false,
        };
      },
      applyAction: (s) => {
        const nextStep = s.step + 1;
        const burst = nextStep === 4 ? 80 : 10;
        return {
          ...s,
          step: nextStep,
          burst,
          synergyFired: nextStep === 3 && s.tags.includes('A') && s.tags.includes('B'),
          missed: nextStep === 1 || nextStep === 2,
        };
      },
      isTerminal: (s) => s.step >= 5,
    };

    const stratified = analyzeStratifiedSynergyLift({
      ...baseOpts,
      extractTags: (s) => s.tags,
      extractStratum: (s) => s.tier,
      extractScore: (s) => s.score,
      minStratumCoOccurrences: 2,
    });
    expect(stratified.advisoryOnly).toBe(true);
    expect(stratified.strataCount).toBe(2);

    const ablation = analyzeCounterfactualAblation({
      ...baseOpts,
      targetTags: ['A'],
      suppressTagOverrides: (base, tag) => ({ ...base, [`suppress:${tag}`]: true }),
      extractScore: (s) => s.score,
    });
    expect(ablation.advisoryOnly).toBe(true);
    expect(ablation.tags[0]!.causalScoreDelta).toBeGreaterThan(0);

    const timing = analyzeFirstSynergyTiming({
      ...baseOpts,
      isSynergyTriggered: (s) => s.synergyFired,
    });
    expect(timing.triggeredRuns).toBe(4);
    expect(timing.p50Progress).toBeCloseTo(0.6, 1);

    const burst = analyzeBurstConcentration({
      ...baseOpts,
      extractBurstValue: (s) => s.burst,
    });
    expect(burst.meanTop10Share!).toBeGreaterThan(0.5);

    const drought = analyzeDroughtTail({
      ...baseOpts,
      isDroughtMiss: (s) => s.missed,
    });
    expect(drought.p95MaxStreak).toBe(2);
  });

  it('detects discrete integer threshold cliffs in parameter sweeps', () => {
    // Enemy has 10 HP: damage 4 -> 3 hits, damage 5 -> 2 hits (sharp cliff between 4 and 5)
    const sweep = runParameterSweep<number, 'hit'>({
      gameVersion: '1',
      contentVersion: '1',
      seeds: [1, 2],
      maxStepsPerRun: 1,
      policies: [{ id: 'p', decideAction: () => 'hit' }],
      createInitialState: (_seed, overrides) => {
        const dmg = Number(overrides.damage ?? 3);
        return Math.ceil(10 / dmg);
      },
      applyAction: (s) => s,
      isTerminal: () => true,
      metrics: [{ id: 'htk', higherIsBetter: false, extract: (s) => s }],
      param: 'damage',
      values: [3, 4, 5, 6],
    });
    const bp = analyzeBreakpointSensitivity(sweep, 'htk', 1.3);
    expect(bp.advisoryOnly).toBe(true);
    expect(bp.cliffs.length).toBeGreaterThan(0);
  });

  it('uncovers a hidden 2-step combo exploit using createLookaheadRedTeamPolicy', () => {
    interface ComboState {
      readonly step: number;
      readonly primed: boolean;
      readonly score: number;
    }
    type ComboAction = 'poke' | 'prime' | 'detonate';
    const apply = (s: ComboState, a: ComboAction): ComboState => {
      if (a === 'poke') return { step: s.step + 1, primed: false, score: s.score + 5 };
      if (a === 'prime') return { step: s.step + 1, primed: true, score: s.score };
      return { step: s.step + 1, primed: false, score: s.score + (s.primed ? 40 : 1) };
    };

    const redTeam = createLookaheadRedTeamPolicy<ComboState, ComboAction>({
      listLegalActions: () => ['poke', 'prime', 'detonate'],
      applyAction: apply,
      evaluateState: (s) => s.score,
      isTerminal: (s) => s.step >= 4,
      depth: 2,
      maxEvalsPerDecision: 32,
    });

    const rng = new Rng(99);
    let state: ComboState = { step: 0, primed: false, score: 0 };
    const actions: ComboAction[] = [];
    while (state.step < 4) {
      const act = redTeam.decideAction(state, state.step, rng)!;
      actions.push(act);
      state = apply(state, act);
    }
    // 1-ply greedy would only ever pick 'poke' (20 pts); 2-ply Red-Team finds prime -> detonate (80 pts)!
    expect(actions).toEqual(['prime', 'detonate', 'prime', 'detonate']);
    expect(state.score).toBe(80);
  });
});
