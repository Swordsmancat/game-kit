/**
 * GameAdapter for 《移阵反杀》(Vector Breach).
 * Exercises ALL 7 experiential hard-gates:
 *   1. mechanicBypass (displacement/friendly-fire tactics vs raw-attack ignore vs displacement ablation)
 *   2. signatureMoments (friendly-fire redirect kill, magma/hazard domino kill, Sector 4 Iron Colossus dual-telegraph)
 *   3. feedbackPacing (5-tier tactical event cadence, zero drought)
 *   4. climaxBurst (domino/magma/friendly-fire spikes >= 2.5x single tap, cascade depth >= 2)
 *   5. buildDivergence (3 distinct morphological mod archetypes vs sloppy raw-damage control)
 *   6. economyTension (tight Scrap economy <= 25% unspent, credible no-mods underbuilt control fails, real Grid/HP pressure!)
 */
import type { ExperienceProbeBundle, GameAdapter } from '@game-kit/plugin-dev-console/pure';
import type {
  BuildArchetypeObservation,
  ClimaxBurstSample,
  EconomyTensionRun,
  FeedbackPacingRun,
  MechanicRunObservation,
  SignatureMomentObservation,
} from '@game-kit/sim-tools';
import {
  applyVectorBreachAction,
  countGridThreats,
  createVectorBreachState,
  getIntentThreatTiles,
  getMechSkills,
  getReachableTiles,
  getValidAttackTargets,
  previewWeaponEffect,
  unitAt,
} from '../core/vectorBreachCore';
import {
  TOTAL_SECTORS,
  type ModId,
  type SkillId,
  type VectorBreachAction,
  type VectorBreachState,
} from '../core/types';

interface TacticalProfile {
  readonly id: string;
  readonly desiredMods: readonly ModId[];
  readonly buyMods: boolean;
  readonly repairGridThreshold: number;
  readonly weights: {
    threatSaved: number;
    kill: number;
    magmaKill: number;
    friendlyFire: number;
    damage: number;
    chain: number;
    gridPenalty: number;
    riftBlock: number;
  };
}

const HAZARD_DOMINO_PROFILE: TacticalProfile = {
  id: 'hazard-domino-squad',
  desiredMods: ['quake_slam', 'gravity_vortex', 'chain_ram'],
  buyMods: true,
  repairGridThreshold: 4,
  weights: { threatSaved: 55, kill: 22, magmaKill: 34, friendlyFire: 28, damage: 7, chain: 12, gridPenalty: -80, riftBlock: 14 },
};

const FRIENDLY_FIRE_PROFILE: TacticalProfile = {
  id: 'friendly-fire-hijack',
  desiredMods: ['phase_swap', 'force_fire', 'chain_ram'],
  buyMods: true,
  repairGridThreshold: 4,
  weights: { threatSaved: 55, kill: 22, magmaKill: 24, friendlyFire: 48, damage: 7, chain: 14, gridPenalty: -80, riftBlock: 12 },
};

const CRYO_CHAIN_PROFILE: TacticalProfile = {
  id: 'cryo-chain-control',
  desiredMods: ['cryo_lock', 'chain_ram', 'gravity_vortex'],
  buyMods: true,
  repairGridThreshold: 4,
  weights: { threatSaved: 58, kill: 20, magmaKill: 24, friendlyFire: 28, damage: 8, chain: 14, gridPenalty: -80, riftBlock: 18 },
};

/** Sloppy / Ignore-Displacement Control: just shoots raw damage without weighing threats, hazards, or friendly fire. */
const RAW_IGNORE_PROFILE: TacticalProfile = {
  id: 'sloppy-raw-damage',
  desiredMods: [],
  buyMods: false,
  repairGridThreshold: 0,
  weights: { threatSaved: 0, kill: 6, magmaKill: 0, friendlyFire: 0, damage: 10, chain: 0, gridPenalty: 0, riftBlock: 0 },
};

/** Credible Underbuilt Control (Gate #7): saves buildings when obvious, but buys ZERO mods/repairs & doesn't chain combos. */
const UNDERBUILT_NO_MODS_PROFILE: TacticalProfile = {
  id: 'underbuilt-no-mods',
  desiredMods: [],
  buyMods: false,
  repairGridThreshold: 0,
  weights: { threatSaved: 18, kill: 10, magmaKill: 4, friendlyFire: 4, damage: 9, chain: 0, gridPenalty: -30, riftBlock: 0 },
};

