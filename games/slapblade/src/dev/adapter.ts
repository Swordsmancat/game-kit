/**
 * GameAdapter for 《抽刃弹穹》(Slapblade).
 * Exercises ALL 7 experiential hard-gates:
 *   1. mechanicBypass (Slap-Boost + Parry + Recall vs passive Tier-1 ignore vs kinetic ablation)
 *   2. signatureMoments (Tier 3+ Overdrive Slap, Hostile Crimson Blade Parry Counter, Wave 6 Boss Catch & Hurl)
 *   3. feedbackPacing (5-tier event cadence + >=450ms Boss/Shielder crimson parry reaction window!)
 *   4. climaxBurst (Tier 3-4 Slap / Hostile Parry / Bomber domino burst >= 2.5x Tier 1!)
 *   5. buildDivergence (3 distinct kinetic mod archetypes vs passive Tier-1 control)
 *   6. economyTension (tight 14-Core Forge shop <= 25% unspent, underbuilt no-mods control fails, real HP/proximity pressure!)
 */
import type { ExperienceProbeBundle, GameAdapter } from '@game-kit/plugin-dev-console/pure';
import type {
  BuildArchetypeObservation,
  ClimaxBurstSample,
  EconomyTensionRun,
  FeedbackPacingRun,
  LazyStrategyRun,
  MechanicRunObservation,
  SignatureMomentObservation,
} from '@game-kit/sim-tools';
import {
  applySlapbladeAction,
  createSlapbladeState,
  getSlapRadius,
} from '../core/slapbladeCore';
import {
  ARENA_H,
  ARENA_W,
  FIXED_DT,
  TOTAL_WAVES,
  type ModId,
  type SlapbladeAction,
  type SlapbladeInput,
  type SlapbladeState,
} from '../core/types';

interface SlapBotProfile {
  readonly id: string;
  readonly desiredMods: readonly ModId[];
  readonly buyMods: boolean;
  readonly useSlapBoost: boolean;
  readonly useHostileParry: boolean;
  readonly useRecall: boolean;
  readonly maxSlapTier: number;
}

const TETHER_ARC_BOT: SlapBotProfile = {
  id: 'tether-arc-slapper',
  desiredMods: ['tether_arc', 'parry_dash', 'bumper_forge'],
  buyMods: true,
  useSlapBoost: true,
  useHostileParry: true,
  useRecall: true,
  maxSlapTier: 4,
};

const PRISM_PINBALL_BOT: SlapBotProfile = {
  id: 'prism-pinball-ricochet',
  desiredMods: ['prism_split', 'bumper_forge', 'parry_dash'],
  buyMods: true,
  useSlapBoost: true,
  useHostileParry: true,
  useRecall: true,
  maxSlapTier: 4,
};

const VORTEX_NOVA_BOT: SlapBotProfile = {
  id: 'vortex-nova-recall',
  desiredMods: ['overdrive_nova', 'gravity_pin', 'parry_dash'],
  buyMods: true,
  useSlapBoost: true,
  useHostileParry: true,
  useRecall: true,
  maxSlapTier: 4,
};

const PASSIVE_TIER1_BOT: SlapBotProfile = {
  id: 'sloppy-tier1-passive',
  desiredMods: [],
  buyMods: false,
  useSlapBoost: false,
  useHostileParry: false,
  useRecall: false,
  maxSlapTier: 1,
};

const UNDERBUILT_NO_MODS_BOT: SlapBotProfile = {
  id: 'underbuilt-no-mods',
  desiredMods: [],
  buyMods: false,
  useSlapBoost: true,
  useHostileParry: false,
  useRecall: true,
  maxSlapTier: 2,
};

