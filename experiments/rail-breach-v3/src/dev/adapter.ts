import type {
  AvailableActionEntry,
  AvailableActionsReport,
  GameAdapter,
  PolicyDefinition,
} from '@game-kit/plugin-dev-console/pure';
import type { ParameterSchema } from '@game-kit/plugin-tuning/pure';
import { createHumanizedPolicy } from '@game-kit/sim-tools';
import {
  applyRailBreachV3Action,
  createClimaxReproStateV3,
  createInitialRailBreachV3State,
  findRailBreachV3Issues,
  listAvailableRailBreachV3Actions,
  previewRailBreachV3Action,
  validateRailBreachV3State,
} from '../core/railBreachV3';
import type {
  RailBreachV3Action,
  RailBreachV3Event,
  RailBreachV3State,
} from '../core/types';

export interface RailBreachV3Checkpoint {
  readonly phase: RailBreachV3State['phase'];
  readonly wave: number;
  readonly turn: number;
  readonly hull: number;
  readonly score: number;
  readonly totalKills: number;
  readonly friendlyFireKills: number;
  readonly bomberChainKills: number;
}

const PARAM_SCHEMA: ParameterSchema = { version: '0.1.0', parameters: [] };

function evaluateV3Action(state: RailBreachV3State, action: RailBreachV3Action): number {
  if (action.kind === 'restart') return -9999;
  const basePreview = previewRailBreachV3Action(state, { kind: 'execute_timeline' });
  const p = previewRailBreachV3Action(state, action);
  if (!p.legal) return -5000;
  const value = p.killedIds.length * 190 + p.friendlyFireKills * 130 + p.playerHullDelta * 160;
  if (action.kind === 'execute_timeline') {
    return value + (state.chronoEditsLeft === 0 ? 100 : -15);
  }
  const baseVal = basePreview.killedIds.length * 190 + basePreview.friendlyFireKills * 130 + basePreview.playerHullDelta * 160;
  return value + (value > baseVal ? 45 : -25);
}

const heuristicPolicy: PolicyDefinition<RailBreachV3State, RailBreachV3Action> = {
  id: 'heuristic-bot',
  description: 'Timeline rewrite solver prioritizing bomber-into-laser swaps, chain detonations, and dodging.',
  decideAction(state) {
    if (state.phase !== 'play') return null;
    const legal = listAvailableRailBreachV3Actions(state).filter((a) => a.kind !== 'restart');
    let best = legal[0] ?? null;
    let bestScore = -Infinity;
    for (const action of legal) {
      const s = evaluateV3Action(state, action);
      if (s > bestScore) {
        bestScore = s;
        best = action;
      }
    }
    return best;
  },
};

function buildAvailableReport(state: RailBreachV3State): AvailableActionsReport {
  const legal = listAvailableRailBreachV3Actions(state);
  const availableActions: AvailableActionEntry[] = legal.map((action) => ({
    kind: action.kind,
    description:
      action.kind === 'swap_slots'
        ? `swap ${action.indexA}<->${action.indexB}`
        : action.kind === 'delay_slot'
          ? `delay #${action.index}`
          : action.kind === 'step'
            ? `step (${action.x},${action.y})`
            : action.kind,
    action,
  }));
  return { availableActions, blockedActions: [] };
}

export function createRailBreachV3DevAdapter(): GameAdapter<
  RailBreachV3State,
  RailBreachV3Action,
  RailBreachV3Event,
  RailBreachV3Checkpoint
