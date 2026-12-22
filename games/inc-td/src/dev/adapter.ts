/**
 * GameAdapter for `games/inc-td` Phase 1 Dual-Toy Evaluation (Arc Relay + Recoil Bastion).
 * Runs BOTH:
 *   1. Multi-run incremental pacing curve verification (Run 1 early collapse + 1-2 upgrades -> progressive unlock -> Run 4-5 breakthrough)
 *   2. Experiential hard-gate probes (`runExperienceProbe`) on BOTH Toy A and Toy B!
 */
import type { ExperienceProbeBundle, GameAdapter } from '@game-kit/plugin-dev-console/pure';
import type { FeedbackPacingRun, MechanicRunObservation, SignatureMomentObservation } from '@game-kit/sim-tools';
import {
  applyArcRelayAction,
  ARC_UPGRADES,
  createArcRelayState,
  createInitialArcMeta,
  CRUSHER_TELEGRAPH_S,
  getArcStats,
  isArcUpgradeUnlocked,
  type ArcMetaState,
  type ArcRelayAction,
  type ArcRelayState,
} from '../core/arcRelay';
import {
  applyRecoilBastionAction,
  createInitialRecoilMeta,
  createRecoilBastionState,
  getRecoilStats,
  isRecoilUpgradeUnlocked,
  RAMMER_TELEGRAPH_S,
  RECOIL_UPGRADES,
  RED_ZONE_THRESHOLD,
  type RecoilBastionAction,
  type RecoilBastionState,
  type RecoilMetaState,
} from '../core/recoilBastion';
import { FIXED_DT } from '../core/math';

export type IncTdState =
  | { toy: 'arc-relay'; arc: ArcRelayState }
  | { toy: 'recoil-bastion'; recoil: RecoilBastionState };

export type IncTdAction =
  | { kind: 'arc'; action: ArcRelayAction }
  | { kind: 'recoil'; action: RecoilBastionAction };

export interface MultiRunStepSummary {
  run: number;
  won: boolean;
  survivedSec: number;
  waveReached: number;
  earned: number;
  bought: string[];
  unlockedTotal: number;
}

function buildMidgameArcMeta(): ArcMetaState {
  // Representative Run 4 progressive build (unlocked via Tier 1 -> Tier 2 -> Tier 3)
  return {
    ...createInitialArcMeta(),
    runNumber: 4,
    upgrades: {
      node_cap: 2, // 4 slots
      pulse_cadence: 2,
      unlock_capacitor: 1,
      unlock_vortex: 1,
      chain_hops: 2, // 6 hops
      tri_prism: 1,
      nova_cascade: 1,
      magnet_harvest: 1,
    },
    savedLayout: [
      { kind: 'prism', x: 108, y: -24 },
      { kind: 'vortex', x: -96, y: 64 },
      { kind: 'capacitor', x: 18, y: 120 },
      { kind: 'prism', x: -102, y: -64 },
    ],
  };
}

function buildMidgameRecoilMeta(): RecoilMetaState {
  // Representative Run 4 progressive build (Slag Mark + Chain Ignite + Pierce + Ore Bomb + Magma Laser)
  return {
    ...createInitialRecoilMeta(),
    runNumber: 4,
    upgrades: {
      heavy_slug: 2,
      slag_blast: 2,
      pierce_rail: 1,
      ore_bomb: 1,
      chain_ignite: 1,
      magma_laser: 1,
      vortex_siphon: 1,
      jackpot_forge: 1,
    },
  };
}

