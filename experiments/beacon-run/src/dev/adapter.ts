import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { initialState, legal, step, type Action, type State, type TideEvent } from '../core/game';
import { content } from './content';

export function createBeaconRunDevAdapter(): GameAdapter<State, Action, TideEvent, State> {
  const version = '1.0.0';
  return {
    id: 'beacon-run', title: '守潮灯塔', gameVersion: version, contentVersion: version, content,
    modes: ['headless', 'replay'], defaultScenario: 'harbor',
    scenarios: [{ id: 'harbor', origin: 'gameplay', description: '守住三条航道', defaultSeed: 1, createInitialState: () => initialState() }],
    playableLevels: [{ id: 'harbor', scenario: 'harbor', origin: 'gameplay', description: '潮尽时保住至少一盏灯' }],
    parameters: { version, parameters: [] }, policies: [], metrics: [],
    actions: [
      { kind: 'fire', description: '向左、中、右航道（0、1、2）开火，敌人前进一格', example: { kind: 'fire', lane: 1 } },
      { kind: 'equip', description: '换上已解锁武器，不推进潮汐', example: { kind: 'equip', id: 'bell' } },
    ],
    isLegalAction: (state, action) => legal(state, action),
    applyAction(state, action) {
      const next = step(state, action);
      return { state: next, events: next.events };
    },
    summarizeState: state => ({ ...state }), extractCheckpoint: state => state,
    isTerminal: state => state.phase !== 'playing', isWin: state => state.phase === 'won',
  };
}
