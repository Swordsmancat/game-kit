/// <reference path="./externalExperiments.d.ts" />
/**
 * Real-code Experience Defect Calibration Suite (`npm run calibrate:experience`).
 *
 * Calibrates @game-kit/sim-tools experiential diagnostics against actual historical failure
 * samples from the repository (otter-blind, night-line, V3.4 storm/blade variants, V3.1 forge,
 * plus S3 inverse-incentive & cancelled-threat fixtures) alongside 3 healthy positive controls.
 *
 * Invariant: EVERY broken historical case must be flagged by its exact expected defect code,
 * and ZERO healthy control baselines may be flagged.
 */
import {
  analyzeBuildDivergence,
  analyzeClimaxBurst,
  analyzeEconomyTension,
  analyzeFeedbackPacing,
  analyzeLazyWinProbe,
  analyzeMechanicBypass,
  analyzeProgressionCurve,
  analyzeSignatureMoments,
  type ExperienceDefectCode,
  type ExperienceFinding,
  type ExperienceGateStatus,
  type FeedbackEvent,
  type FeedbackPacingRun,
  type MechanicRunObservation,
  type ReactionWindow,
  type SignatureMomentObservation,
} from '@game-kit/sim-tools';
import { createGame as createOtterBlind, stepGame as stepOtterBlind } from '../experiments/otter-blind/core.mjs';
import {
  line as nightLineStops,
  start as startNightLine,
  step as stepNightLine,
  supply as nightLineSupply,
  type Car as TrainCar,
  type Train as TrainState,
} from '../experiments/night-line/src/core/line';
import {
  boat as forgeBoat,
  count as forgeCount,
  illuminated as forgeIlluminated,
  rules as forgeRules,
} from '../experiments/playoffs/entries/6cf47d8291/src/core/game';
import { Action, idle, Left, Right, type Input } from '../experiments/playoffs/v33/core/types';
import { pilot as v33SwarmKite } from '../experiments/playoffs/v33/swarm/core/pilot';
import { games as v34RhythmGames } from '../experiments/playoffs/v34/rhythm/core/games';
import {
  accent as rhythmAccent,
  action as rhythmAction,
  barStart as rhythmBarStart,
  close as rhythmClose,
  eighth as rhythmEighth,
} from '../experiments/playoffs/v34/rhythm/core/score';
import { games as v34SurvivalGames } from '../experiments/playoffs/v34/survival/core/games';
import { pilots as v34SurvivalPilots } from '../experiments/playoffs/v34/survival/core/pilots';
import { baseline as v34Baseline } from '../experiments/playoffs/v34/survival/core/swarm';

export interface ExperienceCalibrationCase {
  readonly id: string;
  readonly source: string;
  readonly kind: 'broken' | 'healthy';
  readonly expectedDefect: ExperienceDefectCode | null;
  readonly status: ExperienceGateStatus;
  readonly detectedCodes: readonly ExperienceDefectCode[];
  readonly passed: boolean;
  readonly summary: string;
  readonly findings: readonly ExperienceFinding[];
}

export interface ExperienceCalibrationReport {
  readonly ok: boolean;
  readonly brokenTotal: number;
  readonly brokenCaught: number;
  readonly healthyTotal: number;
  readonly healthyFalsePositives: number;
  readonly cases: readonly ExperienceCalibrationCase[];
}

function makeCase(
  id: string,
  source: string,
  kind: 'broken' | 'healthy',
  expectedDefect: ExperienceDefectCode | null,
  status: ExperienceGateStatus,
  findings: readonly ExperienceFinding[],
  summary: string,
): ExperienceCalibrationCase {
  const detectedCodes = [...new Set(findings.map((f) => f.code))];
  const passed = kind === 'broken'
    ? expectedDefect !== null && detectedCodes.includes(expectedDefect)
    : status === 'pass' && findings.length === 0;
  return { id, source, kind, expectedDefect, status, detectedCodes, passed, summary, findings };
}

/** 1. otter-blind: bridge writes edges, but moveHelper never reads them (DECORATIVE_RULE). */
function calibrateOtterBlindBridge(): ExperienceCalibrationCase {
  const seq: readonly ('left' | 'right')[] = ['left', 'right', 'right', 'right', 'right'];
  const runBridge = (ablate: boolean): MechanicRunObservation => {
    let s = createOtterBlind('bridge', 0);
    for (const dir of seq) {
      s = stepOtterBlind(s, dir);
      if (ablate && s.bridge) s.bridge.edges = [];
    }
    return {
      seed: 0,
      won: s.done,
      metric: s.done ? 1 : 0,
      stateFingerprint: JSON.stringify({ player: s.player, helper: s.helper, done: s.done, moves: s.moves }),
    };
  };
  const report = analyzeMechanicBypass({
    mechanicId: 'otter-blind-bridge',
    normal: [runBridge(false)],
    ablation: [runBridge(true)],
  });
  return makeCase(
    'otter-blind:bridge',
    'experiments/otter-blind/core.mjs',
    'broken',
    'DECORATIVE_RULE',
    report.status,
    report.findings,
    `ablationDivergence=${report.ablationDivergenceRate ?? 'n/a'}`,
  );
}

/** Enumerate all permutations of train cars to find minimum damage at the current stop. */
function bestArrangementDamage(cars: readonly TrainCar[], stopIndex: number): { order: TrainCar[]; damage: number } {
  const stop = nightLineStops[stopIndex]!;
  let bestOrder = [...cars];
  let bestDamage = nightLineSupply(cars, stop, null).damage;
  const arr = [...cars];
  const permute = (k: number): void => {
    if (k === arr.length) {
      const dmg = nightLineSupply(arr, stop, null).damage;
      if (dmg < bestDamage) {
        bestDamage = dmg;
        bestOrder = [...arr];
      }
      return;
    }
    const used = new Set<TrainCar>();
    for (let i = k; i < arr.length; i += 1) {
      const car = arr[i]!;
      if (used.has(car)) continue;
      used.add(car);
      [arr[k], arr[i]] = [arr[i]!, arr[k]!];
      permute(k + 1);
      [arr[k], arr[i]] = [arr[i]!, arr[k]!];
    }
  };
  permute(0);
  return { order: bestOrder, damage: bestDamage };
}

