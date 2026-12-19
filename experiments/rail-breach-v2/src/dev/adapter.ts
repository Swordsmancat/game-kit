import type {
  AvailableActionEntry,
  AvailableActionsReport,
  GameAdapter,
  PolicyDefinition,
} from '@game-kit/plugin-dev-console/pure';
import type { ParameterSchema } from '@game-kit/plugin-tuning/pure';
import { createHumanizedPolicy } from '@game-kit/sim-tools';
import {
  applyRailBreachV2Action,
  createClimaxReproStateV2,
  createInitialRailBreachV2State,
  findRailBreachV2Issues,
  heatMultiplier,
  listAvailableRailBreachV2Actions,
  predictEndTurnHullLoss,
  previewRailBreachV2Action,
  validateRailBreachV2State,
} from '../core/railBreachV2';
import type {
  RailBreachV2Action,
  RailBreachV2Event,
  RailBreachV2State,
} from '../core/types';

export interface RailBreachV2Checkpoint {
  readonly phase: RailBreachV2State['phase'];
  readonly wave: number;
  readonly turn: number;
  readonly hull: number;
  readonly overheat: number;
  readonly score: number;
  readonly totalKills: number;
  readonly autoVentCount: number;
}

const PARAM_SCHEMA: ParameterSchema = { version: '0.1.0', parameters: [] };

function evaluateV2Action(state: RailBreachV2State, action: RailBreachV2Action): number {
  if (action.kind === 'restart') return -9999;
  const p = previewRailBreachV2Action(state, action);
  if (!p.legal) return -5000;
  if (action.kind === 'strike') {
    let score = p.killedIds.length * 180 + (p.autoVentTriggered ? 260 : 0) + p.hullDelta * 120;
    if (p.predictedEndTurnHullLoss >= state.hull && !p.autoVentTriggered) score -= 90;
    return score + 50;
  }
  if (action.kind === 'dash') {
    const curLoss = predictEndTurnHullLoss(state);
    const nextLoss = p.predictedEndTurnHullLoss;
    return (curLoss - nextLoss) * 70 - state.overheat * 18;
  }
  if (action.kind === 'vent') {
    return state.overheat >= 2 ? 90 + p.hullDelta * 120 : -40 + p.hullDelta * 120;
  }
  return p.hullDelta * 130 - 60;
}

const heuristicPolicy: PolicyDefinition<RailBreachV2State, RailBreachV2Action> = {
  id: 'heuristic-bot',
  description: 'Greedy overheat solver pushing into 3x/4x for auto-vent wipes while venting before lethal backlash.',
  decideAction(state) {
    if (state.phase !== 'play') return null;
    const legal = listAvailableRailBreachV2Actions(state).filter((a) => a.kind !== 'restart');
    let best = legal[0] ?? null;
    let bestScore = -Infinity;
    for (const action of legal) {
      const s = evaluateV2Action(state, action);
      if (s > bestScore) {
        bestScore = s;
        best = action;
      }
    }
    return best;
  },
};

function buildAvailableReport(state: RailBreachV2State): AvailableActionsReport {
  const legal = listAvailableRailBreachV2Actions(state);
  const availableActions: AvailableActionEntry[] = legal.map((action) => ({
    kind: action.kind,
    description:
      action.kind === 'strike'
        ? `strike #${action.enemyId}`
        : action.kind === 'dash'
          ? `dash (${action.x},${action.y})`
          : action.kind,
    action,
  }));
  return { availableActions, blockedActions: [] };
}

export function createRailBreachV2DevAdapter(): GameAdapter<
  RailBreachV2State,
  RailBreachV2Action,
  RailBreachV2Event,
  RailBreachV2Checkpoint