> {
  return {
    id: 'rail-breach-v3',
    title: '折轨破阵 V3 · 时序插队',
    gameVersion: '0.1.0',
    contentVersion: '0.1.0',
    modes: ['headless', 'replay'],
    defaultScenario: 'standard',
    scenarios: [
      {
        id: 'standard',
        description: '5x5 公开行动轨时序改写：插队/延迟/走位诱敌走入队友激光线并触发自爆虫 3x3 连锁。',
        origin: 'gameplay',
        defaultSeed: 303,
        createInitialState: (seed) => createInitialRailBreachV3State(seed),
      },
      {
        id: 'climax',
        description: '15 秒签名瞬间：把自爆虫插队到 Boss 激光前 1 格，激光开炮引爆自家前排。',
        origin: 'gameplay',
        defaultSeed: 903,
        createInitialState: () => createClimaxReproStateV3(),
      },
    ],
    actions: [
      { kind: 'swap_slots', description: 'Swap two timeline slots', example: { kind: 'swap_slots', indexA: 0, indexB: 1 } },
      { kind: 'delay_slot', description: 'Delay an unlocked slot to end of queue', example: { kind: 'delay_slot', index: 0 } },
      { kind: 'step', description: 'Step 1 tile orthogonally to bait/dodge', example: { kind: 'step', x: 2, y: 1 } },
      { kind: 'execute_timeline', description: 'Resolve timeline queue strictly from slot 0 to end', example: { kind: 'execute_timeline' } },
      { kind: 'restart', description: 'Restart run', example: { kind: 'restart', seed: 303 } },
    ],
    parameters: PARAM_SCHEMA,
    policies: [
      {
        id: 'naive-bot',
        description: 'Executes timeline immediately without rewriting order or dodging.',
        decideAction: (state) => (state.phase === 'play' ? { kind: 'execute_timeline' } : null),
      },
      {
        id: 'random-bot',
        description: 'Uniform random legal non-restart action.',
        decideAction: (state, _step, rng) => {
          if (state.phase !== 'play') return null;
          const legal = listAvailableRailBreachV3Actions(state).filter((a) => a.kind !== 'restart');
          return legal.length > 0 ? rng.pick(legal) : null;
        },
      },
      {
        ...createHumanizedPolicy(heuristicPolicy, {
          id: 'softmax-human',
          softmaxTemperature: 95,
          evalNoiseStdDev: 35,
          scoreActions: (state) =>
            listAvailableRailBreachV3Actions(state)
              .filter((a) => a.kind !== 'restart')
              .map((action) => ({ action, score: evaluateV3Action(state, action) })),
        }),
        description: 'Noisy human-like timeline tactician.',
      },
      heuristicPolicy,
    ],
    metrics: [
      { id: 'finalScore', description: 'Final score', unit: 'pts', higherIsBetter: true, requireCompleted: false, extract: (s) => s.score },
      { id: 'won', description: '1 if all 3 waves cleared', unit: 'ratio', higherIsBetter: true, requireCompleted: false, extract: (s) => (s.phase === 'won' ? 1 : 0) },
      { id: 'waveReached', description: 'Highest wave reached', unit: 'wave', higherIsBetter: true, requireCompleted: false, extract: (s) => s.wave },
      { id: 'bomberChainKills', description: 'Kills triggered by bomber 3x3 chain blasts', unit: 'kills', higherIsBetter: true, requireCompleted: false, extract: (s) => s.bomberChainKills },
    ],
    applyAction: (state, action) => {
      const out = applyRailBreachV3Action(state, action);
      return { state: out.state, events: out.events };
    },
    summarizeState: (s) => ({
      phase: s.phase,
      wave: s.wave,
      turn: s.turn,
      hull: s.hull,
      edits: s.chronoEditsLeft,
      score: s.score,
      enemies: s.enemies.length,
      friendlyFireKills: s.friendlyFireKills,
      bomberChainKills: s.bomberChainKills,
    }),
    extractCheckpoint: (s) => ({
      phase: s.phase,
      wave: s.wave,
      turn: s.turn,
      hull: s.hull,
      score: s.score,
      totalKills: s.totalKills,
      friendlyFireKills: s.friendlyFireKills,
      bomberChainKills: s.bomberChainKills,
    }),
    isTerminal: (s) => s.phase !== 'play' || s.turn >= 25,
    actionBoundary: (a) => (a.kind === 'restart' ? 'nextRun' : 'nextAction'),
    validateState: validateRailBreachV3State,
    listAvailableActions: buildAvailableReport,
    detectAnomaly: (s) => {
      const issues = findRailBreachV3Issues(s);
      return issues.length > 0 ? issues.join('; ') : null;
    },
    extractPacing: (state, stepIndex, history) => {
      const hullLoss = 1 - state.hull / Math.max(1, state.maxHull);
      const preview = previewRailBreachV3Action(state, { kind: 'execute_timeline' });
      const imminentDanger = preview.playerHullDelta < 0 ? 0.35 : 0.08;
      const pressure = Math.max(0, Math.min(1, hullLoss * 0.65 + imminentDanger));
      const prevScore = stepIndex > 0 ? (history[stepIndex - 1]?.score ?? state.score) : 0;
      const stepGain = Math.max(0, state.score - prevScore);
      return {
        pressure,
        output: state.score,
        synergyTriggered: state.bomberChainKills > 0 || state.friendlyFireKills > 0,
        burstValue: stepGain,
        droughtMiss: state.phase === 'play' && stepGain === 0 && stepIndex > 0,
      };
    },
    extractBuildTags: (s) => {
      const tags = [`wave:${s.wave}`];
      if (s.bomberChainKills > 0) tags.push('bomber_chain');
      if (s.friendlyFireKills > 0) tags.push('laser_ff');
      if (s.rewritesPerformed >= 3) tags.push('heavy_rewrite');
      return tags;
    },
    classifyArchetype: (s) => {
      if (s.bomberChainKills >= 2) return 'bomber-detonator';
      if (s.friendlyFireKills >= 2) return 'laser-bait';
      return 'evasion-delay';
    },
    isWin: (s) => s.phase === 'won',
    previewAction: (state, action) => {
      const p = previewRailBreachV3Action(state, action);
      if (!p.legal) return { legal: false, reason: p.reason ?? 'illegal', deltas: [] };
      const deltas = [];
      if (p.playerHullDelta !== 0) {
        deltas.push({ targetId: 'player', field: 'hull', before: state.hull, after: state.hull + p.playerHullDelta, tag: p.playerHullDelta < 0 ? ('risk' as const) : ('synergy' as const) });
      }
      if (p.killedIds.length > 0) {
        deltas.push({ targetId: 'board', field: 'kills', before: 0, after: p.killedIds.length, tag: p.friendlyFireKills > 0 ? ('synergy' as const) : ('positive' as const) });
      }
      return { legal: true, deltas };
    },
  };
}
