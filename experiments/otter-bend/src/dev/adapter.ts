import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { bends } from '../core/bends';
import { jump, landing, start, turns, type Crossing, type Direction } from '../core/crossing';

export function createOtterBendDevAdapter(): GameAdapter<Crossing, { kind: Direction }, never, Crossing> {
  const version = '1.0.0';
  const scenarios = bends.map((bend, level) => ({
    id: `bend-${level + 1}`, origin: 'gameplay' as const, description: bend.name,
    defaultSeed: 1, createInitialState: () => start(level),
  }));
  return {
    id: 'otter-bend', title: '等等小獭', gameVersion: version, contentVersion: version,
    modes: ['headless', 'replay'], defaultScenario: scenarios[0]!.id, scenarios,
    playableLevels: scenarios.map(({ id, description, origin }) => ({ id, description, origin, scenario: id })),
    parameters: { version, parameters: [] }, policies: [], metrics: [],
    actions: turns.map(kind => ({ kind, description: `向${({ L: '左', R: '右', U: '上', D: '下' })[kind]}跳`, example: { kind } })),
    isLegalAction: (s, a) => s.phase === 'playing' && turns.includes(a.kind) && landing(s, a.kind) !== undefined,
    applyAction: (s, a) => ({ state: jump(s, a.kind), events: [] }),
    summarizeState: s => ({ ...s }), extractCheckpoint: s => s,
    isTerminal: s => s.phase !== 'playing', isWin: s => s.phase === 'home',
  };
}