function playNightLineWithSlots(slots: readonly number[]): TrainState {
  let s = startNightLine();
  for (let i = 0; i < nightLineStops.length && s.status === 'station'; i += 1) {
    s = stepNightLine(s, { kind: 'fit', slot: slots[i]! });
    const { order } = bestArrangementDamage(s.cars, s.section);
    // Apply legal swaps until s.cars matches order
    for (let pos = 0; pos < order.length; pos += 1) {
      if (s.cars[pos] !== order[pos]) {
        const idx = s.cars.indexOf(order[pos]!, pos + 1);
        if (idx !== -1) s = stepNightLine(s, { kind: 'swap', a: pos, b: idx });
      }
    }
    s = stepNightLine(s, { kind: 'depart' });
  }
  return s;
}

/** 2. night-line: myopic single-station minimum damage wins 100% without future planning (BYPASSABLE_CORE). */
function calibrateNightLineMyopic(): ExperienceCalibrationCase {
  // Myopic greedy picks whichever offered car gives lowest damage THIS stop (never looks ahead, no dynamo).
  let myopicState = startNightLine();
  while (myopicState.status === 'station') {
    const stop = nightLineStops[myopicState.section]!;
    const dmg0 = bestArrangementDamage([...myopicState.cars, stop.offer[0]], myopicState.section).damage;
    const dmg1 = bestArrangementDamage([...myopicState.cars, stop.offer[1]], myopicState.section).damage;
    const chosenSlot = dmg0 <= dmg1 ? 0 : 1;
    myopicState = stepNightLine(myopicState, { kind: 'fit', slot: chosenSlot });
    const { order } = bestArrangementDamage(myopicState.cars, myopicState.section);
    for (let pos = 0; pos < order.length; pos += 1) {
      if (myopicState.cars[pos] !== order[pos]) {
        const idx = myopicState.cars.indexOf(order[pos]!, pos + 1);
        if (idx !== -1) myopicState = stepNightLine(myopicState, { kind: 'swap', a: pos, b: idx });
      }
    }
    myopicState = stepNightLine(myopicState, { kind: 'depart' });
  }

  // Long-term optimal plan takes Light first (takes 2 dmg early to end with hull 6): L, P, E, P, P -> slots [1, 0, 0, 1, 0]
  const optimalState = playNightLineWithSlots([1, 0, 0, 1, 0]);
  const report = analyzeMechanicBypass({
    mechanicId: 'night-line-long-term-build',
    normal: [{ seed: 101, won: optimalState.status === 'dawn', metric: optimalState.status === 'dawn' ? 1 : 0 }],
    myopic: [{ seed: 101, won: myopicState.status === 'dawn', metric: myopicState.status === 'dawn' ? 1 : 0 }],
  });
  return makeCase(
    'night-line:myopic-bypass',
    'experiments/night-line/src/core/line.ts',
    'broken',
    'BYPASSABLE_CORE',
    report.status,
    report.findings,
    `myopic=${myopicState.status}(hull=${myopicState.hull}) vs optimal=${optimalState.status}(hull=${optimalState.hull})`,
  );
}

/** 3–5. V3.4 Storm Survivor variants (LIVE games.lure, games.herd, games.surge). */
function runV34Survival(variant: 'lure' | 'herd' | 'surge', seed: number, ignoreNewMechanic: boolean) {
  let s = v34SurvivalGames[variant].init(seed);
  while (!s.end) {
    let input: Input;
    if (ignoreNewMechanic) {
      input = v33SwarmKite(v34Baseline(s));
    } else if (variant === 'surge') {
      // Simulate typical player holding full charge passively and only triggering once mid-run when crowded
      const base = v33SwarmKite(v34Baseline(s));
      const shouldPulse = s.mode === 'surge' && s.charge >= 12 && s.tick === 995;
      input = shouldPulse ? { ...base, mask: base.mask | Action } : base;
    } else {
      input = v34SurvivalPilots[variant](s);
    }
    s = v34SurvivalGames[variant].step(s, input);
  }
  return s;
}

function calibrateV34Lure(): ExperienceCalibrationCase {
  const seeds = [0, 1];
  const normal: MechanicRunObservation[] = [];
  const ignore: MechanicRunObservation[] = [];
  for (const seed of seeds) {
    const n = runV34Survival('lure', seed, false);
    const ig = runV34Survival('lure', seed, true);
    const nKills = n.mode === 'lure' ? n.metrics.lightningKills : 0;
    normal.push({ seed, won: Boolean(n.end?.won), metric: n.hits, mechanicOutput: nKills, totalOutput: Math.max(1, n.hits) });
    ignore.push({ seed, won: Boolean(ig.end?.won), metric: ig.hits });
  }
  const report = analyzeMechanicBypass({ mechanicId: 'v34-lure-lightning', normal, ignore });
  return makeCase(
    'v34-lure:low-contribution',
    'experiments/playoffs/v34/survival/core/lure.ts',
    'broken',
    'LOW_MECHANIC_CONTRIBUTION',
    report.status,
    report.findings,
    `lightningShare=${((report.meanContributionShare ?? 0) * 100).toFixed(1)}%`,
  );
}

