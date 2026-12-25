export function createGameDevAdapter() {
  return {
    id: 'harbor', title: 'Harbor', gameVersion: '1', contentVersion: 'map-2', modes: ['headless', 'replay'],
    defaultScenario: 'dock', scenarios: [{ id: 'dock', description: 'Ship a parcel', origin: 'gameplay', defaultSeed: 101,
      createInitialState: () => ({ stop: 'dock', coins: 5, trips: 0 }) }],
    parameters: { version: '1', parameters: [] }, policies: [], metrics: [],
    actions: ['board', 'sail', 'row', 'express'].map(kind => ({ kind, description: kind, example: { kind } })),
    applyAction(state, { kind }) {
      if (kind === 'board' && state.stop === 'dock') return { state: { ...state, stop: 'boat' }, events: [] };
      if (state.stop !== 'boat') throw new Error('Board first');
      return { state: { stop: 'island', coins: state.coins - (kind === 'row' ? 0 : 2), trips: state.trips + 1 }, events: [] };
    },
    summarizeState: state => state, extractCheckpoint: state => state,
  };
}
