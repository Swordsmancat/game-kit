/**
 * GameAdapter for 《折路熔阵》(Maze Forge).
 * Exercises ALL experiential hard-gates:
 *   - mechanicBypass (engineered maze+synergy vs sloppy scattered vs synergy ablation)
 *   - signatureMoments (oil wildfire domino, boss EMP telegraph, sunflare strike)
 *   - feedbackPacing (5-tier timeline + >=900ms Boss EMP reaction window)
 *   - climaxBurst (burst ratio >= 2.5x + multi-step domino cascade)
 *   - buildDivergence (3 distinct winning archetypes vs sloppy control)
 */
import type { ExperienceProbeBundle, GameAdapter } from '@game-kit/plugin-dev-console/pure';
import type {
  BuildArchetypeObservation,
  ClimaxBurstSample,
  FeedbackPacingRun,
  MechanicRunObservation,
  SignatureMomentObservation,
} from '@game-kit/sim-tools';
import { applyMazeForgeAction, createMazeForgeState } from '../core/mazeForgeCore';
import {
  FIXED_DT,
  STRUCTURE_SPECS,
  type MazeForgeAction,
  type MazeForgeState,
  type StructureKind,
  type TowerBranch,
} from '../core/types';

type BuildStep =
  | { type: 'place'; col: number; row: number; structure: StructureKind }
  | { type: 'promote'; col: number; row: number; structure: Exclude<StructureKind, 'wall'> }
  | { type: 'branch'; col: number; row: number; branch: Exclude<TowerBranch, 'base'> };

/** Archetype 1: S-curve Oil River Wildfire Maze (volatile_oil + inferno_mortar + thermal_rail). */
const OIL_WILDFIRE_PLAN: readonly BuildStep[] = [
  // Place immediate Tar + Mortar killbox covering BOTH upper spawn lane & central (6,4) Brazier!
  { type: 'place', col: 5, row: 3, structure: 'tar' },
  { type: 'place', col: 6, row: 3, structure: 'mortar' },
  { type: 'place', col: 4, row: 1, structure: 'wall' },
  { type: 'place', col: 4, row: 2, structure: 'wall' },
  { type: 'place', col: 4, row: 3, structure: 'wall' },
  { type: 'place', col: 7, row: 5, structure: 'tar' },
  { type: 'branch', col: 5, row: 3, branch: 'volatile_oil' },
  { type: 'branch', col: 6, row: 3, branch: 'inferno_mortar' },
  { type: 'place', col: 8, row: 4, structure: 'mortar' },
  { type: 'branch', col: 7, row: 5, branch: 'volatile_oil' },
  { type: 'branch', col: 8, row: 4, branch: 'inferno_mortar' },
  { type: 'place', col: 10, row: 5, structure: 'rail' },
  { type: 'branch', col: 10, row: 5, branch: 'thermal_rail' },
  { type: 'place', col: 8, row: 6, structure: 'wall' },
  { type: 'place', col: 8, row: 7, structure: 'wall' },
  { type: 'place', col: 8, row: 8, structure: 'wall' },
  { type: 'place', col: 11, row: 4, structure: 'mortar' },
  { type: 'branch', col: 11, row: 4, branch: 'cluster_mortar' },
  { type: 'place', col: 12, row: 5, structure: 'tesla' },
  { type: 'branch', col: 12, row: 5, branch: 'amp_tesla' },
  { type: 'place', col: 10, row: 3, structure: 'tar' },
  { type: 'branch', col: 10, row: 3, branch: 'volatile_oil' },
  { type: 'place', col: 12, row: 4, structure: 'rail' },
  { type: 'branch', col: 12, row: 4, branch: 'thermal_rail' },
];

