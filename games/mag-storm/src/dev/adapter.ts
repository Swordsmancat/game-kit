import type {
  AvailableActionEntry,
  AvailableActionsReport,
  BlockedActionEntry,
  GameAdapter,
  PolicyDefinition,
} from '@game-kit/plugin-dev-console/pure';
import type { ParameterSchema } from '@game-kit/plugin-tuning/pure';
import { createHumanizedPolicy } from '@game-kit/sim-tools';
import {
  STORM_NODE_IDS,
  STORM_SKILL_SPECS,
  applyMagStormAction,
  createInitialMagStormState,
  findMagStormStateIssues,
  getSkillCost,
  isSkillUnlocked,
  listAvailableMagStormActions,
  resampleMagStormHidden,
  validateMagStormState,
} from '../core/magStormState';
import {
  ARENA_H,
  ARENA_W,
  isBossNodeKind,
  type MagStormAction,
  type MagStormDomainEvent,
  type MagStormState,
  type SectorId,
  type StormNodeId,
} from '../core/types';

export interface MagStormCheckpoint {
  readonly phase: MagStormState['phase'];
  readonly activeSector: SectorId;
  readonly unlockedSector: SectorId;
  readonly runNumber: number;
  readonly bits: number;
  readonly lifetimeBits: number;
  readonly totalDestroyed: number;
  readonly bossDefeated: boolean;
}

export const MAGSTORM_PARAMETER_SCHEMA: ParameterSchema = {
  version: '0.2.0',
  parameters: [],
};

function isStormNodeId(v: unknown): v is StormNodeId {
  return typeof v === 'string' && (STORM_NODE_IDS as readonly string[]).includes(v);
}

function pickBestRunStep(state: MagStormState): MagStormAction {
  if (state.skills.overdrive_core >= 1 && state.overdriveCharge >= 100 && state.overdriveLeft <= 0) {
    return { kind: 'trigger_overdrive' };
  }
  const boss = state.nodes.find((n) => isBossNodeKind(n.kind));
  if (boss) return { kind: 'step', dt: 1.5, cursorX: boss.x, cursorY: boss.y };
  if (state.nodes.length === 0) {
    return { kind: 'step', dt: 1.5, cursorX: ARENA_W / 2, cursorY: ARENA_H / 2 };
  }
  let best = state.nodes[0]!;
  let bestScore = -1;
  for (const n of state.nodes) {
    let score =
      n.kind === 'fusion'
        ? 7
        : n.kind === 'volt'
          ? 6
          : n.kind === 'gold' || n.kind === 'shield' || n.kind === 'brood'
            ? 4
            : 1;
    for (const o of state.nodes) {
      if ((o.x - n.x) ** 2 + (o.y - n.y) ** 2 <= 95 * 95) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = n;
    }
  }
  return { kind: 'step', dt: 1.5, cursorX: best.x, cursorY: best.y };
}

const NODE_PRIORITY: Readonly<Record<StormNodeId, number>> = {
  boss_s1: 2200,
  boss_s2: 2200,
  boss_s3: 2200,
  boss_s4: 2400,
  beam_dmg: 960,
  multi_beam: 930,
  armor_pierce: 920,
  overdrive_core: 910,
  shield_breaker: 905,
  chain_arc: 900,
  twin_cannon: 895,
  auto_drone: 880,
  drone_focus: 870,
  ring_size: 860,
  gold_nodes: 850,
  bit_value: 845,
  crit_nova: 840,
  magnet_pull: 830,
  combo_amp: 825,
  fusion_resonance: 820,
  sector_dividend: 815,
  spawn_rate: 810,
  run_time: 800,
  arc_bounce: 790,
  thermal_burn: 785,
  ram_drone: 780,
  fleet_overclock: 775,
  vacuum_well: 770,
  auto_overdrive: 760,
  arc_time: 750,
};

function evaluateAction(state: MagStormState, action: MagStormAction): number {
  if (state.phase === 'run') {
    if (action.kind === 'trigger_overdrive') return 900;
    if (action.kind === 'end_run_early') return -500;
    return 500;
  }
  if (action.kind === 'select_sector') {
    return action.sector === state.unlockedSector ? 1500 : -200;
  }
  if (action.kind === 'buy') {
    return NODE_PRIORITY[action.nodeId] - state.skills[action.nodeId] * 45;
  }
  if (action.kind === 'start_run') return 200;
  return -500;
}

export const heuristicPolicy: PolicyDefinition<MagStormState, MagStormAction> = {
  id: 'heuristic-bot',
  description:
    'Sweeps high-value ore clusters, triggers Overdrive on full charge, advances sectors, and unlocks the 30-node skill tree.',
  decideAction: (state) => {
    if (state.phase === 'won') return null;
    if (state.phase === 'run') return pickBestRunStep(state);
    const legal = listAvailableMagStormActions(state).filter((a) => a.kind !== 'restart');
    if (legal.length === 0) return null;
    let best = legal[0]!;
    let bestScore = -Infinity;
    for (const a of legal) {
      const sc = evaluateAction(state, a);
      if (sc > bestScore) {
        bestScore = sc;
        best = a;
      }
    }
    return best;
  },
};