function calibrateV34Herd(): ExperienceCalibrationCase {
  const seeds = [0, 1];
  const normal: MechanicRunObservation[] = [];
  const ignore: MechanicRunObservation[] = [];
  for (const seed of seeds) {
    const n = runV34Survival('herd', seed, false);
    const ig = runV34Survival('herd', seed, true);
    const nKills = n.mode === 'herd' ? n.metrics.trainKills : 0;
    normal.push({ seed, won: Boolean(n.end?.won), metric: n.hits, mechanicOutput: nKills, totalOutput: Math.max(1, n.hits) });
    ignore.push({ seed, won: Boolean(ig.end?.won), metric: ig.hits });
  }
  const report = analyzeMechanicBypass({ mechanicId: 'v34-herd-souls', normal, ignore });
  return makeCase(
    'v34-herd:low-contribution',
    'experiments/playoffs/v34/survival/core/herd.ts',
    'broken',
    'LOW_MECHANIC_CONTRIBUTION',
    report.status,
    report.findings,
    `trainKillShare=${((report.meanContributionShare ?? 0) * 100).toFixed(1)}%`,
  );
}

function calibrateV34Surge(): ExperienceCalibrationCase {
  const seeds = [0, 1];
  const normal: MechanicRunObservation[] = [];
  const ignore: MechanicRunObservation[] = [];
  for (const seed of seeds) {
    const n = runV34Survival('surge', seed, false);
    const ig = runV34Survival('surge', seed, true);
    const fullRatio = n.mode === 'surge' && n.tick > 0 ? n.metrics.fullTicks / n.tick : 0;
    const blastKills = n.mode === 'surge' ? n.metrics.blastKills : 0;
    normal.push({
      seed,
      won: Boolean(n.end?.won),
      metric: n.hits,
      mechanicOutput: blastKills,
      totalOutput: Math.max(1, n.hits),
      idleAtCapRatio: fullRatio,
    });
    ignore.push({ seed, won: Boolean(ig.end?.won), metric: ig.hits });
  }
  const report = analyzeMechanicBypass({ mechanicId: 'v34-surge-overload', normal, ignore });
  return makeCase(
    'v34-surge:unpressured-hoarding',
    'experiments/playoffs/v34/survival/core/surge.ts',
    'broken',
    'UNPRESSURED_CAP_HOARDING',
    report.status,
    report.findings,
    `idleAtCap=${((report.meanIdleAtCapRatio ?? 0) * 100).toFixed(1)}%, blastShare=${((report.meanContributionShare ?? 0) * 100).toFixed(1)}%`,
  );
}

/** 6. V3.4 Beat Duel: bar wrap jumps cursor to slot 0 with only `close` frames (116.7ms) in-cell lead time. */
function calibrateV34BeatWindow(): ExperienceCalibrationCase {
  const fps = 60;
  const barWrapLeadMs = (rhythmClose / fps) * 1000; // 7 / 60 * 1000 = 116.67ms
  const windows: ReactionWindow[] = [];
  const initState = v34RhythmGames.beat.init(0);
  for (let bar = 0; bar < 4; bar += 1) {
    const startMs = (rhythmBarStart(bar) / fps) * 1000;
    if (rhythmAction(initState, bar, 0) === Left) {
      windows.push({
        id: `bar-${bar}-slot-0`,
        cueAtMs: startMs - barWrapLeadMs,
        judgeAtMs: startMs,
        gazeJump: true,
      });
    }
  }
  const report = analyzeFeedbackPacing({
    runs: [{ seed: 0, won: false, durationMs: 40_000, events: [], reactionWindows: windows }],
  });
  return makeCase(
    'v34-beat:first-beat-window',
    'experiments/playoffs/v34/rhythm/core/score.ts',
    'broken',
    'INSUFFICIENT_REACTION_WINDOW',
    report.status,
    report.findings,
    `barWrapLead=${barWrapLeadMs.toFixed(1)}ms < 350ms`,
  );
}

/** 7. V3.4 Mirror Swordsman: realistic human slip on 1 beat per reply bar wipes entire bar's damage (EMPTY_ACTION_LOOP). */
function calibrateV34MirrorLoop(): ExperienceCalibrationCase {
  let s = v34RhythmGames.mirror.init(0);
  const events: FeedbackEvent[] = [];
  const fps = 60;
  while (!s.end) {
    const nextFrame = s.frame + 1;
    const age = nextFrame - rhythmBarStart(s.bar);
    let input: Input = idle;
    if (age >= 0 && age % rhythmEighth === 0) {
      const slot = age / rhythmEighth;
      if (s.bar % 2 === 0) {
        // Author 3 notes around the accent slot
        const d = (slot - rhythmAccent(s) + 8) % 8;
        if (d === 0 || d === 2 || d === 5) input = { mask: Right, x: 0, y: 0 };
      } else {
        // Defend first 2 notes accurately, miss the 3rd note on most bars (human slip ~70% per-note accuracy)
        const need = rhythmAction(s, s.bar, slot);
        if (need === Left) {
          const isThirdNote = s.guards >= 2 && s.bar !== 1; // nail bar 1 once, slip 3rd note on remaining bars
          if (!isThirdNote) input = { mask: Left, x: 0, y: 0 };
        }
      }
    }
    const prevHits = s.hits;
    const prevDmg = s.metrics.damage;
    s = v34RhythmGames.mirror.step(s, input);
    const atMs = (s.frame / fps) * 1000;
    if (input.mask !== 0) events.push({ tier: 'input_ack', atMs });
    if (s.hits > prevHits) events.push({ tier: 'micro_success', atMs });
    if (s.metrics.damage > prevDmg) events.push({ tier: 'state_impact', atMs, magnitude: s.metrics.damage - prevDmg });
  }
  const run: FeedbackPacingRun = {
    seed: 0,
    won: Boolean(s.end?.won),
    durationMs: (s.frame / fps) * 1000,
    events,
  };
  const report = analyzeFeedbackPacing({ runs: [run] });
  return makeCase(
    'v34-mirror:empty-action-loop',
    'experiments/playoffs/v34/rhythm/core/games.ts',
    'broken',
    'EMPTY_ACTION_LOOP',
    report.status,
    report.findings,
    `microSuccess=${report.tierCounts.micro_success}, stateImpact=${report.tierCounts.state_impact}, ratio=${report.impactPerMicroSuccess?.toFixed(3) ?? 'n/a'}`,
  );
}