export function simulateArcRun(
  seed: number,
  mode: 'normal' | 'ignore' | 'ablation',
  meta?: ArcMetaState,
): { state: ArcRelayState; obs: MechanicRunObservation } {
  let s = createArcRelayState(seed, {
    meta,
    ablateRelays: mode === 'ablation',
    emptyStart: mode === 'ignore',
  });

  if (mode === 'normal' || mode === 'ablation') {
    const stats = getArcStats(s.meta);
    // Fill any empty slots using unlocked node types
    const desired: Array<{ kind: 'prism' | 'capacitor' | 'vortex'; x: number; y: number }> = [
      { kind: 'prism', x: 108, y: -24 },
      { kind: stats.capacitorUnlocked ? 'capacitor' : 'prism', x: -96, y: 66 },
      { kind: stats.vortexUnlocked ? 'vortex' : 'prism', x: 18, y: 124 },
      { kind: 'prism', x: -100, y: -66 },
      { kind: stats.capacitorUnlocked ? 'capacitor' : 'prism', x: 112, y: 88 },
    ];
    for (const spot of desired) {
      if (s.nodes.length >= stats.nodeCap) break;
      s = applyArcRelayAction(s, { kind: 'place_node', relayKind: spot.kind, x: spot.x, y: spot.y });
    }
  }

  let overdriveTriggered = false;
  let maxTicks = 60 * 48;
  while (s.phase === 'playing' && maxTicks-- > 0) {
    if (s.crystals.length > 0) {
      const c = s.crystals[0]!;
      s = applyArcRelayAction(s, { kind: 'move_cursor', x: c.x, y: c.y });
    }
    // Only call early overdrive on upgraded runs when core is healthy
    if ((mode === 'normal' || mode === 'ablation') && meta && !overdriveTriggered && s.time >= 7.5 && s.coreHp > 50) {
      overdriveTriggered = true;
      s = applyArcRelayAction(s, { kind: 'overdrive_wave' });
    }
    s = applyArcRelayAction(s, { kind: 'tick', dt: FIXED_DT });
  }

  const obs: MechanicRunObservation = {
    seed,
    won: s.runWon === true,
    metric: s.runCrystals + (s.runWon ? 60 : 0) + s.coreHp * 0.5,
    mechanicOutput: s.telemetry.relayKills,
    totalOutput: Math.max(1, s.telemetry.totalKills),
    mechanicTriggers: s.telemetry.novaCount + s.telemetry.vortexPullCount + s.telemetry.overdriveCalls,
    mechanicImpactTriggers: s.telemetry.novaCount + s.telemetry.vortexPullCount + s.telemetry.overdriveCalls,
    stateFingerprint: `${s.runWon}:${Math.round(s.coreHp)}:${s.telemetry.totalKills}:${s.telemetry.novaCount}`,
  };
  return { state: s, obs };
}

export function simulateRecoilRun(
  seed: number,
  mode: 'normal' | 'ignore' | 'hoard' | 'ablation',
  meta?: RecoilMetaState,
): { state: RecoilBastionState; obs: MechanicRunObservation } {
  let s = createRecoilBastionState(seed, {
    meta,
    ablateKineticAndVent: mode === 'ablation',
  });

  let maxTicks = 60 * 48;
  while (s.phase === 'playing' && maxTicks-- > 0) {
    if (s.enemies.length > 0) {
      const target = [...s.enemies].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0]!;
      s = applyRecoilBastionAction(s, { kind: 'aim', x: target.x, y: target.y });
    }

    if (mode === 'normal' || mode === 'ablation') {
      // Paint Slag aggressively into Red Zone (70..95%), then hit Thermal Detonate when >=2 enemies are marked or near 92%!
      const markedEnemies = s.enemies.filter((e) => e.slagStacks > 0).length;
      if (s.overheatTimer <= 0 && s.heat >= 76 && (markedEnemies >= 3 || s.heat >= 91)) {
        s = applyRecoilBastionAction(s, { kind: 'vent' });
      }
      const hold = s.overheatTimer <= 0 && s.heat < 92 && s.enemies.length > 0;
      if (hold !== s.overclockHeld) {
        s = applyRecoilBastionAction(s, { kind: 'set_overclock', held: hold });
      }
    } else if (mode === 'hoard') {
      if (!s.overclockHeld) s = applyRecoilBastionAction(s, { kind: 'set_overclock', held: true });
    } else if (mode === 'ignore') {
      if (s.overclockHeld) s = applyRecoilBastionAction(s, { kind: 'set_overclock', held: false });
    }

    s = applyRecoilBastionAction(s, { kind: 'tick', dt: FIXED_DT });
  }

  const idleAtCapRatio = s.telemetry.ticksTotal > 0 ? s.telemetry.ticksOverheated / s.telemetry.ticksTotal : 0;
  const obs: MechanicRunObservation = {
    seed,
    won: s.runWon === true,
    metric: s.runAlloy + (s.runWon ? 60 : 0) + s.coreHp * 0.5,
    mechanicOutput: s.telemetry.bowlingKills + s.telemetry.ventKills + s.telemetry.slagChainKills,
    totalOutput: Math.max(1, s.telemetry.totalKills),
    mechanicTriggers: s.telemetry.redZoneVents + s.telemetry.slagDetonations + s.telemetry.bowlingCrashes,
    mechanicImpactTriggers: s.telemetry.redZoneVents + s.telemetry.slagDetonations + s.telemetry.bowlingCrashes,
    idleAtCapRatio,
    stateFingerprint: `${s.runWon}:${Math.round(s.coreHp)}:${s.telemetry.slagChainKills}:${s.telemetry.redZoneVents}`,
  };
  return { state: s, obs };
}