> {
  return {
    id: 'rail-breach-v2',
    title: '折轨破阵 V2 · 过热透支',
    gameVersion: '0.1.0',
    contentVersion: '0.1.0',
    modes: ['headless', 'replay'],
    defaultScenario: 'standard',
    scenarios: [
      {
        id: 'standard',
        description: '5x5 过热双刃剑：无行动上限追加打击，倍增敌我伤害，清场/高热双杀自动泄压回甲。',
        origin: 'gameplay',
        defaultSeed: 202,
        createInitialState: (seed) => createInitialRailBreachV2State(seed),
      },
      {
        id: 'climax',
        description: '15 秒签名瞬间：2 档过热起手，压到 4x 红区借热导柱清屏自动泄压。',
        origin: 'gameplay',
        defaultSeed: 902,
        createInitialState: () => createClimaxReproStateV2(),
      },
    ],
    actions: [
      { kind: 'strike', description: 'Strike enemy in line (range 3), raising overheat +1', example: { kind: 'strike', enemyId: 1 } },
      { kind: 'dash', description: 'Dash 1-2 tiles orthogonally, raising overheat +1 and empowering next strike', example: { kind: 'dash', x: 2, y: 1 } },
      { kind: 'vent', description: 'End turn and drop overheat by 2 before enemies fire', example: { kind: 'vent' } },
      { kind: 'end_turn', description: 'End turn at current overheat', example: { kind: 'end_turn' } },
      { kind: 'restart', description: 'Restart run', example: { kind: 'restart', seed: 202 } },
    ],
    parameters: PARAM_SCHEMA,
    policies: [
      {
        id: 'naive-bot',
        description: 'Always ends turn without attacking.',
        decideAction: (state) => (state.phase === 'play' ? { kind: 'end_turn' } : null),
      },
      {
        id: 'random-bot',
        description: 'Uniform random legal non-restart action.',
        decideAction: (state, _step, rng) => {
          if (state.phase !== 'play') return null;
          const legal = listAvailableRailBreachV2Actions(state).filter((a) => a.kind !== 'restart');
          return legal.length > 0 ? rng.pick(legal) : null;
        },
      },
      {
        ...createHumanizedPolicy(heuristicPolicy, {
          id: 'softmax-human',
          softmaxTemperature: 95,
          evalNoiseStdDev: 35,
          scoreActions: (state) =>
            listAvailableRailBreachV2Actions(state)
              .filter((a) => a.kind !== 'restart')
              .map((action) => ({ action, score: evaluateV2Action(state, action) })),
        }),
        description: 'Noisy human-like player balancing greed and venting.',
      },
      heuristicPolicy,
    ],
    metrics: [
      { id: 'finalScore', description: 'Final score', unit: 'pts', higherIsBetter: true, requireCompleted: false, extract: (s) => s.score },
      { id: 'won', description: '1 if all 3 waves cleared', unit: 'ratio', higherIsBetter: true, requireCompleted: false, extract: (s) => (s.phase === 'won' ? 1 : 0) },
      { id: 'waveReached', description: 'Highest wave reached', unit: 'wave', higherIsBetter: true, requireCompleted: false, extract: (s) => s.wave },
      { id: 'autoVentCount', description: 'Number of climax auto-vents triggered', unit: 'vents', higherIsBetter: true, requireCompleted: false, extract: (s) => s.autoVentCount },
    ],
    applyAction: (state, action) => {
      const out = applyRailBreachV2Action(state, action);
      return { state: out.state, events: out.events };
    },
    summarizeState: (s) => ({
      phase: s.phase,
      wave: s.wave,
      turn: s.turn,
      hull: s.hull,
      overheat: s.overheat,
      mult: heatMultiplier(s.overheat),
      score: s.score,
      enemies: s.enemies.length,
      autoVentCount: s.autoVentCount,
    }),
    extractCheckpoint: (s) => ({
      phase: s.phase,
      wave: s.wave,
      turn: s.turn,
      hull: s.hull,
      overheat: s.overheat,
      score: s.score,
      totalKills: s.totalKills,
      autoVentCount: s.autoVentCount,
    }),
    isTerminal: (s) => s.phase !== 'play' || s.turn >= 30,
    actionBoundary: (a) => (a.kind === 'restart' ? 'nextRun' : 'nextAction'),
    validateState: validateRailBreachV2State,
    listAvailableActions: buildAvailableReport,
    detectAnomaly: (s) => {
      const issues = findRailBreachV2Issues(s);
      return issues.length > 0 ? issues.join('; ') : null;
    },
    extractPacing: (state, stepIndex, history) => {
      const hullLoss = 1 - state.hull / Math.max(1, state.maxHull);
      const heatRisk = state.overheat / 4;
      const pressure = Math.max(0, Math.min(1, hullLoss * 0.55 + heatRisk * 0.45));
      const prevScore = stepIndex > 0 ? (history[stepIndex - 1]?.score ?? state.score) : 0;
      const stepGain = Math.max(0, state.score - prevScore);
      return {
        pressure,
        output: state.score,
        synergyTriggered: state.autoVentCount > 0 || state.relayKills > 0,
        burstValue: stepGain,
        droughtMiss: state.phase === 'play' && stepGain === 0 && stepIndex > 0,
      };
    },
    extractBuildTags: (s) => {
      const tags = [`wave:${s.wave}`, `peak_heat:${s.peakOverheat}`];
      if (s.autoVentCount > 0) tags.push('auto_vent');
      if (s.relayKills > 0) tags.push('thermal_relay');
      return tags;
    },
    classifyArchetype: (s) => {
      if (s.peakOverheat >= 4 && s.autoVentCount >= 2) return 'redline-overdraft';
      if (s.relayKills >= 2) return 'thermal-relay';
      return 'safe-vent';
    },
    isWin: (s) => s.phase === 'won',
    previewAction: (state, action) => {
      const p = previewRailBreachV2Action(state, action);
      if (!p.legal) return { legal: false, reason: p.reason ?? 'illegal', deltas: [] };
      const deltas = [];
      if (p.nextOverheat !== state.overheat) {
        deltas.push({ targetId: 'player', field: 'overheat', before: state.overheat, after: p.nextOverheat, tag: p.autoVentTriggered ? ('synergy' as const) : p.nextOverheat >= 3 ? ('risk' as const) : undefined });
      }
      if (p.killedIds.length > 0) {
        deltas.push({ targetId: 'board', field: 'kills', before: 0, after: p.killedIds.length, tag: p.autoVentTriggered ? ('synergy' as const) : ('positive' as const) });
      }
      return { legal: true, deltas };
    },
  };
}