/** 8. V3.1 Iron Flower (打铁花): losing run becomes mathematically unsolvable by step 10/30, forcing 20 doomed steps. */
function calibrateV31ForgeDoomedTail(): ExperienceCalibrationCase {
  let s = forgeRules.start(0);
  let firstUnsolvableStep: number | null = null;
  const events: FeedbackEvent[] = [];
  while (!forgeRules.end(s)) {
    const move = forgeRules.moves(s)[0]!; // Naive player hits post 1 repeatedly
    const prevLights = forgeCount(s.lights);
    s = forgeRules.apply(s, move);
    events.push({ tier: 'input_ack', atMs: s.step * 2000, stepIndex: s.step - 1 });
    if (forgeCount(s.lights) > prevLights) {
      events.push({ tier: 'state_impact', atMs: s.step * 2000, stepIndex: s.step - 1 });
    }
    // Exact upper bound: lit so far + remaining future boats + (current boat if unlit and steps remain in it)
    const remainingBoatsAfterCurrent = 5 - forgeBoat(s);
    const currentBoatStillReachable = !forgeIlluminated(s) && s.step < 30 ? 1 : 0;
    const maxReachableLights = forgeCount(s.lights) + remainingBoatsAfterCurrent + currentBoatStillReachable;
    if (firstUnsolvableStep === null && maxReachableLights < 5) {
      firstUnsolvableStep = s.step;
    }
  }
  const ending = forgeRules.end(s)!;
  const report = analyzeFeedbackPacing({
    runs: [{
      seed: 0,
      won: ending.won,
      durationMs: 60_000,
      totalSteps: s.step,
      events,
      firstProvenUnsolvableStep: firstUnsolvableStep,
    }],
  });
  return makeCase(
    'v31-forge:doomed-tail',
    'experiments/playoffs/entries/6cf47d8291/src/core/game.ts',
    'broken',
    'DOOMED_TAIL',
    report.status,
    report.findings,
    `unsolvableAtStep=${firstUnsolvableStep}/${s.step}, doomedTail=${((report.maxDoomedTailRatio ?? 0) * 100).toFixed(1)}%`,
  );
}

/** 9. S3 Enemy Alert Scaling fixture: skipping specimens beats equipping specimens (INVERSE_INCENTIVE). */
function calibrateS3InverseIncentive(): ExperienceCalibrationCase {
  // Faithful micro-model of S3 T73: equipping each basic specimen adds +8 power but triggers +14% enemy alert scaling.
  const simulateChapter = (seed: number, equipSpecimens: boolean): MechanicRunObservation => {
    const enemyBase = 100 + (seed % 7) * 8;
    const specimens = equipSpecimens ? 4 : 0;
    const playerPower = 110 + specimens * 8;
    const enemyPower = enemyBase * (1 + specimens * 0.14);
    const margin = playerPower - enemyPower;
    return { seed, won: margin >= 0, metric: Math.max(0, playerPower - enemyPower + 100) };
  };
  const seeds = Array.from({ length: 14 }, (_, i) => i + 1);
  const report = analyzeMechanicBypass({
    mechanicId: 's3-specimen-equip',
    normal: seeds.map((seed) => simulateChapter(seed, true)),
    inverted: seeds.map((seed) => simulateChapter(seed, false)),
  });
  return makeCase(
    's3-alert-scaling:inverse-incentive',
    'session-3-t73-fixture',
    'broken',
    'INVERSE_INCENTIVE',
    report.status,
    report.findings,
    `normalWin=${((report.normalWinRate ?? 0) * 100).toFixed(0)}%, skipWin=${((report.comparisons[0]?.strategyWinRate ?? 0) * 100).toFixed(0)}%`,
  );
}

/** 10. S3 Brood Mother Egg fixture: 300 HP eggs killed by archers before 2.6s hatch (SIGNATURE_NEVER_REALIZED). */
function calibrateS3EggCancelled(): ExperienceCalibrationCase {
  // Faithful micro-model of S3 T99: 300 HP egg drifts into archer range (~160 DPS), dying at ~1.9s before 2.6s hatch.
  const observations: SignatureMomentObservation[] = Array.from({ length: 10 }, (_, seed) => {
    const eggHp = 300;
    const archerDps = 140 + (seed % 5) * 15;
    const survivalSec = eggHp / archerDps; // 1.50s..2.14s < 2.6s
    const hatched = survivalSec >= 2.6;
    return {
      id: 'brood-egg-hatch',
      label: '移巢母兽首批破卵孵化',
      kind: 'threat',
      seed,
      runDurationMs: 22_000,
      attempted: true,
      completed: hatched,
      firstCompletedAtMs: hatched ? 2600 : null,
      alteredState: hatched,
      abortReason: hatched ? null : 'killed_by_basic_ranged_before_hatch',
    };
  });
  const report = analyzeSignatureMoments({ observations });
  return makeCase(
    's3-brood-egg:signature-cancelled',
    'session-3-t99-fixture',
    'broken',
    'SIGNATURE_NEVER_REALIZED',
    report.status,
    report.findings,
    `completionRate=${((report.moments[0]?.completionRate ?? 0) * 100).toFixed(0)}%`,
  );
}

