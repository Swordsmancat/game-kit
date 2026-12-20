/**
 * Into the Breach calibration mini: dev-console / audit adapter. ZERO DOM / ZERO Node I/O.
 */
import type { GameAdapter, PolicyDefinition } from '@game-kit/plugin-dev-console/pure';
import { createHumanizedPolicy } from '@game-kit/sim-tools';
import { VARIANT_PARAMETER } from '../../variants';
import { heuristicPolicy, scoreAction, scoreActions } from './bots';
import { createWork, forecastEnemyPhase } from './combat';
import { VARIANT_RULES, WEAPON_IDS } from './content';
import { applyAction, createInitialState, listActions, resampleHidden } from './rules';
import { DIR_NAMES, type BreachAction, type BreachEvent, type BreachState } from './types';
import { findStateIssues, validateState } from './validate';

export interface BreachCheckpoint {
  readonly phase: BreachState['phase'];
  readonly turn: number;
  readonly grid: number;
  readonly score: number;
  readonly kills: number;
  readonly enemies: number;
}

function describe(action: BreachAction): string {
  if (action.kind === 'end-turn') return 'end turn';
  if (action.kind === 'move') return `${action.mechId} -> ${action.to}, hold fire`;
  const aim = action.itemId === 'artemis' ? ` x${action.range}` : '';
  return `${action.mechId} -> ${action.to}, ${action.itemId} ${DIR_NAMES[action.dir]}${aim}`;
}

const policies: readonly PolicyDefinition<BreachState, BreachAction>[] = [
  {
    id: 'naive-bot',
    description: 'Never evaluates: ends the turn every time.',
    decideAction: (state) => (state.phase === 'play' ? { kind: 'end-turn' } : null),
  },
  {
    id: 'random-bot',
    description: 'Uniform over legal actions.',
    decideAction: (state, _step, rng) => (state.phase === 'play' ? rng.pick(listActions(state)) : null),
  },
  {
    ...createHumanizedPolicy(heuristicPolicy, {
      id: 'softmax-human',
      scoreActions: (state) => scoreActions(state),
      softmaxTemperature: 30,
      evalNoiseStdDev: 20,
    }),
    description: 'Softmax over the heuristic evaluation with evaluation noise.',
  },
  heuristicPolicy,
];