function buildAvailableReport(state: MagStormState): AvailableActionsReport {
  const legal = listAvailableMagStormActions(state);
  const availableActions: AvailableActionEntry[] = legal.map((action) => ({
    kind: action.kind,
    description:
      action.kind === 'buy'
        ? `buy ${action.nodeId}`
        : action.kind === 'select_sector'
          ? `select_sector ${action.sector}`
          : action.kind,
    action,
  }));
  const blockedActions: BlockedActionEntry[] = [];
  if (state.phase === 'tree') {
    for (const id of STORM_NODE_IDS) {
      const lv = state.skills[id];
      const cost = getSkillCost(id, lv);
      if (lv < STORM_SKILL_SPECS[id].maxLevel && (!isSkillUnlocked(state.skills, id) || state.bits < cost)) {
        blockedActions.push({
          kind: 'buy',
          action: { kind: 'buy', nodeId: id },
          reason: !isSkillUnlocked(state.skills, id) ? 'locked' : `bits ${state.bits} < ${cost}`,
        });
      }
    }
  }
  return { availableActions, blockedActions };
}

export function createMagStormDevAdapter(): GameAdapter<
  MagStormState,
  MagStormAction,
  MagStormDomainEvent,
  MagStormCheckpoint
> {
  return {
    id: 'mag-storm',
    title: '磁暴扫荡 (MagStorm)',
    gameVersion: '0.3.0',
    contentVersion: '0.3.0',
    modes: ['headless', 'replay'],
    defaultScenario: 'storm-standard',
    scenarios: [
      {
        id: 'storm-standard',
        description: '4大矿区 + 30节点工业技能树 + 磁暴过载 + 4位机制型Boss 实时增量采矿',
        origin: 'gameplay',
        defaultSeed: 101,
        createInitialState: (seed) => createInitialMagStormState(seed),
      },
    ],
    actions: [
      { kind: 'start_run', description: 'Start a real-time clearing run', example: { kind: 'start_run' } },
      {
        kind: 'step',
        description: 'Advance real-time arena by dt seconds with cursor at (cursorX, cursorY)',
        example: { kind: 'step', dt: 1.5, cursorX: 400, cursorY: 250 },
      },
      {
        kind: 'trigger_overdrive',
        description: 'Trigger MagStorm Overdrive when charge reaches 100',
        example: { kind: 'trigger_overdrive' },
      },
      {
        kind: 'select_sector',
        description: 'Switch active mining sector (1..unlockedSector)',
        example: { kind: 'select_sector', sector: 2 },
      },
      {
        kind: 'buy',
        description: 'Purchase an unlocked skill tree node',
        example: { kind: 'buy', nodeId: 'beam_dmg' },
        validate: (a) => (isStormNodeId(a.nodeId) ? null : 'invalid nodeId'),
      },
      { kind: 'end_run_early', description: 'Return to skill tree keeping collected bits', example: { kind: 'end_run_early' } },
      { kind: 'restart', description: 'Restart game', example: { kind: 'restart', seed: 101 } },
    ],
    parameters: MAGSTORM_PARAMETER_SCHEMA,
    policies: [
      {
        id: 'naive-bot',
        description: 'Parks cursor at corner without chasing clusters and never buys skill tree upgrades.',
        decideAction: (state) => {
          if (state.phase === 'won') return null;
          if (state.phase === 'run') return { kind: 'step', dt: 2.0, cursorX: 80, cursorY: 80 };
          return { kind: 'start_run' };
        },
      },
      {
        id: 'random-bot',
        description: 'Uniform random selection from legal non-restart actions.',
        decideAction: (state, _step, rng) => {
          if (state.phase === 'won') return null;
          const legal = listAvailableMagStormActions(state).filter((a) => a.kind !== 'restart');
          return legal.length > 0 ? rng.pick(legal) : null;
        },
      },
      {
        ...createHumanizedPolicy(heuristicPolicy, {
          id: 'softmax-human',
          softmaxTemperature: 140,
          evalNoiseStdDev: 40,
          scoreActions: (state) =>
            listAvailableMagStormActions(state)
              .filter((a) => a.kind !== 'restart')
              .map((action) => ({ action, score: evaluateAction(state, action) })),
        }),
        description: 'Noisy human-like player sweeping clusters, triggering overdrive, and unlocking the 30-node tree.',
      },
      heuristicPolicy,
    ],
    metrics: [
      {
        id: 'finalScore',
        description: 'Lifetime bits collected',
        unit: 'bits',
        higherIsBetter: true,
        requireCompleted: false,
        extract: (s) => s.lifetimeBits,
      },
      {
        id: 'won',
        description: '1 if Final Core Reactor defeated',
        unit: 'ratio',
        higherIsBetter: true,
        requireCompleted: false,
        extract: (s) => (s.bossDefeated ? 1 : 0),
      },
      {
        id: 'unlockedSector',
        description: 'Highest mining sector unlocked (1..4)',
        unit: 'sector',
        higherIsBetter: true,
        requireCompleted: false,
        extract: (s) => s.unlockedSector,
      },
      {
        id: 'totalDestroyed',
        description: 'Total ore clusters shattered',
        unit: 'nodes',
        higherIsBetter: true,
        requireCompleted: false,
        extract: (s) => s.totalDestroyed,
      },
    ],
    applyAction: (state, action) => applyMagStormAction(state, action),
    summarizeState: (s) => ({
      phase: s.phase,
      activeSector: s.activeSector,
      unlockedSector: s.unlockedSector,
      runNumber: s.runNumber,
      bits: s.bits,
      lifetimeBits: s.lifetimeBits,
      totalDestroyed: s.totalDestroyed,
      bossDefeated: s.bossDefeated,
    }),
    extractCheckpoint: (s) => ({
      phase: s.phase,
      activeSector: s.activeSector,
      unlockedSector: s.unlockedSector,
      runNumber: s.runNumber,
      bits: s.bits,
      lifetimeBits: s.lifetimeBits,
      totalDestroyed: s.totalDestroyed,
      bossDefeated: s.bossDefeated,
    }),
    isTerminal: (s) => s.phase === 'won' || s.runNumber >= 5,
    actionBoundary: (a) => (a.kind === 'restart' ? 'nextRun' : 'nextAction'),
    validateState: validateMagStormState,
    resampleHidden: resampleMagStormHidden,
    listAvailableActions: buildAvailableReport,
    detectAnomaly: (s) => {
      const issues = findMagStormStateIssues(s);
      return issues.length > 0 ? issues.join('; ') : null;
    },
    extractPacing: (state, stepIndex, history) => {
      const maxT = Math.max(0.1, state.maxTime);
      const pressure = state.phase === 'run' ? Math.max(0, Math.min(1, 1 - state.timeLeft / maxT)) : 0;
      const prevBits = stepIndex > 0 ? (history[stepIndex - 1]?.lifetimeBits ?? state.lifetimeBits) : 0;
      const stepGain = Math.max(0, state.lifetimeBits - prevBits);
      const synergyTriggered =
        state.overdriveLeft > 0 ||
        state.zaps.length > 0 ||
        (state.skills.chain_arc >= 1 && state.skills.multi_beam >= 1) ||
        (state.skills.auto_drone >= 1 && state.skills.drone_focus >= 1);
      return {
        pressure,
        output: state.lifetimeBits,
        synergyTriggered,
        burstValue: stepGain,
        droughtMiss: state.phase === 'run' && stepGain === 0 && stepIndex > 0,
      };
    },
    extractBuildTags: (finalState) => {
      const tags: string[] = [`sector:${finalState.unlockedSector}`];
      for (const id of STORM_NODE_IDS) {
        if (finalState.skills[id] > 0) tags.push(id);
      }
      return tags;
    },
    classifyArchetype: (finalState) => {
      const totals = { beam: 0, storm: 0, fleet: 0, sector: 0 };
      for (const id of STORM_NODE_IDS) {
        totals[STORM_SKILL_SPECS[id].branch] += finalState.skills[id];
      }
      const top = (['beam', 'storm', 'fleet'] as const).reduce((a, b) => (totals[b] > totals[a] ? b : a));
      return totals[top] > 0 ? top : 'unspecialized';
    },
    isWin: (finalState) => finalState.bossDefeated || finalState.unlockedSector >= 2,
    previewAction: (state, action) => {
      const next = applyMagStormAction(state, action).state;
      if (next === state) {
        return { legal: false, reason: 'Action not currently available', deltas: [] };
      }
      const deltas = [];
      if (next.bits !== state.bits) {
        deltas.push({ targetId: 'mag-storm', field: 'bits', before: state.bits, after: next.bits });
      }
      if (action.kind === 'buy') {
        const prevLv = state.skills[action.nodeId];
        const nextLv = next.skills[action.nodeId];
        if (nextLv !== prevLv) {
          deltas.push({
            targetId: action.nodeId,
            field: 'level',
            before: prevLv,
            after: nextLv,
            tag: STORM_SKILL_SPECS[action.nodeId].tier === 'boss' ? ('risk' as const) : ('synergy' as const),
          });
        }
      }
      return { legal: true, deltas };
    },
  };
}
