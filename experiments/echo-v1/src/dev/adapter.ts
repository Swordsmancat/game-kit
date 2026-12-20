import { defineWhitebox, intParam } from '../../../generation/whitebox';
import { createCave, DEADLINE, paths, remaining, ROCK_DELAY, type State } from '../core/cave';
import { applyAction, echo, legal, outcome, validate, type Action, type Event } from '../core/rules';
import { previewAction } from './preview';
import { heuristic, pressure } from './strategy';

type Checkpoint = Pick<State, 'beat' | 'result' | 'miners' | 'lower' | 'upper'> & {
  readonly rescued: number;
  readonly remaining: number;
  readonly collapsed: readonly State['falls'][number]['cell'][];
};

function checkpoint(state: State): Checkpoint {
  return {
    beat: state.beat, result: state.result, miners: state.miners,
    lower: state.lower, upper: state.upper,
    rescued: state.miners.filter(cell => cell === 'exit').length,
    remaining: remaining(state.miners),
    collapsed: state.falls.filter(fall => fall.at <= state.beat).map(fall => fall.cell),
  };
}

function detectAnomaly(state: State): string | null {
  if (!Number.isInteger(state.beat) || state.beat < 0 || state.beat > DEADLINE) return 'Invalid beat';
  if (!Number.isInteger(state.rockDelay) || state.rockDelay < ROCK_DELAY.min || state.rockDelay > ROCK_DELAY.max) return 'Invalid rock delay';
  if (state.lower !== 'gallery' && state.lower !== 'side') return 'Invalid lower fork';
  if (state.upper !== 'left' && state.upper !== 'right') return 'Invalid upper fork';
  if (state.miners.length !== 3 || state.miners.some(cell => !Object.hasOwn(paths, cell))) return 'Invalid miner positions';
  if (state.falls.some(f => !Object.hasOwn(paths, f.cell) || !Number.isInteger(f.at) || f.at < 1 || f.at > DEADLINE)) return 'Invalid rock forecast';
  if (new Set(state.falls.map(f => f.cell)).size !== state.falls.length) return 'Duplicate collapse';
  const moved = state.initialDistance - remaining(state.miners);
  if (!Number.isInteger(state.lastMoved) || state.lastMoved < 0 || state.lastMoved > state.miners.length ||
      !Number.isInteger(moved) || moved < state.lastMoved || moved > state.beat * state.miners.length) return 'Impossible travel distance';
  if (state.result !== outcome(state.miners, state.falls, state.beat)) return 'Inconsistent rescue outcome';
  return null;
}

export function createDevAdapter() {
  return defineWhitebox<State, Action, Event, Checkpoint>({
    id: 'echo-v1', title: '扳道听灯',
    description: '扳动一道空岔或保持原向，回声沿原路引人走一格。矿工踩住的岔无法扳动。十二拍内把三人带出，避开落石和断路。',
    actions: [{
      kind: 'whistle', description: 'Keep the route or turn the lower or upper fork before sounding the whistle',
      example: { kind: 'whistle', decision: 'lower' }, validate,
    }],
    parameters: [intParam('rockDelay', 'Extra beats before each marked cell collapses', ROCK_DELAY.defaultValue, ROCK_DELAY.min, ROCK_DELAY.max)],
    createInitialState(seed, params) {
      const delay = params.rockDelay ?? ROCK_DELAY.defaultValue;
      if (typeof delay !== 'number') throw new TypeError('rockDelay must be a number');
      return createCave(seed, delay);
    },
    legal, applyAction, previewAction, detectAnomaly, heuristic,
    strategy: 'Prioritize miners with the least time to clear a collapse, then pre-align the upper fork for the next deep rescue.',
    isTerminal: state => state.result !== 'playing',
    isWin: state => state.result === 'rescued',
    score: state => (state.initialDistance - remaining(state.miners)) / state.initialDistance,
    resampleHidden: state => state,
    extractCheckpoint: checkpoint,
    summarizeState(state) {
      return {
        ...checkpoint(state), beatsLeft: DEADLINE - state.beat, rockDelay: state.rockDelay,
        initialDistance: state.initialDistance, lastMoved: state.lastMoved,
        locked: ['lower', 'upper'].filter(fork => state.miners.some(cell => cell === fork)),
        route: echo(state, 'hold').route,
        forecast: state.falls.filter(f => f.at > state.beat).map(f => ({ cell: f.cell, inBeats: f.at - state.beat })),
      };
    },
    extractPacing: state => ({
      pressure: pressure(state), output: state.lastMoved,
      burstValue: state.lastMoved, synergyTriggered: state.lastMoved > 1,
    }),
    extractBuildTags(state, history) {
      const tags: string[] = [];
      if (history.some(s => s.lastMoved > 1) || state.lastMoved > 1) tags.push('shared-echo');
      if (history.some(s => s.miners.includes('upper') && s.miners.includes('lower'))) tags.push('double-lock');
      return tags;
    },
    classifyArchetype(state, history) {
      const first = history.find(s => s.miners.includes('exit')) ?? state;
      if (!first.miners.includes('exit')) return null;
      return first.miners[0] === 'exit' ? 'side-first' : 'deep-first';
    },
  });
}
