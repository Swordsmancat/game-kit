export const wall = { x: 300, top: 150, bottom: 290 };
const initial = () => ({ path: [], active: false, collision: false, landing: null, cancelled: 0, releases: 0 });

// The disc follows the pointer up to the wall. Releasing launches it to the right,
// one pixel per three milliseconds of charge, with the same swept collision rule.
function advance(state, point) {
  if (state.collision) return state;
  const from = state.path.at(-1);
  const t = (wall.x - from.x) / (point.x - from.x);
  const y = from.y + t * (point.y - from.y);
  const collision = t >= 0 && t <= 1 && y >= wall.top && y <= wall.bottom;
  return { ...state, collision, path: [...state.path, collision ? { x: wall.x, y } : point] };
}

function apply(state, action) {
  const { kind, x, y } = action;
  if (kind === 'start' && !state.active) {
    return { ...state, active: true, path: [{ x, y }], collision: false, landing: null };
  }
  if (!state.active) throw new Error('No active pointer');
  if (kind === 'cancel') return { ...state, active: false, cancelled: state.cancelled + 1 };
  if (kind === 'move') return advance(state, { x, y });
  if (kind !== 'release') throw new Error('Invalid drag');
  const distance = Math.min(240, Math.floor(action.heldMs / 3));
  const end = advance(advance(state, { x, y }), { x: x + distance, y });
  return { ...end, active: false, landing: end.path.at(-1), releases: state.releases + 1 };
}

export const adapter = {
  id: 'gesture-track', title: 'Gesture track', gameVersion: '1', contentVersion: '1', modes: ['headless', 'replay'],
  defaultScenario: 'wall', scenarios: [{ id: 'wall', description: 'Drag past a wall', origin: 'gameplay', defaultSeed: 101, createInitialState: initial }],
  parameters: { version: '1', parameters: [] }, policies: [], metrics: [],
  actions: ['start', 'move', 'release', 'cancel'].map(kind => ({ kind, description: kind, example: { kind } })),
  applyAction: (state, action) => ({ state: apply(state, action), events: [] }),
  summarizeState: state => state,
  extractCheckpoint: state => state,
};