/** Healthy Control #1: Recursive-combo auto-battler (specimens decisive, Boss volley + combos realize early). */
function calibrateHealthyComboBattler(): ExperienceCalibrationCase {
  const seeds = [1, 2, 3, 4, 5, 6];
  const bypass = analyzeMechanicBypass({
    mechanicId: 'recursive-organ-combo',
    normal: seeds.map((seed) => ({
      seed,
      won: true,
      metric: 180 + seed * 5,
      mechanicOutput: 85 + seed * 3,
      totalOutput: 180 + seed * 5,
      mechanicTriggers: 12,
      mechanicImpactTriggers: 11,
      stateFingerprint: `combo-win-${seed}`,
    })),
    ablation: seeds.map((seed) => ({
      seed,
      won: false,
      metric: 70 + seed * 2,
      stateFingerprint: `no-combo-loss-${seed}`,
    })),
    inverted: seeds.map((seed) => ({
      seed,
      won: seed === 1,
      metric: 80 + seed * 2,
    })),
    myopic: seeds.map((seed) => ({
      seed,
      won: seed <= 2,
      metric: 110 + seed * 3,
    })),
  });
  const sig = analyzeSignatureMoments({
    observations: seeds.map((seed) => ({
      id: 'triple-cannon-volley',
      label: '沉船统帅首轮三炮齐射',
      kind: 'threat',
      seed,
      runDurationMs: 24_000,
      attempted: true,
      completed: true,
      firstCompletedAtMs: 3200 + seed * 100,
      alteredState: true,
    })),
  });
  const pacing = analyzeFeedbackPacing({
    runs: seeds.map((seed) => ({
      seed,
      won: true,
      durationMs: 24_000,
      events: Array.from({ length: 12 }, (_, i) => ([
        { tier: 'input_ack' as const, atMs: i * 1800 },
        { tier: 'micro_success' as const, atMs: i * 1800 + 200 },
        { tier: 'state_impact' as const, atMs: i * 1800 + 400 },
      ])).flat(),
    })),
  });
  const allFindings = [...bypass.findings, ...sig.findings, ...pacing.findings];
  const status: ExperienceGateStatus = allFindings.length === 0 ? 'pass' : 'fail';
  return makeCase(
    'healthy:recursive-combo-battler',
    'positive-control',
    'healthy',
    null,
    status,
    allFindings,
    `contrib=${((bypass.meanContributionShare ?? 0) * 100).toFixed(0)}%, sig=100%, findings=${allFindings.length}`,
  );
}

/** Healthy Control #2: Fixed Overload Survivor (3s countdown forces timely blast for ~34% kills). */
function calibrateHealthyOverdrive(): ExperienceCalibrationCase {
  const seeds = [0, 1, 2, 3];
  const bypass = analyzeMechanicBypass({
    mechanicId: 'forced-overload-vent',
    normal: seeds.map((seed) => ({
      seed,
      won: true,
      metric: 240 + seed * 10,
      mechanicOutput: 82 + seed * 4,
      totalOutput: 240 + seed * 10,
      mechanicTriggers: 4,
      mechanicImpactTriggers: 4,
      idleAtCapRatio: 0.16,
      stateFingerprint: `vented-${seed}`,
    })),
    ignore: seeds.map((seed) => ({
      seed,
      won: false,
      metric: 135 + seed * 5,
    })),
    ablation: seeds.map((seed) => ({
      seed,
      won: false,
      metric: 140 + seed * 5,
      stateFingerprint: `no-vent-${seed}`,
    })),
  });
  const sig = analyzeSignatureMoments({
    observations: seeds.map((seed) => ({
      id: 'overload-blast',
      kind: 'payoff',
      seed,
      runDurationMs: 32_000,
      attempted: true,
      completed: true,
      firstCompletedAtMs: 7500 + seed * 200,
      alteredState: true,
    })),
  });
  const allFindings = [...bypass.findings, ...sig.findings];
  const status: ExperienceGateStatus = allFindings.length === 0 ? 'pass' : 'fail';
  return makeCase(
    'healthy:overdrive-fixed',
    'positive-control',
    'healthy',
    null,
    status,
    allFindings,
    `contrib=${((bypass.meanContributionShare ?? 0) * 100).toFixed(0)}%, idleAtCap=16%, findings=${allFindings.length}`,
  );
}

/** Healthy Control #3: Fixed Continuous-Scroll Rhythm Duel (500ms lead window, immediate parry stagger impact). */
function calibrateHealthyRhythmDuel(): ExperienceCalibrationCase {
  const windows: ReactionWindow[] = Array.from({ length: 8 }, (_, i) => ({
    id: `scroll-beat-${i}`,
    cueAtMs: 1000 + i * 1000 - 500,
    judgeAtMs: 1000 + i * 1000,
    gazeJump: false,
  }));
  const events: FeedbackEvent[] = Array.from({ length: 16 }, (_, i) => ([
    { tier: 'input_ack' as const, atMs: 1000 + i * 1000 },
    { tier: 'micro_success' as const, atMs: 1000 + i * 1000 },
    ...(i % 2 === 0 ? [{ tier: 'state_impact' as const, atMs: 1000 + i * 1000 + 50 }] : []),
  ])).flat();
  const pacing = analyzeFeedbackPacing({
    runs: [{ seed: 0, won: true, durationMs: 18_000, events, reactionWindows: windows }],
  });
  return makeCase(
    'healthy:rhythm-duel-fixed',
    'positive-control',
    'healthy',
    null,
    pacing.status,
    pacing.findings,
    `leadMs=${pacing.worstReactionWindow?.leadMs ?? 'n/a'}, impactRatio=${pacing.impactPerMicroSuccess?.toFixed(2) ?? 'n/a'}`,
  );
}