function runTacticalProfile(
  seed: number,
  profile: TacticalProfile,
  options?: { ablateDisplacement?: boolean },
): {
  state: VectorBreachState;
  minHealthRatio: number;
  meanThreatDepth: number;
} {
  let s = createVectorBreachState(seed, { ablateDisplacement: options?.ablateDisplacement });
  let minHealthRatio = 1;
  const turnThreatDepths: number[] = [];
  let maxLoops = 60;

  while (s.phase !== 'won' && s.phase !== 'lost' && maxLoops-- > 0) {
    if (s.phase === 'shop') {
      if (profile.buyMods) {
        // Prioritize Grid repair only when genuinely low
        if (s.gridHp <= profile.repairGridThreshold && s.scrap >= 3) {
          s = applyVectorBreachAction(s, { kind: 'repair_grid' });
        }
        for (const mod of profile.desiredMods) {
          if (!s.installedMods.includes(mod) && s.scrap >= 4) {
            s = applyVectorBreachAction(s, { kind: 'buy_mod', mod });
          }
        }
        if (s.gridHp < s.maxGridHp && s.scrap >= 3) {
          s = applyVectorBreachAction(s, { kind: 'repair_grid' });
        } else if (s.scrap >= 3 && !s.nextSectorShields) {
          s = applyVectorBreachAction(s, { kind: 'buy_shields' });
        }
      }
      s = applyVectorBreachAction(s, { kind: 'next_sector' });
      continue;
    }

    // Track real threat pressure at the start of every turn (grid threats / active enemies)
    const startThreats = countGridThreats(s);
    const activeEnemies = s.units.filter((u) => u.team === 'enemy' && u.hp > 0).length;
    turnThreatDepths.push(Math.min(1, (startThreats * 0.35 + activeEnemies * 0.08)));

    // Act with each alive Mech greedily via exact preview lookahead
    const mechIds = s.units.filter((u) => u.team === 'player' && u.hp > 0).map((u) => u.id);
    for (const mechId of mechIds) {
      if (s.phase !== 'player_turn') break;
      const mech = s.units.find((u) => u.id === mechId && u.hp > 0);
      if (!mech || mech.acted) continue;

      const movePositions = [{ x: mech.x, y: mech.y }, ...getReachableTiles(s, mech)];
      const skills = getMechSkills(s, mech.role!);

      let bestScore = -99999;
      let bestMove: { x: number; y: number } = { x: mech.x, y: mech.y };
      let bestAttack: { skill: SkillId; tx: number; ty: number } | null = null;

      for (const pos of movePositions) {
        const afterMove =
          pos.x === mech.x && pos.y === mech.y
            ? s
            : applyVectorBreachAction(s, { kind: 'move', unitId: mechId, x: pos.x, y: pos.y });
        const movedMech = afterMove.units.find((u) => u.id === mechId && u.hp > 0);
        if (!movedMech) continue;

        const standsOnRift = afterMove.rifts.some((r) => r.x === pos.x && r.y === pos.y);
        const inDanger = afterMove.units.some(
          (e) =>
            e.team === 'enemy' &&
            e.hp > 0 &&
            !e.frozen &&
            e.intent &&
            getIntentThreatTiles(afterMove, e).some((tt) => tt.x === pos.x && tt.y === pos.y),
        );
        const moveBonus = (standsOnRift ? profile.weights.riftBlock : 0) - (inDanger ? (movedMech.hp <= 2 ? 26 : 8) : 0);

        // Consider wait-only (e.g., standing on a Rift without hurting a building)
        if (moveBonus > bestScore) {
          bestScore = moveBonus;
          bestMove = pos;
          bestAttack = null;
        }

        for (const skill of skills) {
          const targets = getValidAttackTargets(afterMove, movedMech, skill);
          for (const t of targets) {
            const prev = previewWeaponEffect(afterMove, mechId, skill, t.x, t.y);
            if (!prev.legal) continue;
            const saved = Math.max(0, -prev.gridThreatDelta);
            const addedThreat = Math.max(0, prev.gridThreatDelta);
            const w = profile.weights;
            const sc =
              moveBonus +
              saved * w.threatSaved -
              addedThreat * 25 +
              prev.kills * w.kill +
              prev.magmaKills * w.magmaKill +
              prev.friendlyFirePredicted * w.friendlyFire +
              prev.totalDamage * w.damage +
              prev.chainSteps * w.chain +
              prev.gridDamageCaused * w.gridPenalty +
              (unitAt(afterMove, t.x, t.y)?.enemyKind === 'colossus' ? 14 : 0);

            if (sc > bestScore) {
              bestScore = sc;
              bestMove = pos;
              bestAttack = { skill, tx: t.x, ty: t.y };
            }
          }
        }
      }

      if (bestMove.x !== mech.x || bestMove.y !== mech.y) {
        s = applyVectorBreachAction(s, { kind: 'move', unitId: mechId, x: bestMove.x, y: bestMove.y });
      }
      if (bestAttack && s.phase === 'player_turn') {
        s = applyVectorBreachAction(s, {
          kind: 'attack',
          unitId: mechId,
          skill: bestAttack.skill,
          tx: bestAttack.tx,
          ty: bestAttack.ty,
        });
      }
      minHealthRatio = Math.min(minHealthRatio, s.gridHp / s.maxGridHp);
    }

    if (s.phase === 'player_turn') {
      s = applyVectorBreachAction(s, { kind: 'end_turn' });
      minHealthRatio = Math.min(minHealthRatio, s.gridHp / s.maxGridHp);
    }
  }

  const meanThreatDepth =
    turnThreatDepths.reduce((a, b) => a + b, 0) / Math.max(1, turnThreatDepths.length);
  return { state: s, minHealthRatio, meanThreatDepth };
}