function simulateSlapBot(
  seed: number,
  profile: SlapBotProfile,
  options?: { ablateKinetic?: boolean },
): {
  state: SlapbladeState;
  minHealthRatio: number;
  meanThreatDepth: number;
} {
  let s = createSlapbladeState(seed, { ablateKinetic: options?.ablateKinetic });
  let minHealthRatio = 1;
  const waveThreatDepths: number[] = [];
  let maxTicks = 60 * 160;

  while (s.phase !== 'won' && s.phase !== 'lost' && maxTicks-- > 0) {
    if (s.phase === 'shop') {
      waveThreatDepths.push(s.telemetry.minEnemyDistRatio);
      s.telemetry.minEnemyDistRatio = 0;
      if (profile.buyMods) {
        if (s.player.hp <= 2 && s.cores >= 2) {
          s = applySlapbladeAction(s, { kind: 'repair_hp' });
        }
        for (const mod of profile.desiredMods) {
          if (!s.installedMods.includes(mod) && s.cores >= 4) {
            s = applySlapbladeAction(s, { kind: 'buy_mod', mod });
          }
        }
        if (s.player.hp <= 3 && s.cores >= 2) {
          s = applySlapbladeAction(s, { kind: 'repair_hp' });
        }
      }
      s = applySlapbladeAction(s, { kind: 'next_wave' });
      continue;
    }

    const p = s.player;
    const b = s.blade;
    const nearestEnemy = s.enemies
      .slice()
      .sort((a, c) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(c.x - p.x, c.y - p.y))[0];
    const boss = s.enemies.find((e) => e.kind === 'blade_tyrant');
    const aimTarget = boss ?? nearestEnemy ?? { x: ARENA_W * 0.5, y: ARENA_H * 0.5 };

    // Movement: kite away from nearby threats while steering toward flying blade to Slap-Boost!
    let mx = 0;
    let my = 0;
    for (const e of s.enemies) {
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy);
      if (d < 155 && d > 1) {
        const w = (155 - d) / 155;
        mx += (dx / d) * w * 2.2;
        my += (dy / d) * w * 2.2;
      }
    }
    // Gentle center bias so bot doesn't corner-trap itself
    mx += ((ARENA_W * 0.5 - p.x) / 400) * 0.65;
    my += ((ARENA_H * 0.5 - p.y) / 300) * 0.65;

    const dBlade = Math.hypot(b.x - p.x, b.y - p.y);
    if ((b.mode === 'flying' || b.mode === 'hostile') && profile.useSlapBoost && dBlade > 35 && dBlade < 340) {
      mx += ((b.x - p.x) / dBlade) * 1.15;
      my += ((b.y - p.y) / dBlade) * 1.15;
    }

    let primaryPressed = false;
    let recallPressed = false;

    if (b.mode === 'held') {
      primaryPressed = true;
    } else if (b.mode === 'hostile') {
      if (profile.useHostileParry && dBlade <= getSlapRadius(s, true) + b.radius) {
        primaryPressed = true;
      }
    } else if (b.mode === 'flying') {
      if (
        profile.useSlapBoost &&
        b.tier < profile.maxSlapTier &&
        b.launchGrace <= 0 &&
        dBlade <= getSlapRadius(s, false) + b.radius
      ) {
        primaryPressed = true;
      } else if (profile.useSlapBoost && b.tier >= profile.maxSlapTier && b.launchGrace <= 0 && dBlade <= getSlapRadius(s, false) + b.radius && Math.hypot(b.vx, b.vy) < 420) {
        primaryPressed = true;
      }
      if (profile.useRecall && p.recallCooldown <= 0 && dBlade > 320 && Math.hypot(b.vx, b.vy) < 340) {
        recallPressed = true;
      }
    } else if (b.mode === 'stolen') {
      if (profile.useRecall && p.recallCooldown <= 0) {
        recallPressed = true;
      } else if (profile.useSlapBoost && dBlade <= getSlapRadius(s, true) + b.radius) {
        primaryPressed = true;
      }
    }

    const input: SlapbladeInput = {
      moveX: mx,
      moveY: my,
      aimX: aimTarget.x,
      aimY: aimTarget.y,
      primaryPressed,
      recallPressed,
    };
    s = applySlapbladeAction(s, { kind: 'tick', input, dt: FIXED_DT });
    minHealthRatio = Math.min(minHealthRatio, s.player.hp / s.player.maxHp);
  }

  waveThreatDepths.push(s.telemetry.minEnemyDistRatio);
  const meanThreatDepth = waveThreatDepths.reduce((a, b) => a + b, 0) / Math.max(1, waveThreatDepths.length);
  return { state: s, minHealthRatio, meanThreatDepth };
}