/** Case 11: Real inc-td v1.0 Recoil Bastion failure — Run 1 trivially cleared all 4 waves and bought 14 upgrades at once. */
function calibrateIncTdV1Run1Buyout(): ExperienceCalibrationCase {
  const report = analyzeProgressionCurve({
    totalTreeNodes: 8,
    runs: [
      { run: 1, won: true, progress: 42, earned: 579, upgradesBought: 14, unlockedNodes: 8 },
      { run: 2, won: true, progress: 38, earned: 1089, upgradesBought: 8, unlockedNodes: 8 },
    ],
  });
  return makeCase(
    'inc-td-v1.0:run1-buyout',
    'inc-td-v1.0-recoil-bastion',
    'broken',
    'SHOP_BUYOUT_COLLAPSE',
    report.status,
    report.findings,
    `run1Won=${report.run1Won}, run1Buys=${report.run1Buys}`,
  );
}

/** Case 12: Real inc-td v1.1 Recoil Bastion failure — polite 1.75x overclock / single-push Vent with no domino cascade. */
function calibrateIncTdV11TimidOverclock(): ExperienceCalibrationCase {
  const report = analyzeClimaxBurst({
    required: true,
    samples: [101, 202, 303, 404].map((seed) => ({
      id: 'polite-vent-ring',
      seed,
      baselineOutput: 12,
      climaxOutput: 21, // 1.75x < 2.5x required
      cascadeDepth: 1, // single push, no domino chain
      setupCount: 0,
    })),
  });
  return makeCase(
    'inc-td-v1.1:timid-overclock',
    'inc-td-v1.1-recoil-bastion',
    'broken',
    'TIMID_CLIMAX_PAYOFF',
    report.status,
    report.findings,
    `burstRatio=${report.medianBurstRatio?.toFixed(2) ?? 'n/a'}x, cascade=${report.medianCascadeDepth ?? 'n/a'}`,
  );
}

/** Case 13: Anti-1-Loop-Void failure — sloppy unplanned tower layout rivals engineered killbox. */
function calibrateLayoutIndifference(): ExperienceCalibrationCase {
  const seeds = [1, 2, 3, 4];
  const report = analyzeBuildDivergence({
    observations: [
      ...seeds.map((seed) => ({ archetypeId: 'killbox-maze', seed, won: true, metric: 100 + seed })),
      ...seeds.map((seed) => ({ archetypeId: 'chain-conduit', seed, won: true, metric: 96 + seed })),
      ...seeds.map((seed) => ({ archetypeId: 'sloppy-random', isSloppyControl: true, seed, won: true, metric: 93 + seed })),
    ],
  });
  return makeCase(
    'single-loop-void:layout-indifference',
    'spatial-depth-fixture',
    'broken',
    'LAYOUT_INDIFFERENCE',
    report.status,
    report.findings,
    `sloppyRatio=${report.sloppyToBestMetricRatio?.toFixed(2) ?? 'n/a'}`,
  );
}

/** Case 14: Real maze-forge v1.1 failure — 66% unspent gold surplus, 18/18 lives untouched, shallow 37% threat depth. */
function calibrateMazeForgeV11Overfunded(): ExperienceCalibrationCase {
  const report = analyzeEconomyTension({
    intendedRuns: [101, 202, 303].map((seed) => ({
      seed,
      won: true,
      totalEarned: 2508,
      totalSpent: 843,
      endUnspent: 1665,
      progressRatio: 1,
      minHealthRatio: 1.0,
      meanThreatDepth: 0.37,
    })),
    underbuiltControl: [101, 202, 303].map((seed) => ({
      seed,
      won: true,
      totalEarned: 2490,
      totalSpent: 365,
      endUnspent: 2125,
      progressRatio: 1,
      minHealthRatio: 1.0,
      meanThreatDepth: 0.4,
    })),
  });
  return makeCase(
    'maze-forge-v1.1:overfunded-easy-cruise',
    'games/maze-forge (v1.1 snapshot)',
    'broken',
    'OVERFUNDED_ECONOMY',
    report.status,
    report.findings,
    `unspent=${((report.meanEndUnspentRatio ?? 0) * 100).toFixed(0)}%, underbuiltWin=${((report.underbuiltWinRate ?? 0) * 100).toFixed(0)}%, depth=${((report.meanThreatDepth ?? 0) * 100).toFixed(0)}%`,
  );
}

/** Case 15: Underbuilt Lv.1-only stomp — tight-looking end gold, but a zero-upgrade central build still beats all waves. */
function calibrateUnderbuiltLv1Stomp(): ExperienceCalibrationCase {
  const report = analyzeEconomyTension({
    intendedRuns: [101, 202, 303].map((seed) => ({
      seed,
      won: true,
      totalEarned: 900,
      totalSpent: 790,
      endUnspent: 110, // 12% unspent — looks tight!
      progressRatio: 1,
      minHealthRatio: 0.85,
      meanThreatDepth: 0.56,
    })),
    underbuiltControl: [101, 202, 303].map((seed) => ({
      seed,
      won: true, // Lv.1-only no-upgrade baseline STILL wins!
      totalEarned: 900,
      totalSpent: 380,
      endUnspent: 520,
      progressRatio: 1,
      minHealthRatio: 0.78,
      meanThreatDepth: 0.62,
    })),
  });
  return makeCase(
    'maze-forge-v1.1:underbuilt-lv1-stomp',
    'games/maze-forge (no-Lv2 baseline)',
    'broken',
    'UNDERBUILT_STOMP',
    report.status,
    report.findings,
    `underbuiltWin=${((report.underbuiltWinRate ?? 0) * 100).toFixed(0)}%, unspent=${((report.meanEndUnspentRatio ?? 0) * 100).toFixed(0)}%`,
  );
}