export function createCalibrationAdapter(): GameAdapter<BreachState, BreachAction, BreachEvent, BreachCheckpoint> {
  return {
    id: 'cal-breach',
    title: 'Calibration: Into the Breach mini',
    gameVersion: '0.1.0',
    contentVersion: '0.1.0',
    modes: ['headless', 'replay'],
    defaultScenario: 'standard',
    scenarios: [
      {
        id: 'standard',
        description: '6x6 grid, 3 mechs sharing fist/cannon/artillery, telegraphed enemy attacks, survive 5 turns on grid power.',
        origin: 'gameplay',
        defaultSeed: 1,
        createInitialState: (seed, params) => createInitialState(seed, params),
      },
    ],
    actions: [
      {
        kind: 'act',
        description: 'One mech moves (<= 2 tiles) then fires one of its two weapons in a direction (artillery also picks range).',
        example: { kind: 'act', mechId: 'alpha', to: 7, dir: 1, range: 1, itemId: 'titan-fist' },
      },
      { kind: 'move', description: 'One mech moves (<= 2 tiles) without firing.', example: { kind: 'move', mechId: 'alpha', to: 7 } },
      { kind: 'end-turn', description: 'Enemies attack, new enemies emerge and telegraph.', example: { kind: 'end-turn' } },
    ],
    parameters: { version: '0.1.0', parameters: [VARIANT_PARAMETER] },
    policies,
    metrics: [
      { id: 'score', description: 'Kills x10 + grid x5 per survived turn + 50 on win', unit: 'pts', higherIsBetter: true, requireCompleted: false, extract: (s) => s.score },
      { id: 'won', description: '1 if the grid survived every turn', unit: 'ratio', higherIsBetter: true, requireCompleted: false, extract: (s) => (s.phase === 'won' ? 1 : 0) },
      { id: 'grid', description: 'Grid power left', unit: 'power', higherIsBetter: true, requireCompleted: false, extract: (s) => s.grid },
      { id: 'kills', description: 'Enemies killed', unit: 'kills', higherIsBetter: true, requireCompleted: false, extract: (s) => s.kills },
      {
        id: 'interactions',
        description: 'Collisions + drownings + friendly fire + redirects + blocked emergences',
        unit: 'count',
        higherIsBetter: true,
        requireCompleted: false,
        extract: (s) => s.stats.collisions + s.stats.drowned + s.stats.friendlyFire + s.stats.redirects + s.stats.spawnsBlocked,
      },
    ],
    applyAction: (state, action) => applyAction(state, action),
    resampleHidden,
    summarizeState: (s) => ({
      variant: s.variant,
      phase: s.phase,
      turn: s.turn,
      grid: s.grid,
      score: s.score,
      kills: s.kills,
      mechs: s.units.filter((u) => u.side === 'mech').map((u) => `${u.id}@${u.pos}:${u.hp}`),
      enemies: s.units.filter((u) => u.side === 'enemy').map((u) => `${u.type}@${u.pos}:${u.hp}>${u.dir}`),
      spawns: s.spawns,
    }),
    extractCheckpoint: (s) => ({
      phase: s.phase,
      turn: s.turn,
      grid: s.grid,
      score: s.score,
      kills: s.kills,
      enemies: s.units.filter((u) => u.side === 'enemy').length,
    }),
    isTerminal: (s) => s.phase !== 'play',
    isWin: (s) => s.phase === 'won',
    validateState,
    detectAnomaly: (s) => {
      const issues = findStateIssues(s);
      return issues.length > 0 ? issues.join('; ') : null;
    },
    listAvailableActions: (state) => ({
      availableActions: listActions(state).map((action) => ({ kind: action.kind, action, label: describe(action) })),
      blockedActions: [],
    }),
    previewAction: (state, action) => {
      const out = applyAction(state, action);
      const rejected = out.events.find((e) => e.type === 'rejected');
      if (rejected) return { legal: false, reason: rejected.reason ?? 'illegal action', deltas: [] };
      const now = forecastEnemyPhase(createWork(state, VARIANT_RULES[state.variant], null), state.spawns);
      const next = out.state;
      const then = forecastEnemyPhase(createWork(next, VARIANT_RULES[next.variant], null), next.spawns);
      return {
        legal: true,
        deltas: [
          { targetId: 'grid', field: 'forecast', before: now.gridAfter, after: then.gridAfter, tag: then.gridAfter >= now.gridAfter ? 'positive' : 'negative' },
          { targetId: 'enemies', field: 'hp', before: now.enemyHp, after: then.enemyHp, tag: next.last.interactions > 0 ? 'synergy' : 'positive' },
        ],
        warnings: [`heuristic value ${scoreAction(state, action)}`],
      };
    },
    extractPacing: (state) => {
      const forecast =
        state.phase === 'play'
          ? forecastEnemyPhase(createWork(state, VARIANT_RULES[state.variant], null), state.spawns).gridAfter
          : state.grid;
      const last = state.last;
      return {
        pressure: Math.min(1, Math.max(0, 1 - forecast / state.gridStart)),
        output: last.damage + Math.max(0, last.threatsRemoved),
        synergyTriggered: last.interactions > 0,
        burstValue: last.scoreGain,
        droughtMiss: last.kind === 'act' && last.damage === 0 && last.threatsRemoved <= 0 && last.interactions === 0,
      };
    },
    extractBuildTags: (s) => [
      ...WEAPON_IDS.filter((id) => s.stats.weaponsUsed[id] > 0),
      ...(s.stats.collisions > 0 ? ['collision'] : []),
      ...(s.stats.drowned > 0 ? ['drown'] : []),
      ...(s.stats.friendlyFire > 0 ? ['friendly-fire'] : []),
      ...(s.stats.redirects > 0 ? ['redirect'] : []),
      ...(s.stats.spawnsBlocked > 0 ? ['spawn-block'] : []),
    ],
  };
}