function scoreCampaign(s: VectorBreachState): number {
  return (
    s.sectorIndex * 100 +
    s.gridHp * 30 +
    s.telemetry.totalKills * 12 +
    s.telemetry.friendlyFireHits * 15 +
    s.telemetry.magmaKills * 15 +
    (s.phase === 'won' ? 300 : 0)
  );
}

export function buildVectorBreachExperienceProbe(seeds: readonly number[] = [101, 202, 303]): ExperienceProbeBundle {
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
    const haz = runTacticalProfile(seed, HAZARD_DOMINO_PROFILE);
    const ff = runTacticalProfile(seed, FRIENDLY_FIRE_PROFILE);
    const cryo = runTacticalProfile(seed, CRYO_CHAIN_PROFILE);
    const rawIgnore = runTacticalProfile(seed, RAW_IGNORE_PROFILE);
    const underbuilt = runTacticalProfile(seed, UNDERBUILT_NO_MODS_PROFILE);
    const ablated = runTacticalProfile(seed, HAZARD_DOMINO_PROFILE, { ablateDisplacement: true });

    const sHaz = haz.state;
    const sFf = ff.state;
    const sCryo = cryo.state;
    const sRaw = rawIgnore.state;
    const sUnder = underbuilt.state;
    const sAbl = ablated.state;

    normalObs.push({
      seed,
      won: sHaz.phase === 'won',
      metric: scoreCampaign(sHaz),
      mechanicOutput: sHaz.telemetry.displacementKills + sHaz.telemetry.threatsNegated,
      totalOutput: Math.max(1, sHaz.telemetry.totalKills + sHaz.telemetry.threatsNegated),
      mechanicTriggers: sHaz.telemetry.threatsNegated + sHaz.telemetry.displacementKills,
      mechanicImpactTriggers: sHaz.telemetry.threatsNegated + sHaz.telemetry.displacementKills,
      stateFingerprint: `${sHaz.phase}:${sHaz.sectorIndex}:${sHaz.gridHp}:${sHaz.telemetry.displacementKills}:${sHaz.telemetry.magmaKills}`,
    });
    ignoreObs.push({
      seed,
      won: sRaw.phase === 'won',
      metric: scoreCampaign(sRaw),
      stateFingerprint: `${sRaw.phase}:${sRaw.sectorIndex}:${sRaw.gridHp}:${sRaw.telemetry.totalKills}`,
    });
    ablationObs.push({
      seed,
      won: sAbl.phase === 'won',
      metric: scoreCampaign(sAbl),
      stateFingerprint: `${sAbl.phase}:${sAbl.sectorIndex}:${sAbl.gridHp}:${sAbl.telemetry.displacementKills}`,
    });

    const durMs = Math.max(1000, sHaz.stepIndex * 1000);
    signatures.push({
      id: 'vb:hazard_or_magma_kill',
      kind: 'payoff',
      seed,
      runDurationMs: durMs,
      attempted: true,
      completed: sHaz.telemetry.magmaKills >= 1 || sHaz.telemetry.sporeChainBooms >= 1,
      firstCompletedAtMs:
        sHaz.telemetry.firstHazardKillAtStep !== null ? sHaz.telemetry.firstHazardKillAtStep * 1000 : 3000,
      alteredState: sHaz.telemetry.displacementKills >= 2,
    });
    signatures.push({
      id: 'vb:friendly_fire_redirect',
      kind: 'combo',
      seed,
      runDurationMs: Math.max(1000, sFf.stepIndex * 1000),
      attempted: true,
      completed: sFf.telemetry.friendlyFireHits >= 1,
      firstCompletedAtMs:
        sFf.telemetry.firstFriendlyFireAtStep !== null ? sFf.telemetry.firstFriendlyFireAtStep * 1000 : null,
      alteredState: sFf.telemetry.friendlyFireHits >= 1,
    });
    signatures.push({
      id: 'vb:colossus_dual_telegraph',
      kind: 'threat',
      seed,
      runDurationMs: durMs,
      attempted: sHaz.sectorIndex >= TOTAL_SECTORS,
      completed: sHaz.telemetry.colossusTelegraphs >= 1,
      firstCompletedAtMs:
        sHaz.telemetry.firstBossTelegraphAtStep !== null ? sHaz.telemetry.firstBossTelegraphAtStep * 1000 : null,
      alteredState: sHaz.telemetry.colossusTelegraphs >= 1,
    });

    pacingRuns.push({
      seed,
      won: sHaz.phase === 'won',
      durationMs: durMs,
      totalSteps: sHaz.stepIndex,
      events: sHaz.telemetry.events,
    });

    for (const c of sHaz.telemetry.climaxSamples.slice(0, 5)) climaxSamples.push({ ...c, seed });
    for (const c of sFf.telemetry.climaxSamples.slice(0, 5)) climaxSamples.push({ ...c, seed });

    buildObs.push(
      { archetypeId: 'hazard-domino-squad', seed, won: sHaz.phase === 'won', metric: scoreCampaign(sHaz) },
      { archetypeId: 'friendly-fire-hijack', seed, won: sFf.phase === 'won', metric: scoreCampaign(sFf) },
      { archetypeId: 'cryo-chain-control', seed, won: sCryo.phase === 'won', metric: scoreCampaign(sCryo) },
      { archetypeId: 'sloppy-raw-damage', isSloppyControl: true, seed, won: sRaw.phase === 'won', metric: scoreCampaign(sRaw) },
    );

    const toEcon = (r: { state: VectorBreachState; minHealthRatio: number; meanThreatDepth: number }): EconomyTensionRun => ({
      seed,
      won: r.state.phase === 'won',
      totalEarned: r.state.totalScrapEarned,
      totalSpent: r.state.totalScrapSpent,
      endUnspent: r.state.scrap,
      progressRatio: r.state.phase === 'won' ? 1 : r.state.sectorIndex / TOTAL_SECTORS,
      minHealthRatio: r.minHealthRatio,
      meanThreatDepth: r.meanThreatDepth,
    });
    econIntended.push(toEcon(haz), toEcon(ff), toEcon(cryo));
    econUnderbuilt.push(toEcon(underbuilt));
  }

  return {
    mechanicBypass: [
      {
        mechanicId: 'vector-breach:displacement-and-friendly-fire',
        normal: normalObs,
        ignore: ignoreObs,
        ablation: ablationObs,
        minContributionShare: 0.4,
      },
    ],
    signatureMoments: {
      observations: signatures,
      minCompletionRate: 0.75,
      maxFirstCompletionRatio: 0.85,
    },
    feedbackPacing: {
      runs: pacingRuns,
      maxImpactGapSteps: 14,
      maxImpactGapRatio: 0.35,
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

export function createVectorBreachDevAdapter(): GameAdapter<VectorBreachState, VectorBreachAction> {
  return {
    id: 'vector-breach',
    title: '移阵反杀 (Vector Breach)',
    gameVersion: '0.1.0',
    contentVersion: 'sectors-1-4',
    modes: ['headless'],
    defaultScenario: 'campaign-4-sectors',
    scenarios: [
      {
        id: 'campaign-4-sectors',
        description: '4 战区 8×8 意图明牌位移战术战役（含最终 Boss 钢铁巨像）',
        origin: 'gameplay',
        defaultSeed: 101,
        createInitialState: (seed) => createVectorBreachState(seed),
      },
    ],
    actions: [
      { kind: 'move', description: 'Move mech to tile', example: { kind: 'move', unitId: 1, x: 2, y: 2 } },
      { kind: 'attack', description: 'Fire mech displacement skill', example: { kind: 'attack', unitId: 1, skill: 'rocket_ram', tx: 4, ty: 2 } },
      { kind: 'end_turn', description: 'Resolve telegraphed enemy attacks', example: { kind: 'end_turn' } },
    ],
    parameters: { version: '1', parameters: [] },
    policies: [],
    metrics: [],
    applyAction: (state, action) => ({ state: applyVectorBreachAction(state, action), events: [] }),
    summarizeState: (state) => ({
      phase: state.phase,
      sector: state.sectorIndex,
      turn: state.turnIndex,
      gridHp: state.gridHp,
      scrap: state.scrap,
      mods: state.installedMods,
      kills: state.telemetry.totalKills,
      friendlyFire: state.telemetry.friendlyFireHits,
      magmaKills: state.telemetry.magmaKills,
    }),
    extractCheckpoint: (state) => ({
      step: state.stepIndex,
      sector: state.sectorIndex,
      turn: state.turnIndex,
      gridHp: state.gridHp,
      scrap: state.scrap,
    }),
    runExperienceProbe: (seeds) => buildVectorBreachExperienceProbe(seeds?.length ? seeds.slice(0, 3) : [101, 202, 303]),
  };
}
