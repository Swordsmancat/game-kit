import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { advance, launch, LIMIT, type Command, type Flight } from '../core/flight';

export function createSkyPostDevAdapter(): GameAdapter<Flight, Command, never, Flight> {
  const version = '1.1.0';
  return {
    id: 'sky-post', title: '云海信使', gameVersion: version, contentVersion: version,
    modes: ['headless', 'replay'], defaultScenario: 'dusk',
    scenarios: [{ id: 'dusk', origin: 'gameplay', description: '日落前送信到灯塔', defaultSeed: 1, createInitialState: launch }],
    playableLevels: [{ id: 'dusk', scenario: 'dusk', origin: 'gameplay', description: '飞到灯塔' }],
    parameters: { version, parameters: [] }, policies: [], metrics: [],
    actions: [
      { kind: 'hold', description: '按住爬升，每步 20 毫秒', example: { kind: 'hold', ticks: 30 } },
      { kind: 'release', description: '松手滑降，每步 20 毫秒', example: { kind: 'release', ticks: 30 } },
    ],
    isLegalAction: (s, a) => s.phase === 'flight' && (a.kind === 'hold' || a.kind === 'release') &&
      Number.isInteger(a.ticks) && a.ticks >= 1 && a.ticks <= LIMIT - s.tick,
    applyAction: (s, a) => ({ state: advance(s, a), events: [] }),
    summarizeState: s => ({ ...s }), extractCheckpoint: s => s,
    isTerminal: s => s.phase !== 'flight', isWin: s => s.phase === 'delivered',
  };
}