/** Simulate a full multi-run incremental campaign (Runs 1..maxRuns) buying cheapest unlocked upgrades each run. */
export function simulateArcCampaign(seed = 101, maxRuns = 8): MultiRunStepSummary[] {
  let meta = createInitialArcMeta();
  const out: MultiRunStepSummary[] = [];
  for (let run = 1; run <= maxRuns; run++) {
    const { state } = simulateArcRun(seed + run * 17, 'normal', meta);
    let post = state;
    const bought: string[] = [];
    // Buy affordable unlocked upgrades prioritizing unlocking new branches first, then cheapest
    let progress = true;
    while (progress) {
      progress = false;
      const candidates = ARC_UPGRADES.filter((u) => {
        if (!isArcUpgradeUnlocked(post.meta, u.id)) return false;
        const lv = post.meta.upgrades[u.id];
        return lv < u.maxLevel && post.meta.crystals >= u.costs[lv]!;
      }).sort((a, b) => {
        const aNew = post.meta.upgrades[a.id] === 0 ? 0 : 1;
        const bNew = post.meta.upgrades[b.id] === 0 ? 0 : 1;
        if (aNew !== bNew) return aNew - bNew;
        return a.costs[post.meta.upgrades[a.id]]! - b.costs[post.meta.upgrades[b.id]]!;
      });
      if (candidates.length > 0) {
        const pick = candidates[0]!;
        post = applyArcRelayAction(post, { kind: 'buy_upgrade', upgradeId: pick.id });
        bought.push(pick.id);
        progress = true;
      }
    }
    const unlockedTotal = ARC_UPGRADES.filter((u) => isArcUpgradeUnlocked(post.meta, u.id)).length;
    out.push({
      run,
      won: post.runWon === true,
      survivedSec: Number(post.time.toFixed(1)),
      waveReached: post.waveIndex,
      earned: post.runCrystals,
      bought,
      unlockedTotal,
    });
    meta = { ...post.meta, runNumber: run + 1 };
  }
  return out;
}

export function simulateRecoilCampaign(seed = 202, maxRuns = 8): MultiRunStepSummary[] {
  let meta = createInitialRecoilMeta();
  const out: MultiRunStepSummary[] = [];
  for (let run = 1; run <= maxRuns; run++) {
    const { state } = simulateRecoilRun(seed + run * 19, 'normal', meta);
    let post = state;
    const bought: string[] = [];
    let progress = true;
    while (progress) {
      progress = false;
      const candidates = RECOIL_UPGRADES.filter((u) => {
        if (!isRecoilUpgradeUnlocked(post.meta, u.id)) return false;
        const lv = post.meta.upgrades[u.id];
        return lv < u.maxLevel && post.meta.alloy >= u.costs[lv]!;
      }).sort((a, b) => {
        const aNew = post.meta.upgrades[a.id] === 0 ? 0 : 1;
        const bNew = post.meta.upgrades[b.id] === 0 ? 0 : 1;
        if (aNew !== bNew) return aNew - bNew;
        return a.costs[post.meta.upgrades[a.id]]! - b.costs[post.meta.upgrades[b.id]]!;
      });
      if (candidates.length > 0) {
        const pick = candidates[0]!;
        post = applyRecoilBastionAction(post, { kind: 'buy_upgrade', upgradeId: pick.id });
        bought.push(pick.id);
        progress = true;
      }
    }
    const unlockedTotal = RECOIL_UPGRADES.filter((u) => isRecoilUpgradeUnlocked(post.meta, u.id)).length;
    out.push({
      run,
      won: post.runWon === true,
      survivedSec: Number(post.time.toFixed(1)),
      waveReached: post.waveIndex,
      earned: post.runAlloy,
      bought,
      unlockedTotal,
    });
    meta = { ...post.meta, runNumber: run + 1 };
  }
  return out;
}