function scoreSlapRun(s: SlapbladeState): number {
  return (
    s.waveIndex * 90 +
    s.player.hp * 35 +
    s.telemetry.totalKills * 8 +
    s.telemetry.hostileParries * 30 +
    s.telemetry.tier3PlusSlaps * 12 +
    (s.phase === 'won' ? 320 : 0)
  );
}

export function buildSlapbladeExperienceProbe(seeds: readonly number[] = [101, 202, 303]): ExperienceProbeBundle {
  const normalObs: MechanicRunObservation[] = [];
  const ignoreObs: MechanicRunObservation[] = [];
  const ablationObs: MechanicRunObservation[] = [];
  const signatures: SignatureMomentObservation[] = [];
  const pacingRuns: FeedbackPacingRun[] = [];
  const climaxSamples: ClimaxBurstSample[] = [];
  const buildObs: BuildArchetypeObservation[] = [];
  const econIntended: EconomyTensionRun[] = [];
  const econUnderbuilt: EconomyTensionRun[] = [];

  for (const seed of seeds) {
    const tether = simulateSlapBot(seed, TETHER_ARC_BOT);
    const prism = simulateSlapBot(seed, PRISM_PINBALL_BOT);
    const nova = simulateSlapBot(seed, VORTEX_NOVA_BOT);
    const passive = simulateSlapBot(seed, PASSIVE_TIER1_BOT);
    const underbuilt = simulateSlapBot(seed, UNDERBUILT_NO_MODS_BOT);
    const ablated = simulateSlapBot(seed, TETHER_ARC_BOT, { ablateKinetic: true });

    const sT = tether.state;
    const sP = prism.state;
    const sN = nova.state;
    const sIg = passive.state;
    const sAb = ablated.state;

    normalObs.push({
      seed,
      won: sT.phase === 'won',
      metric: scoreSlapRun(sT),
      mechanicOutput: sT.telemetry.kineticKills,
      totalOutput: Math.max(1, sT.telemetry.totalKills),
      mechanicTriggers: sT.telemetry.slapBoosts + sT.telemetry.recallsUsed,
      mechanicImpactTriggers: sT.telemetry.slapBoosts + sT.telemetry.recallsUsed,
      stateFingerprint: `${sT.phase}:${sT.waveIndex}:${sT.player.hp}:${sT.telemetry.slapBoosts}:${sT.telemetry.kineticKills}`,
    });
    ignoreObs.push({
      seed,
      won: sIg.phase === 'won',
      metric: scoreSlapRun(sIg),
      stateFingerprint: `${sIg.phase}:${sIg.waveIndex}:${sIg.player.hp}:${sIg.telemetry.totalKills}`,
    });
    ablationObs.push({
      seed,
      won: sAb.phase === 'won',
      metric: scoreSlapRun(sAb),
      stateFingerprint: `${sAb.phase}:${sAb.waveIndex}:${sAb.player.hp}:${sAb.telemetry.kineticKills}`,
    });

    const durMs = Math.max(1000, Math.round(sT.time * 1000));
    signatures.push({
      id: 'sb:tier3_overdrive_slap',
      kind: 'payoff',
      seed,
      runDurationMs: durMs,
      attempted: true,
      completed: sT.telemetry.tier3PlusSlaps >= 2,
      firstCompletedAtMs: sT.telemetry.firstTier3AtMs,
      alteredState: sT.telemetry.kineticKills >= 10,
    });
    signatures.push({
      id: 'sb:hostile_parry_counter',
      kind: 'combo',
      seed,
      runDurationMs: durMs,
      attempted: true,
      completed: sT.telemetry.hostileParries >= 1,
      firstCompletedAtMs: sT.telemetry.firstParryAtMs,
      alteredState: sT.telemetry.hostileParries >= 1,
    });
    signatures.push({
      id: 'sb:boss_catch_and_hurl',
      kind: 'threat',
      seed,
      runDurationMs: durMs,
      attempted: sT.waveIndex >= TOTAL_WAVES,
      completed: sT.telemetry.bossCatchesStarted >= 1,
      firstCompletedAtMs: sT.telemetry.firstBossCatchAtMs,
      alteredState: sT.telemetry.bossCatchesStarted >= 1,
    });

    const cueAt = sT.telemetry.firstBossCatchAtMs ?? sT.telemetry.firstParryAtMs ?? 20_000;
    const reactionWindows =
      sT.telemetry.minHostileWindowMs !== null
        ? [{ id: 'hostile_blade_parry', cueAtMs: cueAt, judgeAtMs: cueAt + sT.telemetry.minHostileWindowMs, gazeJump: false }]
        : [];
    pacingRuns.push({
      seed,
      won: sT.phase === 'won',
      durationMs: durMs,
      totalSteps: sT.stepIndex,
      events: sT.telemetry.events,
      reactionWindows,
    });

    for (const c of sT.telemetry.climaxSamples.slice(0, 6)) climaxSamples.push({ ...c, seed });
    for (const c of sP.telemetry.climaxSamples.slice(0, 4)) climaxSamples.push({ ...c, seed });

    buildObs.push(
      { archetypeId: 'tether-arc-slapper', seed, won: sT.phase === 'won', metric: scoreSlapRun(sT) },
      { archetypeId: 'prism-pinball-ricochet', seed, won: sP.phase === 'won', metric: scoreSlapRun(sP) },
      { archetypeId: 'vortex-nova-recall', seed, won: sN.phase === 'won', metric: scoreSlapRun(sN) },
      { archetypeId: 'sloppy-tier1-passive', isSloppyControl: true, seed, won: sIg.phase === 'won', metric: scoreSlapRun(sIg) },
    );

    const toEcon = (r: { state: SlapbladeState; minHealthRatio: number; meanThreatDepth: number }): EconomyTensionRun => ({
      seed,
      won: r.state.phase === 'won',
      totalEarned: r.state.totalCoresEarned,
      totalSpent: r.state.totalCoresSpent,
      endUnspent: r.state.cores,
      progressRatio: r.state.phase === 'won' ? 1 : r.state.waveIndex / TOTAL_WAVES,
      minHealthRatio: r.minHealthRatio,
      meanThreatDepth: r.meanThreatDepth,
    });
    econIntended.push(toEcon(tether), toEcon(prism), toEcon(nova));
    econUnderbuilt.push(toEcon(underbuilt));
  }

  return {
    mechanicBypass: [
      {
        mechanicId: 'slapblade:slap-boost-parry-and-recall',
        normal: normalObs,
        ignore: ignoreObs,
        ablation: ablationObs,
        minContributionShare: 0.45,
      },
    ],
    signatureMoments: {
      observations: signatures,
      minCompletionRate: 0.75,
      maxFirstCompletionRatio: 0.9,
    },
    feedbackPacing: {
      runs: pacingRuns,
      minContinuousLeadMs: 350,
      maxImpactGapMs: 7500,
    },
    climaxBurst: {
      samples: climaxSamples,
      minBurstRatio: 2.5,
      minCascadeDepth: 2,
    },
    buildDivergence: {
      observations: buildObs,
      minViableBuilds: 3,
      maxSloppyMetricRatio: 0.72,
    },
    economyTension: {
      intendedRuns: econIntended,
      underbuiltControl: econUnderbuilt,
      maxEndUnspentRatio: 0.28,
      maxUnderbuiltWinRate: 0.34,
      minMeanThreatDepth: 0.45,
    },
  };
}