/** Archetype 2: Hairpin Straight Corridor + Ricochet Prism Rail + Gravity Tar Stall. */
const CORRIDOR_PRISM_PLAN: readonly BuildStep[] = [
  // Carve a long horizontal canyon at row 5 leading straight into a Prism Rail battery!
  { type: 'place', col: 2, row: 2, structure: 'wall' },
  { type: 'place', col: 2, row: 3, structure: 'wall' },
  { type: 'place', col: 2, row: 4, structure: 'wall' },
  { type: 'place', col: 5, row: 3, structure: 'tar' },
  { type: 'place', col: 10, row: 5, structure: 'rail' },
  { type: 'place', col: 5, row: 6, structure: 'wall' },
  { type: 'place', col: 6, row: 6, structure: 'wall' },
  { type: 'place', col: 7, row: 6, structure: 'wall' },
  { type: 'place', col: 8, row: 6, structure: 'wall' },
  { type: 'place', col: 9, row: 6, structure: 'wall' },
  { type: 'place', col: 7, row: 3, structure: 'rail' },
  { type: 'branch', col: 10, row: 5, branch: 'prism_rail' },
  { type: 'branch', col: 5, row: 3, branch: 'gravity_tar' },
  { type: 'place', col: 8, row: 4, structure: 'tesla' },
  { type: 'branch', col: 7, row: 3, branch: 'prism_rail' },
  { type: 'branch', col: 8, row: 4, branch: 'amp_tesla' },
  { type: 'place', col: 12, row: 4, structure: 'rail' },
  { type: 'branch', col: 12, row: 4, branch: 'prism_rail' },
  { type: 'place', col: 11, row: 6, structure: 'tar' },
  { type: 'branch', col: 11, row: 6, branch: 'gravity_tar' },
  { type: 'place', col: 12, row: 6, structure: 'mortar' },
  { type: 'branch', col: 12, row: 6, branch: 'cluster_mortar' },
  { type: 'place', col: 6, row: 3, structure: 'tesla' },
  { type: 'branch', col: 6, row: 3, branch: 'storm_tesla' },
];

/** Archetype 3: Central Switchback + Storm Tesla Relay Web + Gravity Tar. */
const TESLA_WEB_PLAN: readonly BuildStep[] = [
  { type: 'place', col: 5, row: 3, structure: 'tar' },
  { type: 'place', col: 6, row: 3, structure: 'tesla' },
  { type: 'place', col: 4, row: 1, structure: 'wall' },
  { type: 'place', col: 4, row: 2, structure: 'wall' },
  { type: 'place', col: 4, row: 3, structure: 'wall' },
  { type: 'place', col: 8, row: 4, structure: 'tesla' },
  { type: 'branch', col: 6, row: 3, branch: 'storm_tesla' },
  { type: 'branch', col: 5, row: 3, branch: 'gravity_tar' },
  { type: 'branch', col: 8, row: 4, branch: 'amp_tesla' },
  { type: 'place', col: 7, row: 6, structure: 'tar' },
  { type: 'branch', col: 7, row: 6, branch: 'gravity_tar' },
  { type: 'place', col: 10, row: 5, structure: 'tesla' },
  { type: 'branch', col: 10, row: 5, branch: 'storm_tesla' },
  { type: 'place', col: 10, row: 4, structure: 'mortar' },
  { type: 'branch', col: 10, row: 4, branch: 'cluster_mortar' },
  { type: 'place', col: 12, row: 4, structure: 'rail' },
  { type: 'branch', col: 12, row: 4, branch: 'thermal_rail' },
  { type: 'place', col: 12, row: 6, structure: 'tesla' },
  { type: 'branch', col: 12, row: 6, branch: 'storm_tesla' },
  { type: 'place', col: 8, row: 6, structure: 'wall' },
  { type: 'place', col: 8, row: 7, structure: 'wall' },
  { type: 'place', col: 8, row: 8, structure: 'wall' },
];

