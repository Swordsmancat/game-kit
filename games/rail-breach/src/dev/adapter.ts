import type {
  AvailableActionEntry,
  AvailableActionsReport,
  GameAdapter,
  PolicyDefinition,
} from '@game-kit/plugin-dev-console/pure';
import type { ParameterSchema } from '@game-kit/plugin-tuning/pure';
import { createHumanizedPolicy } from '@game-kit/sim-tools';
import { createRailSelectors, railSelectorView } from './selectors';
import {
  applyRailBreachAction,
  computeBoardAffordances,
  createClimaxReproState,
  createInitialRailBreachState,
  findRailBreachIssues,
  listAvailableRailBreachActions,
  previewRailBreachAction,
  resampleRailBreachHidden,
  validateRailBreachState,
} from '../core/railBreach';
import { GRID_SIZE } from '../core/types';
import type {
  RailBreachAction,
  RailBreachEvent,
  RailBreachState,
} from '../core/types';

export interface RailBreachCheckpoint {
  readonly phase: RailBreachState['phase'];
  readonly wave: number;
  readonly turn: number;
  readonly hull: number;
  readonly score: number;
  readonly totalKills: number;
  readonly friendlyFireKills: number;
  readonly ricochetKills: number;
}

const coordinate = { type: 'number', integer: true, min: 0, max: GRID_SIZE - 1 } as const;

const PARAM_SCHEMA: ParameterSchema = {
  version: '0.2.0',
  parameters: [],
};

function evaluateAction(state: RailBreachState, action: RailBreachAction): number {
  if (action.kind === 'restart') return -9999;
  const p = previewRailBreachAction(state, action);
  if (!p.legal) return -5000;
  let score = p.killedIds.length * 160 + p.friendlyFireKills * 120 + p.chainCount * 55 + p.hullDelta * 140;
  if (action.kind === 'ram') score += 50;
  if (action.kind === 'pull') score += 30;
  if (action.kind === 'end_turn') score -= 120;
  return score;
}

const heuristicPolicy: PolicyDefinition<RailBreachState, RailBreachAction> = {
  id: 'heuristic-bot',
  description: 'Preview-driven tactical solver maximizing domino kills, laser friendly fire, and hull preservation.',
  decideAction(state) {
    if (state.phase !== 'play') return null;
    const legal = listAvailableRailBreachActions(state).filter((a) => a.kind !== 'restart');
    let best = legal[0] ?? null;
    let bestScore = -Infinity;
    for (const action of legal) {
      const s = evaluateAction(state, action);
      if (s > bestScore) {
        bestScore = s;
        best = action;
      }
    }
    return best;
  },
};

function buildAvailableReport(state: RailBreachState): AvailableActionsReport {
  const legal = listAvailableRailBreachActions(state);
  const availableActions: AvailableActionEntry[] = legal.map((action) => ({
    kind: action.kind,
    description:
      action.kind === 'ram'
        ? `ram ${action.dir}`
        : action.kind === 'reposition'
          ? `reposition (${action.x},${action.y})`
          : action.kind === 'pull'
            ? `pull #${action.enemyId}`
            : action.kind,
    action,
  }));
  return { availableActions, blockedActions: [] };
}

export function createRailBreachDevAdapter(): GameAdapter<
  RailBreachState,
  RailBreachAction,
  RailBreachEvent,
  RailBreachCheckpoint