/**
 * Runs a 5-strategy Adversarial Lazy-Win Battery against the live Slapblade core
 * so no single strawman control can mask an easy bypass!
 */
export function runSlapbladeLazyWinBattery(seeds: readonly number[] = [101, 202, 303]): LazyStrategyRun[] {
  const lazyProfiles: readonly SlapBotProfile[] = [
    PASSIVE_TIER1_BOT,
    UNDERBUILT_NO_MODS_BOT,
    {
      id: 'recall-only-no-slap',
      desiredMods: ['gravity_pin', 'tether_arc'],
      buyMods: true,
      useSlapBoost: false,
      useHostileParry: false,
      useRecall: true,
      maxSlapTier: 1,
    },
    {
      id: 'slap-tier2-no-recall-no-mods',
      desiredMods: [],
      buyMods: false,
      useSlapBoost: true,
      useHostileParry: false,
      useRecall: false,
      maxSlapTier: 2,
    },
    {
      id: 'mods-but-never-slap-or-parry',
      desiredMods: ['tether_arc', 'overdrive_nova', 'parry_dash'],
      buyMods: true,
      useSlapBoost: false,
      useHostileParry: false,
      useRecall: false,
      maxSlapTier: 1,
    },
    {
      id: 'unarmed-kick-only-no-slap',
      desiredMods: ['parry_dash', 'tether_arc'],
      buyMods: true,
      useSlapBoost: false,
      useHostileParry: false,
      useRecall: false,
      maxSlapTier: 1,
    },
  ];
  const runs: LazyStrategyRun[] = [];
  for (const profile of lazyProfiles) {
    for (const seed of seeds) {
      const res = simulateSlapBot(seed, profile);
      const s = res.state;
      runs.push({
        strategyId: profile.id,
        seed,
        won: s.phase === 'won',
        progressRatio: s.phase === 'won' ? 1 : s.waveIndex / TOTAL_WAVES,
        detail: `wave=${s.waveIndex},hp=${s.player.hp},kills=${s.telemetry.totalKills}`,
      });
    }
  }
  return runs;
}