/** Healthy Control #4: Deep multi-archetype TD with progressive wall, explosive cascade, tight economy & real tension. */
function calibrateHealthyDeepTd(): ExperienceCalibrationCase {
  const prog = analyzeProgressionCurve({
    totalTreeNodes: 8,
    runs: [
      { run: 1, won: false, progress: 17, earned: 28, upgradesBought: 1, unlockedNodes: 4 },
      { run: 2, won: false, progress: 24, earned: 75, upgradesBought: 2, unlockedNodes: 6 },
      { run: 3, won: false, progress: 31, earned: 165, upgradesBought: 2, unlockedNodes: 8 },
      { run: 4, won: true, progress: 40, earned: 340, upgradesBought: 3, unlockedNodes: 8 },
    ],
  });
  const burst = analyzeClimaxBurst({
    required: true,
    samples: [101, 202, 303, 404].map((seed) => ({
      id: 'domino-killbox-detonation',
      seed,
      baselineOutput: 15,
      climaxOutput: 68, // 4.53x burst spike!
      cascadeDepth: 5,
      setupCount: 4,
    })),
  });
  const div = analyzeBuildDivergence({
    observations: [1, 2, 3, 4].flatMap((seed) => [
      { archetypeId: 'maze-pierce', seed, won: true, metric: 420 + seed * 5 },
      { archetypeId: 'oil-detonate-killbox', seed, won: true, metric: 405 + seed * 5 },
      { archetypeId: 'sloppy-scattered', isSloppyControl: true, seed, won: false, metric: 135 + seed * 3 },
    ]),
  });
  const econ = analyzeEconomyTension({
    intendedRuns: [1, 2, 3, 4].map((seed) => ({
      seed,
      won: true,
      totalEarned: 880,
      totalSpent: 790,
      endUnspent: 90,
      progressRatio: 1,
      minHealthRatio: 0.72,
      meanThreatDepth: 0.64,
    })),
    underbuiltControl: [1, 2, 3, 4].map((seed) => ({
      seed,
      won: false,
      totalEarned: 520,
      totalSpent: 340,
      endUnspent: 180,
      progressRatio: 0.625,
      minHealthRatio: 0,
      meanThreatDepth: 0.88,
    })),
  });
  const findings = [...prog.findings, ...burst.findings, ...div.findings, ...econ.findings];
  const status: ExperienceGateStatus = findings.length === 0 ? 'pass' : 'fail';
  return makeCase(
    'healthy:deep-td-multi-archetype',
    'positive-control',
    'healthy',
    null,
    status,
    findings,
    `burst=${burst.medianBurstRatio?.toFixed(1)}x, builds=${div.viableBuildCount}, unspent=${((econ.meanEndUnspentRatio ?? 0) * 100).toFixed(0)}%`,
  );
}

/** Case 16: Real OMP-audit finding — maze-forge v1.2 had an undiscovered Lv.1 Tar+Arc zero-wall zero-upgrade full-HP win. */
function calibrateMazeForgeV12LazyExploit(): ExperienceCalibrationCase {
  const report = analyzeLazyWinProbe({
    minDistinctStrategies: 3,
    runs: [
      // Strawman edge-only bot fails, masking the real exploit...
      ...[101, 202, 303].map((seed) => ({ strategyId: 'edge-railgun-strawman', seed, won: false, progressRatio: 0.5 })),
      // Random unupgraded placement fails sometimes...
      ...[101, 202, 303].map((seed) => ({ strategyId: 'random-lv1-scatter', seed, won: false, progressRatio: 0.67 })),
      // ...but Lv.1 Tar + Arc along midpath (zero walls, zero upgrades, zero skills) cleared 15/15 full HP!
      ...[101, 202, 303].map((seed) => ({ strategyId: 'lv1-tar-arc-midpath-zero-wall', seed, won: true, progressRatio: 1.0 })),
    ],
  });
  return makeCase(
    'maze-forge-v1.2:lazy-tar-arc-exploit',
    'games/maze-forge (fixed historical outcomes, not current rules)',
    'broken',
    'LAZY_WIN_EXPLOIT',
    report.status,
    report.findings,
    `exploits=${report.exploitingStrategies.join(',')}, worstWin=${(report.worstLazyWinRate * 100).toFixed(0)}%`,
  );
}