> {
  return {
    id: 'rail-breach',
    title: '折轨破阵 (Rail Breach)',
    gameVersion: '0.2.0',
    contentVersion: '0.2.0',
    modes: ['headless', 'replay'],
    defaultScenario: 'standard',
    selectors: createRailSelectors(),
    selectorView: railSelectorView,
    scenarios: [
      {
        id: 'standard',
        description: '5x5 透明残局撞击传导：1 键撞飞多米诺、护盾 3x3 震荡波与明牌激光友伤。',
        origin: 'gameplay',
        defaultSeed: 101,
        createInitialState: (seed) => createInitialRailBreachState(seed),
      },
      {
        id: 'climax',
        description: '15 秒签名瞬间：一撞触发护盾震荡波 + 二次弹射 + 激光友伤清场。',
        origin: 'synthetic',
        defaultSeed: 901,
        createInitialState: () => createClimaxReproState(),
      },
    ],
    playableLevels: [
      {
        id: 'standard-wave-1', scenario: 'standard', origin: 'gameplay',
        description: '从普通开局清空第一波，进入第二波。',
        isCleared: (before, after) => before.wave === 1 && after.wave === 2,
      },
      {
        id: 'standard-wave-2', scenario: 'standard', origin: 'gameplay',
        description: '延续第一波结算，清空第二波，进入第三波。',
        isCleared: (before, after) => before.wave === 2 && after.wave === 3,
      },
      {
        id: 'standard', scenario: 'standard', origin: 'gameplay',
        description: '从普通开局连续完成三波并取得胜利。',
      },
      {
        id: 'climax', scenario: 'climax', origin: 'synthetic',
        description: '从构造的第二波演示局面完成后续战斗。',
      },
    ],
    actions: [
      {
        kind: 'ram', description: 'Dash-ram along cardinal direction to launch enemy', example: { kind: 'ram', dir: 'right' },
        semantic: {
          aliases: ['撞击'], patterns: ['向{dir}撞击', '撞击{dir}'],
          parameters: { dir: { type: 'enum', values: { up: ['上'], down: ['下'], left: ['左'], right: ['右'] } } },
        },
      },
      {
        kind: 'reposition', description: 'Move 1-2 tiles orthogonally', example: { kind: 'reposition', x: 2, y: 1 },
        semantic: {
          aliases: ['移动到'], patterns: ['移动到{x},{y}', '移动到({x},{y})', '移动到（{x}，{y}）'],
          parameters: { x: coordinate, y: coordinate },
        },
      },
      {
        kind: 'pull', description: 'Spend 2 magnet charge to pull enemy 1 tile closer', example: { kind: 'pull', enemyId: 1 },
        semantic: {
          aliases: ['拉近', '拉过来'], patterns: ['把{target}拉近', '把{target}拉过来', '拉近{target}', '拉过来{target}'],
          target: { domain: 'rail-breach/v1', kind: 'enemy', parameter: 'enemyId' },
        },
      },
      {
        kind: 'end_turn', description: 'Hold position and resolve enemy intents', example: { kind: 'end_turn' },
        semantic: { aliases: ['结束回合'] },
      },
      { kind: 'restart', description: 'Restart run', example: { kind: 'restart', seed: 101 } },
    ],
    parameters: PARAM_SCHEMA,
    policies: [
      {
        id: 'naive-bot',
        description: 'Holds position and never rams.',
        decideAction: (state) => (state.phase === 'play' ? { kind: 'end_turn' } : null),
      },
      {
        id: 'random-bot',
        description: 'Uniform random selection from legal non-restart actions.',
        decideAction: (state, _step, rng) => {
          if (state.phase !== 'play') return null;
          const legal = listAvailableRailBreachActions(state).filter((a) => a.kind !== 'restart');
          return legal.length > 0 ? rng.pick(legal) : null;
        },
      },
      {
        ...createHumanizedPolicy(heuristicPolicy, {
          id: 'softmax-human',
          softmaxTemperature: 95,
          evalNoiseStdDev: 35,
          scoreActions: (state) =>
            listAvailableRailBreachActions(state)
              .filter((a) => a.kind !== 'restart')
              .map((action) => ({ action, score: evaluateAction(state, action) })),
        }),
        description: 'Noisy human-like tactical player using Softmax preview scoring.',
      },
      heuristicPolicy,
    ],
    metrics: [
      { id: 'finalScore', description: 'Final tactical score', unit: 'pts', higherIsBetter: true, requireCompleted: false, extract: (s) => s.score },
      { id: 'won', description: '1 if all 3 waves cleared', unit: 'ratio', higherIsBetter: true, requireCompleted: false, extract: (s) => (s.phase === 'won' ? 1 : 0) },
      { id: 'waveReached', description: 'Highest wave reached (1..3)', unit: 'wave', higherIsBetter: true, requireCompleted: false, extract: (s) => s.wave },
      { id: 'friendlyFireKills', description: 'Enemy kills caused by enemy laser friendly fire', unit: 'kills', higherIsBetter: true, requireCompleted: false, extract: (s) => s.friendlyFireKills },
    ],
    applyAction: (state, action) => {
      const out = applyRailBreachAction(state, action);
      return { state: out.state, events: out.events };
    },
    summarizeState: (s) => ({
      phase: s.phase,
      wave: s.wave,
      turn: s.turn,
      hull: s.hull,
      score: s.score,
      enemies: s.enemies.length,
      magnetCharge: s.magnetCharge,
      friendlyFireKills: s.friendlyFireKills,
      ricochetKills: s.ricochetKills,
    }),
    extractCheckpoint: (s) => ({
      phase: s.phase,
      wave: s.wave,
      turn: s.turn,
      hull: s.hull,
      score: s.score,
      totalKills: s.totalKills,
      friendlyFireKills: s.friendlyFireKills,
      ricochetKills: s.ricochetKills,
    }),
    isTerminal: (s) => s.phase !== 'play' || s.turn >= 40,
    actionBoundary: (a) => (a.kind === 'restart' ? 'nextRun' : 'nextAction'),
    validateState: validateRailBreachState,
    resampleHidden: resampleRailBreachHidden,
    listAvailableActions: buildAvailableReport,
    detectAnomaly: (s) => {
      const issues = findRailBreachIssues(s);
      return issues.length > 0 ? issues.join('; ') : null;
    },
    extractPacing: (state, stepIndex, history) => {
      const hullLossRatio = 1 - state.hull / Math.max(1, state.maxHull);
      const threatened = state.enemies.some((e) =>
        e.intentCells.some((c) => c.x === state.playerX && c.y === state.playerY),
      );
      const pressure = Math.max(0, Math.min(1, hullLossRatio * 0.7 + (threatened ? 0.35 : 0.08)));
      const prevScore = stepIndex > 0 ? (history[stepIndex - 1]?.score ?? state.score) : 0;
      const stepGain = Math.max(0, state.score - prevScore);
      return {
        pressure,
        output: state.score,
        synergyTriggered: state.lastChain >= 2 || state.friendlyFireKills > 0,
        burstValue: stepGain,
        droughtMiss: state.phase === 'play' && stepGain === 0 && stepIndex > 0,
      };
    },
    extractBuildTags: (s) => {
      const tags = [`wave:${s.wave}`];
      if (s.ricochetKills > 0) tags.push('ricochet');
      if (s.friendlyFireKills > 0) tags.push('laser_ff');
      if (s.maxChain >= 2) tags.push('chain_2plus');
      return tags;
    },
    classifyArchetype: (s) => {
      if (s.friendlyFireKills >= 2) return 'laser-redirect';
      if (s.ricochetKills >= 2) return 'ricochet-pinball';
      return 'direct-ram';
    },
    isWin: (s) => s.phase === 'won',
    previewAction: (state, action) => {
      const blocked = (reason: string) => ({ legal: false, reason, deltas: [] });
      if (action.kind !== 'restart' && state.phase !== 'play') return blocked('战斗已结束');
      if (action.kind === 'reposition' && !computeBoardAffordances(state).moveCells.some(c => c.x === action.x && c.y === action.y)) {
        return blocked('只能沿无阻挡的直线移动一到两格');
      }
      const { state: next, events } = applyRailBreachAction(state, action);
      if (next === state) {
        if (action.kind === 'pull') {
          if (state.magnetCharge < 2) return blocked('磁能不足，拉取需要 2 点磁能');
          if (!state.enemies.some(e => e.id === action.enemyId)) return blocked('目标敌人不存在');
          return blocked('拉取落点已被占用');
        }
        return blocked('撞击方向上没有敌人');
      }
      const deltas = [];
      if (next.magnetCharge !== state.magnetCharge) {
        deltas.push({ targetId: 'player', field: 'magnetCharge', before: state.magnetCharge, after: next.magnetCharge });
      }
      if (action.kind === 'pull') {
        const pull = events.find(e => e.type === 'magnet_pull');
        if (pull) {
          const field = pull.from.x === pull.to.x ? 'y' : 'x';
          deltas.push({ targetId: String(pull.enemyId), field, before: pull.from[field], after: pull.to[field] });
        }
      }
      if (next.hull !== state.hull) {
        deltas.push({ targetId: 'player', field: 'hull', before: state.hull, after: next.hull, tag: next.hull < state.hull ? ('risk' as const) : ('synergy' as const) });
      }
      const kills = next.totalKills - state.totalKills;
      if (kills > 0) {
        deltas.push({ targetId: 'board', field: 'kills', before: 0, after: kills, tag: next.lastChain >= 2 ? ('synergy' as const) : ('positive' as const) });
      }
      return { legal: true, deltas };
    },
  };
}