export function buildIncTdExperienceProbe(seeds: readonly number[] = [101, 202, 303, 404]): ExperienceProbeBundle {
  const arcMeta = buildMidgameArcMeta();
  const recMeta = buildMidgameRecoilMeta();

  const arcNormal: MechanicRunObservation[] = [];
  const arcIgnore: MechanicRunObservation[] = [];
  const arcAblation: MechanicRunObservation[] = [];
  const arcSignatures: SignatureMomentObservation[] = [];
  const arcPacingRuns: FeedbackPacingRun[] = [];

  const recNormal: MechanicRunObservation[] = [];
  const recIgnore: MechanicRunObservation[] = [];
  const recHoard: MechanicRunObservation[] = [];
  const recAblation: MechanicRunObservation[] = [];
  const recSignatures: SignatureMomentObservation[] = [];
  const recPacingRuns: FeedbackPacingRun[] = [];

  for (const seed of seeds) {
    // --- Toy A: Arc Relay (midgame breakthrough build vs bypasses) ---
    const aNorm = simulateArcRun(seed, 'normal', arcMeta);
    const aIgn = simulateArcRun(seed, 'ignore', arcMeta);
    const aAbl = simulateArcRun(seed, 'ablation', arcMeta);
    arcNormal.push(aNorm.obs);
    arcIgnore.push(aIgn.obs);
    arcAblation.push(aAbl.obs);

    const aDurationMs = Math.round(aNorm.state.time * 1000);
    arcSignatures.push({
      id: 'arc:capacitor_nova',
      kind: 'payoff',
      seed,
      runDurationMs: aDurationMs,
      attempted: true,
      completed: aNorm.state.telemetry.novaCount > 0,
      firstCompletedAtMs: aNorm.state.telemetry.firstNovaAtMs,
      alteredState: aNorm.state.telemetry.novaKills > 0 || aNorm.state.telemetry.crusherShieldsBroken > 0,
    });
    arcSignatures.push({
      id: 'arc:crusher_telegraph',
      kind: 'threat',
      seed,
      runDurationMs: aDurationMs,
      attempted: aNorm.state.telemetry.crusherSpawned > 0,
      completed: aNorm.state.telemetry.crusherTelegraphsStarted > 0,
      firstCompletedAtMs: aNorm.state.telemetry.firstTelegraphAtMs,
      alteredState: aNorm.state.telemetry.crusherTelegraphsStarted > 0,
    });
    const arcCueAt = aNorm.state.telemetry.firstTelegraphAtMs ?? 9000;
    const arcLeadMs = aNorm.state.telemetry.minTelegraphMs ?? Math.round(CRUSHER_TELEGRAPH_S * 1000);
    arcPacingRuns.push({
      seed,
      won: aNorm.state.runWon === true,
      durationMs: aDurationMs,
      totalSteps: aNorm.state.stepIndex,
      events: aNorm.state.telemetry.events,
      reactionWindows: [
        { id: 'crusher_charge_telegraph', cueAtMs: arcCueAt, judgeAtMs: arcCueAt + arcLeadMs, gazeJump: false },
      ],
    });

    // --- Toy B: Recoil Bastion (midgame breakthrough build vs bypasses) ---
    const rNorm = simulateRecoilRun(seed, 'normal', recMeta);
    const rIgn = simulateRecoilRun(seed, 'ignore', recMeta);
    const rHoard = simulateRecoilRun(seed, 'hoard', recMeta);
    const rAbl = simulateRecoilRun(seed, 'ablation', recMeta);
    recNormal.push(rNorm.obs);
    recIgnore.push(rIgn.obs);
    recHoard.push(rHoard.obs);
    recAblation.push(rAbl.obs);

    const rDurationMs = Math.round(rNorm.state.time * 1000);
    recSignatures.push({
      id: 'recoil:slag_chain_detonation',
      kind: 'payoff',
      seed,
      runDurationMs: rDurationMs,
      attempted: true,
      completed: rNorm.state.telemetry.slagDetonations >= 2,
      firstCompletedAtMs: rNorm.state.telemetry.firstSlagChainAtMs,
      alteredState:
        rNorm.state.telemetry.slagChainKills > 0 ||
        rNorm.state.telemetry.ventKills > 0 ||
        rNorm.state.telemetry.rammerShieldsBroken > 0,
    });
    recSignatures.push({
      id: 'recoil:bowling_chain',
      kind: 'combo',
      seed,
      runDurationMs: rDurationMs,
      attempted: true,
      completed: rNorm.state.telemetry.bowlingCrashes > 0,
      firstCompletedAtMs: rNorm.state.telemetry.firstBowlingAtMs,
      alteredState: rNorm.state.telemetry.bowlingKills > 0 || rNorm.state.telemetry.oreShatters > 0,
    });
    const recLeadMs = rNorm.state.telemetry.minTelegraphMs ?? Math.round(RAMMER_TELEGRAPH_S * 1000);
    const stats = getRecoilStats(recMeta);
    const heatRedZoneLeadMs = Math.round(((100 - RED_ZONE_THRESHOLD) / 5.2) * (stats.overclockInterval * 1000));
    recPacingRuns.push({
      seed,
      won: rNorm.state.runWon === true,
      durationMs: rDurationMs,
      totalSteps: rNorm.state.stepIndex,
      events: rNorm.state.telemetry.events,
      reactionWindows: [
        { id: 'rammer_dash_telegraph', cueAtMs: 8500, judgeAtMs: 8500 + recLeadMs, gazeJump: false },
        { id: 'heat_red_zone_window', cueAtMs: 3000, judgeAtMs: 3000 + heatRedZoneLeadMs, gazeJump: false },
      ],
    });
  }

  return {
    mechanicBypass: [
      {
        mechanicId: 'arc-relay:topology-and-overdrive',
        normal: arcNormal,
        ignore: arcIgnore,
        ablation: arcAblation,
        minContributionShare: 0.25,
      },
      {
        mechanicId: 'recoil-bastion:bowling-and-redzone-vent',
        normal: recNormal,
        ignore: recIgnore,
        myopic: recHoard,
        ablation: recAblation,
        minContributionShare: 0.25,
      },
    ],
    signatureMoments: {
      observations: [...arcSignatures, ...recSignatures],
      minCompletionRate: 0.75,
    },
    feedbackPacing: {
      runs: [...arcPacingRuns, ...recPacingRuns],
      minContinuousLeadMs: 350,
      maxImpactGapMs: 5500,
    },
  };
}