/** Healthy Control #5 (Self-contained 7-Gate + 5-Strategy Lazy-Win Fixture — decoupled from games/*): derived from verified Slapblade 79/100 baseline metrics. */
function calibrateHealthyMultiGateActionFixture(): ExperienceCalibrationCase {
  const seeds = [101, 202, 303];
  const mech = analyzeMechanicBypass({
    mechanicId: 'kinetic-arena:slap-boost-parry',
    minContributionShare: 0.45,
    normal: seeds.map((seed) => ({
      seed,
      won: true,
      metric: 2040,
      mechanicOutput: 58,
      totalOutput: 60,
      mechanicTriggers: 28,
      mechanicImpactTriggers: 28,
      stateFingerprint: `win:${seed}:slap`,
    })),
    ignore: seeds.map((seed) => ({ seed, won: false, metric: 360, stateFingerprint: `loss:${seed}:ignore` })),
    ablation: seeds.map((seed) => ({ seed, won: false, metric: 310, stateFingerprint: `loss:${seed}:ablate` })),
  });
  const sig = analyzeSignatureMoments({
    minCompletionRate: 0.75,
    maxFirstCompletionRatio: 0.9,
    observations: seeds.flatMap((seed) => [
      { id: 'overdrive_slap', kind: 'payoff', seed, runDurationMs: 60_000, attempted: true, completed: true, firstCompletedAtMs: 1800, alteredState: true },
      { id: 'hostile_parry', kind: 'combo', seed, runDurationMs: 60_000, attempted: true, completed: true, firstCompletedAtMs: 32_000, alteredState: true },
      { id: 'boss_catch', kind: 'threat', seed, runDurationMs: 60_000, attempted: true, completed: true, firstCompletedAtMs: 48_000, alteredState: true },
    ]),
  });
  const pace = analyzeFeedbackPacing({
    minContinuousLeadMs: 350,
    maxImpactGapMs: 7500,
    runs: seeds.map((seed) => ({
      seed,
      won: true,
      durationMs: 60_000,
      totalSteps: 3600,
      events: Array.from({ length: 24 }, (_, i) => ({
        tier: i % 4 === 0 ? 'climax' : i % 2 === 0 ? 'state_impact' : 'micro_success',
        atMs: 1200 + i * 2450,
        stepIndex: 72 + i * 147,
        tag: `ev_${i}`,
      })),
      reactionWindows: [{ id: 'hostile_blade_parry', cueAtMs: 32_000, judgeAtMs: 32_480, gazeJump: false }],
    })),
  });
  const burst = analyzeClimaxBurst({
    required: true,
    minBurstRatio: 2.5,
    minCascadeDepth: 2,
    samples: seeds.flatMap((seed) => [
      { id: 'slap-tier4', seed, baselineOutput: 22, climaxOutput: 142, cascadeDepth: 3, setupCount: 2 },
      { id: 'parry-overdrive', seed, baselineOutput: 22, climaxOutput: 165, cascadeDepth: 4, setupCount: 2 },
    ]),
  });
  const div = analyzeBuildDivergence({
    minViableBuilds: 3,
    maxSloppyMetricRatio: 0.72,
    observations: seeds.flatMap((seed) => [
      { archetypeId: 'tether-arc', seed, won: true, metric: 2040 },
      { archetypeId: 'prism-pinball', seed, won: true, metric: 2010 },
      { archetypeId: 'vortex-nova', seed, won: true, metric: 1990 },
      { archetypeId: 'passive-tier1', isSloppyControl: true, seed, won: false, metric: 360 },
    ]),
  });
  const econ = analyzeEconomyTension({
    maxEndUnspentRatio: 0.28,
    maxUnderbuiltWinRate: 0.34,
    minMeanThreatDepth: 0.45,
    intendedRuns: seeds.map((seed) => ({
      seed,
      won: true,
      totalEarned: 14,
      totalSpent: 12,
      endUnspent: 2,
      progressRatio: 1,
      minHealthRatio: 0.8,
      meanThreatDepth: 0.85,
    })),
    underbuiltControl: seeds.map((seed) => ({
      seed,
      won: false,
      totalEarned: 9,
      totalSpent: 0,
      endUnspent: 9,
      progressRatio: 0.55,
      minHealthRatio: 0,
      meanThreatDepth: 0.95,
    })),
  });
  const lazyStrategies = [
    'passive-tier1',
    'underbuilt-no-mods',
    'recall-only-no-slap',
    'tier2-no-recall-no-mods',
    'mods-never-slap',
  ];
  const lazyReport = analyzeLazyWinProbe({
    minDistinctStrategies: 5,
    runs: lazyStrategies.flatMap((strategyId) =>
      seeds.map((seed) => ({ strategyId, seed, won: false, progressRatio: 0.48 })),
    ),
  });

  const findings = [
    ...mech.findings,
    ...sig.findings,
    ...pace.findings,
    ...burst.findings,
    ...div.findings,
    ...econ.findings,
    ...lazyReport.findings,
  ];
  const status: ExperienceGateStatus = findings.length === 0 ? 'pass' : 'fail';
  return makeCase(
    'healthy:kinetic-action-7gate-fixture',
    'positive-control (decoupled from games/*; human-79 baseline)',
    'healthy',
    null,
    status,
    findings,
    `7-gate fixture, lazyStrategies=${lazyReport.strategyCount}, worstLazyWin=${(lazyReport.worstLazyWinRate * 100).toFixed(0)}%`,
  );
}

export function runExperienceCalibration(): ExperienceCalibrationReport {
  const cases: ExperienceCalibrationCase[] = [
    calibrateOtterBlindBridge(),
    calibrateNightLineMyopic(),
    calibrateV34Lure(),
    calibrateV34Herd(),
    calibrateV34Surge(),
    calibrateV34BeatWindow(),
    calibrateV34MirrorLoop(),
    calibrateV31ForgeDoomedTail(),
    calibrateS3InverseIncentive(),
    calibrateS3EggCancelled(),
    calibrateIncTdV1Run1Buyout(),
    calibrateIncTdV11TimidOverclock(),
    calibrateLayoutIndifference(),
    calibrateMazeForgeV11Overfunded(),
    calibrateUnderbuiltLv1Stomp(),
    calibrateMazeForgeV12LazyExploit(),
    calibrateHealthyComboBattler(),
    calibrateHealthyOverdrive(),
    calibrateHealthyRhythmDuel(),
    calibrateHealthyDeepTd(),
    calibrateHealthyMultiGateActionFixture(),
  ];
  const broken = cases.filter((c) => c.kind === 'broken');
  const healthy = cases.filter((c) => c.kind === 'healthy');
  const brokenCaught = broken.filter((c) => c.passed).length;
  const healthyFalsePositives = healthy.filter((c) => !c.passed).length;
  return {
    ok: brokenCaught === broken.length && healthyFalsePositives === 0,
    brokenTotal: broken.length,
    brokenCaught,
    healthyTotal: healthy.length,
    healthyFalsePositives,
    cases,
  };
}

export function renderExperienceCalibrationMarkdown(report: ExperienceCalibrationReport): string {
  const lines = [
    `# Experience Defect Calibration (${report.brokenCaught}/${report.brokenTotal} broken caught, ${report.healthyFalsePositives}/${report.healthyTotal} false positives)`,
    '',
    '| Case | Source | Kind | Expected | Detected | Status | Detail |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const c of report.cases) {
    lines.push(
      `| ${c.id} | ${c.source} | ${c.kind} | ${c.expectedDefect ?? 'pass'} | ${c.detectedCodes.join(', ') || 'none'} | ${c.passed ? 'PASS' : 'FAIL'} | ${c.summary} |`,
    );
  }
  return lines.join('\n');
}