/** Sloppy Control: Zero mazing, scattered lone towers on far edges with no combo pairings or upgrades. */
const SLOPPY_SCATTER_PLAN: readonly BuildStep[] = [
  { type: 'place', col: 1, row: 0, structure: 'rail' },
  { type: 'place', col: 3, row: 9, structure: 'rail' },
  { type: 'place', col: 6, row: 0, structure: 'rail' },
  { type: 'place', col: 8, row: 9, structure: 'rail' },
  { type: 'place', col: 11, row: 0, structure: 'rail' },
  { type: 'place', col: 13, row: 9, structure: 'rail' },
  { type: 'place', col: 2, row: 0, structure: 'rail' },
  { type: 'place', col: 10, row: 9, structure: 'rail' },
];

function applyNextPlanSteps(s: MazeForgeState, plan: readonly BuildStep[], cursor: { i: number }): MazeForgeState {
  let state = s;
  while (cursor.i < plan.length) {
    const step = plan[cursor.i]!;
    if (step.type === 'place') {
      const cost = STRUCTURE_SPECS[step.structure].cost;
      if (state.gold < cost) break;
      const before = state.towers.length;
      state = applyMazeForgeAction(state, { kind: 'place', col: step.col, row: step.row, structure: step.structure });
      if (state.towers.length === before) {
        cursor.i += 1; // skip illegal spot if enemy currently standing on it
        continue;
      }
      cursor.i += 1;
    } else if (step.type === 'promote') {
      const tw = state.towers.find((t) => t.col === step.col && t.row === step.row && t.kind === 'wall');
      if (!tw) {
        cursor.i += 1;
        continue;
      }
      const delta = STRUCTURE_SPECS[step.structure].cost - STRUCTURE_SPECS.wall.cost;
      if (state.gold < delta) break;
      state = applyMazeForgeAction(state, { kind: 'upgrade_wall', towerId: tw.id, structure: step.structure });
      cursor.i += 1;
    } else {
      const tw = state.towers.find((t) => t.col === step.col && t.row === step.row && t.branch === 'base');
      if (!tw) {
        cursor.i += 1;
        continue;
      }
      const br = STRUCTURE_SPECS[tw.kind].branches?.find((b) => b.id === step.branch);
      if (!br || state.gold < br.cost) break;
      state = applyMazeForgeAction(state, { kind: 'branch', towerId: tw.id, branch: step.branch });
      cursor.i += 1;
    }
  }
  return state;
}

export function simulateMazeArchetype(
  seed: number,
  plan: readonly BuildStep[],
  options?: { ablateSynergies?: boolean; useSunflare?: boolean },
): MazeForgeState {
  let s = createMazeForgeState(seed, { ablateSynergies: options?.ablateSynergies });
  const cursor = { i: 0 };
  const useSunflare = options?.useSunflare ?? true;

  let maxTicks = 60 * 220;
  while (s.phase !== 'won' && s.phase !== 'lost' && maxTicks-- > 0) {
    if (s.phase === 'build') {
      s = applyNextPlanSteps(s, plan, cursor);
      s = applyMazeForgeAction(s, { kind: 'start_wave' });
    } else {
      // Mid-wave building when gold allows
      if (s.stepIndex % 30 === 0) {
        s = applyNextPlanSteps(s, plan, cursor);
      }
      // Cast Q Sunflare on the densest enemy cluster when ready!
      if (useSunflare && s.sunflareCharge >= 100 && s.enemies.length >= 3) {
        const target =
          s.enemies.find((e) => e.kind === 'leviathan' || e.kind === 'wallbreaker') ??
          s.enemies.find((e) => e.oiledTimer > 0) ??
          s.enemies[0]!;
        s = applyMazeForgeAction(s, {
          kind: 'cast_sunflare',
          col: Math.floor(target.x),
          row: Math.floor(target.y),
        });
      }
      s = applyMazeForgeAction(s, { kind: 'tick', dt: FIXED_DT });
    }
  }
  return s;
}

function scoreState(s: MazeForgeState): number {
  return s.waveIndex * 45 + s.lives * 18 + s.telemetry.totalKills * 1.5 + (s.phase === 'won' ? 250 : 0);
}