export function createIncTdDevAdapter(): GameAdapter<IncTdState, IncTdAction> {
  return {
    id: 'inc-td',
    title: '增量塔防 Phase 1 双原型（电弧熔炉 / 陨铁重炮）',
    gameVersion: '0.1.1-phase1-curve',
    contentVersion: 'phase1-progressive-tree',
    modes: ['headless'],
    defaultScenario: 'arc-relay',
    scenarios: [
      {
        id: 'arc-relay',
        description: '切片 A：电弧熔炉（递归导能链 × 3层渐进科技树）',
        origin: 'gameplay',
        defaultSeed: 101,
        createInitialState: (seed) => ({ toy: 'arc-relay', arc: createArcRelayState(seed) }),
      },
      {
        id: 'recoil-bastion',
        description: '切片 B：陨铁重炮（物理撞击保龄球 × 过热泄压 × 3层渐进科技树）',
        origin: 'gameplay',
        defaultSeed: 202,
        createInitialState: (seed) => ({ toy: 'recoil-bastion', recoil: createRecoilBastionState(seed) }),
      },
    ],
    actions: [
      { kind: 'arc', description: 'Dispatch Arc Relay action', example: { kind: 'arc', action: { kind: 'tick' } } },
      { kind: 'recoil', description: 'Dispatch Recoil Bastion action', example: { kind: 'recoil', action: { kind: 'tick' } } },
    ],
    parameters: { version: '1', parameters: [] },
    policies: [],
    metrics: [],
    applyAction: (state, action) => {
      if (state.toy === 'arc-relay' && action.kind === 'arc') {
        return { state: { toy: 'arc-relay', arc: applyArcRelayAction(state.arc, action.action) }, events: [] };
      }
      if (state.toy === 'recoil-bastion' && action.kind === 'recoil') {
        return { state: { toy: 'recoil-bastion', recoil: applyRecoilBastionAction(state.recoil, action.action) }, events: [] };
      }
      return { state, events: [] };
    },
    summarizeState: (state) => {
      if (state.toy === 'arc-relay') {
        return {
          toy: state.toy,
          phase: state.arc.phase,
          time: Number(state.arc.time.toFixed(2)),
          coreHp: Math.round(state.arc.coreHp),
          runCrystals: state.arc.runCrystals,
          kills: state.arc.telemetry.totalKills,
          relayKills: state.arc.telemetry.relayKills,
          novaCount: state.arc.telemetry.novaCount,
        };
      }
      return {
        toy: state.toy,
        phase: state.recoil.phase,
        time: Number(state.recoil.time.toFixed(2)),
        coreHp: Math.round(state.recoil.coreHp),
        runAlloy: state.recoil.runAlloy,
        kills: state.recoil.telemetry.totalKills,
        slagChainKills: state.recoil.telemetry.slagChainKills,
        maxSingleVentChain: state.recoil.telemetry.maxSingleVentChain,
        redZoneVents: state.recoil.telemetry.redZoneVents,
      };
    },
    extractCheckpoint: (state) =>
      state.toy === 'arc-relay'
        ? { toy: state.toy, step: state.arc.stepIndex, hp: Math.round(state.arc.coreHp), crystals: state.arc.runCrystals }
        : { toy: state.toy, step: state.recoil.stepIndex, hp: Math.round(state.recoil.coreHp), alloy: state.recoil.runAlloy },
    runExperienceProbe: (seeds) => buildIncTdExperienceProbe(seeds?.length ? seeds : [101, 202, 303, 404]),
  };
}