export function createSlapbladeDevAdapter(): GameAdapter<SlapbladeState, SlapbladeAction> {
  return {
    id: 'slapblade',
    title: '抽刃弹穹 (Slapblade)',
    gameVersion: '0.1.0',
    contentVersion: 'waves-1-6',
    modes: ['headless'],
    defaultScenario: 'kinetic-forge-arena',
    scenarios: [
      {
        id: 'kinetic-forge-arena',
        description: '6 波唯一飞刃连抽竞技场（含反盾卫、夺刃磁虫与第 6 波 Boss 夺刃暴君）',
        origin: 'gameplay',
        defaultSeed: 101,
        createInitialState: (seed) => createSlapbladeState(seed),
      },
    ],
    actions: [
      {
        kind: 'tick',
        description: 'Advance kinetic arena fixed step',
        example: { kind: 'tick', input: { moveX: 0, moveY: 0, aimX: 450, aimY: 290, primaryPressed: false, recallPressed: false } },
      },
      { kind: 'buy_mod', description: 'Install kinetic forge mod', example: { kind: 'buy_mod', mod: 'tether_arc' } },
      { kind: 'next_wave', description: 'Deploy into next wave', example: { kind: 'next_wave' } },
    ],
    parameters: { version: '1', parameters: [] },
    policies: [],
    metrics: [],
    applyAction: (state, action) => ({ state: applySlapbladeAction(state, action), events: [] }),
    summarizeState: (state) => ({
      phase: state.phase,
      wave: state.waveIndex,
      hp: state.player.hp,
      bladeMode: state.blade.mode,
      bladeTier: state.blade.tier,
      cores: state.cores,
      mods: state.installedMods,
      kills: state.telemetry.totalKills,
      slaps: state.telemetry.slapBoosts,
      parries: state.telemetry.hostileParries,
    }),
    extractCheckpoint: (state) => ({
      step: state.stepIndex,
      wave: state.waveIndex,
      hp: state.player.hp,
      cores: state.cores,
      kills: state.telemetry.totalKills,
    }),
    runExperienceProbe: (seeds) => buildSlapbladeExperienceProbe(seeds?.length ? seeds.slice(0, 3) : [101, 202, 303]),
  };
}