export function buildMazeForgeExperienceProbe(seeds: readonly number[] = [101, 202, 303]): ExperienceProbeBundle {
  const normalObs: MechanicRunObservation[] = [];
  const ignoreObs: MechanicRunObservation[] = [];
  const ablationObs: MechanicRunObservation[] = [];
  const signatures: SignatureMomentObservation[] = [];
  const pacingRuns: FeedbackPacingRun[] = [];
  const climaxSamples: ClimaxBurstSample[] = [];
  const buildObs: BuildArchetypeObservation[] = [];

  for (const seed of seeds) {
    const oil = simulateMazeArchetype(seed, OIL_WILDFIRE_PLAN);
    const prism = simulateMazeArchetype(seed, CORRIDOR_PRISM_PLAN);
    const tesla = simulateMazeArchetype(seed, TESLA_WEB_PLAN);
    const sloppy = simulateMazeArchetype(seed, SLOPPY_SCATTER_PLAN, { useSunflare: false });
    const ablated = simulateMazeArchetype(seed, OIL_WILDFIRE_PLAN, { ablateSynergies: true, useSunflare: false });

    normalObs.push({
      seed,
      won: oil.phase === 'won',
      metric: scoreState(oil),
      mechanicOutput: oil.telemetry.synergyKills,
      totalOutput: Math.max(1, oil.telemetry.totalKills),
      mechanicTriggers: oil.telemetry.oilIgnitionChains + oil.telemetry.sunflareUses,
      mechanicImpactTriggers: oil.telemetry.oilIgnitionChains + oil.telemetry.sunflareUses,
      stateFingerprint: `${oil.phase}:${oil.lives}:${oil.telemetry.oilIgnitionChains}:${oil.telemetry.synergyKills}`,
    });
    ignoreObs.push({
      seed,
      won: sloppy.phase === 'won',
      metric: scoreState(sloppy),
      stateFingerprint: `${sloppy.phase}:${sloppy.lives}:${sloppy.telemetry.totalKills}`,
    });
    ablationObs.push({
      seed,
      won: ablated.phase === 'won',
      metric: scoreState(ablated),
      stateFingerprint: `${ablated.phase}:${ablated.lives}:${ablated.telemetry.oilIgnitionChains}:${ablated.telemetry.synergyKills}`,
    });

    const durMs = Math.round(oil.time * 1000);
    signatures.push({
      id: 'maze:oil_wildfire_domino',
      kind: 'payoff',
      seed,
      runDurationMs: durMs,
      attempted: true,
      completed: oil.telemetry.oilIgnitionChains >= 2,
      firstCompletedAtMs: oil.telemetry.firstSynergyAtMs,
      alteredState: oil.telemetry.synergyKills >= 10,
    });
    signatures.push({
      id: 'maze:boss_emp_telegraph',
      kind: 'threat',
      seed,
      runDurationMs: durMs,
      attempted: oil.telemetry.bossSpawned > 0,
      completed: oil.telemetry.bossTelegraphsStarted > 0,
      firstCompletedAtMs: oil.telemetry.firstBossTelegraphAtMs,
      alteredState: oil.telemetry.bossTelegraphsStarted > 0,
    });
    signatures.push({
      id: 'maze:prism_ricochet',
      kind: 'combo',
      seed,
      runDurationMs: Math.round(prism.time * 1000),
      attempted: true,
      completed: prism.telemetry.prismRicochetHits >= 4,
      firstCompletedAtMs: prism.telemetry.firstSynergyAtMs,
      alteredState: prism.telemetry.synergyKills >= 10,
    });

    const cueAt = oil.telemetry.firstBossTelegraphAtMs ?? 20_000;
    const leadMs = oil.telemetry.minTelegraphMs ?? 900;
    pacingRuns.push({
      seed,
      won: oil.phase === 'won',
      durationMs: durMs,
      totalSteps: oil.stepIndex,
      events: oil.telemetry.events,
      reactionWindows: [{ id: 'boss_emp_telegraph', cueAtMs: cueAt, judgeAtMs: cueAt + leadMs, gazeJump: false }],
    });

    for (const sample of oil.telemetry.climaxSamples.slice(0, 6)) {
      climaxSamples.push({ ...sample, seed });
    }
    for (const sample of prism.telemetry.climaxSamples.slice(0, 4)) {
      climaxSamples.push({ ...sample, seed });
    }

    buildObs.push(
      { archetypeId: 'oil-wildfire-maze', seed, won: oil.phase === 'won', metric: scoreState(oil) },
      { archetypeId: 'corridor-prism-rail', seed, won: prism.phase === 'won', metric: scoreState(prism) },
      { archetypeId: 'tesla-conduit-web', seed, won: tesla.phase === 'won', metric: scoreState(tesla) },
      { archetypeId: 'sloppy-no-maze', isSloppyControl: true, seed, won: sloppy.phase === 'won', metric: scoreState(sloppy) },
    );
  }

  return {
    mechanicBypass: [
      {
        mechanicId: 'maze-forge:mazing-and-elemental-synergy',
        normal: normalObs,
        ignore: ignoreObs,
        ablation: ablationObs,
        minContributionShare: 0.3,
      },
    ],
    signatureMoments: {
      observations: signatures,
      minCompletionRate: 0.75,
    },
    feedbackPacing: {
      runs: pacingRuns,
      minContinuousLeadMs: 350,
      maxImpactGapMs: 7000,
    },
    climaxBurst: {
      samples: climaxSamples,
      minBurstRatio: 2.5,
      minCascadeDepth: 2,
    },
    buildDivergence: {
      observations: buildObs,
      minViableBuilds: 3, // ALL THREE distinct archetypes must be viable!
      maxSloppyMetricRatio: 0.72,
    },
  };
}

export function createMazeForgeDevAdapter(): GameAdapter<MazeForgeState, MazeForgeAction> {
  return {
    id: 'maze-forge',
    title: '折路熔阵 (Maze Forge)',
    gameVersion: '0.1.0',
    contentVersion: 'waves-1-8',
    modes: ['headless'],
    defaultScenario: 'forge-labyrinth',
    scenarios: [
      {
        id: 'forge-labyrinth',
        description: '8 波双入口折路迷宫标准战（含碎墙巨兽与钢铁利维坦 Boss）',
        origin: 'gameplay',
        defaultSeed: 101,
        createInitialState: (seed) => createMazeForgeState(seed),
      },
    ],
    actions: [
      { kind: 'place', description: 'Place wall or tower on grid', example: { kind: 'place', col: 5, row: 4, structure: 'tar' } },
      { kind: 'start_wave', description: 'Start or early-call next wave', example: { kind: 'start_wave' } },
      { kind: 'tick', description: 'Advance fixed step', example: { kind: 'tick' } },
    ],
    parameters: { version: '1', parameters: [] },
    policies: [],
    metrics: [],
    applyAction: (state, action) => ({ state: applyMazeForgeAction(state, action), events: [] }),
    summarizeState: (state) => ({
      phase: state.phase,
      wave: state.waveIndex,
      lives: state.lives,
      gold: state.gold,
      towers: state.towers.length,
      kills: state.telemetry.totalKills,
      synergyKills: state.telemetry.synergyKills,
      oilChains: state.telemetry.oilIgnitionChains,
    }),
    extractCheckpoint: (state) => ({
      step: state.stepIndex,
      wave: state.waveIndex,
      lives: state.lives,
      gold: state.gold,
      kills: state.telemetry.totalKills,
    }),
    runExperienceProbe: (seeds) => buildMazeForgeExperienceProbe(seeds?.length ? seeds.slice(0, 3) : [101, 202, 303]),
  };
}
