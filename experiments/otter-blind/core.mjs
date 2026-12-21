const DIRECTIONS = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

const line = (from, to, y = 2) => Array.from({ length: to - from + 1 }, (_, i) => `${from + i},${y}`);
const key = ([x, y]) => `${x},${y}`;
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const clonePoint = value => [value[0], value[1]];
const canonicalEdge = (a, b) => [key(a), key(b)].sort().join('|');
const has = (list, value) => list.includes(value);

const levels = {
  bridge: [
    { open: line(0, 6), start: [2, 2], helper: [1, 2], goal: [5, 2], wood: ['2,2', '3,2', '4,2', '5,2'] },
    { open: line(0, 7), start: [3, 2], helper: [2, 2], goal: [7, 2], wood: ['3,2', '4,2', '5,2', '6,2', '7,2'] },
    { open: line(0, 6), start: [4, 2], helper: [5, 2], goal: [0, 2], wood: ['4,2', '3,2', '2,2', '1,2', '0,2'] },
  ],
  wave: [
    { open: line(0, 6), start: [2, 2], helper: [1, 2], goal: [5, 2], ttl: 3 },
    { open: line(0, 7), start: [3, 2], helper: [1, 2], goal: [7, 2], ttl: 2 },
    { open: line(0, 6), start: [4, 2], helper: [5, 2], goal: [0, 2], ttl: 2 },
  ],
  shell: [
    { open: line(0, 5), start: [1, 2], helper: [0, 2], goal: [5, 2], shells: [{ x: 1, type: 'A' }], gates: [{ x: 3, type: 'A' }] },
    { open: line(0, 7), start: [1, 2], helper: [0, 2], goal: [7, 2], shells: [{ x: 1, type: 'A' }, { x: 4, type: 'B' }], gates: [{ x: 3, type: 'A' }, { x: 6, type: 'B' }] },
    { open: line(0, 7), start: [2, 2], helper: [1, 2], goal: [7, 2], shells: [{ x: 2, type: 'A' }, { x: 4, type: 'B' }], gates: [{ x: 3, type: 'A' }, { x: 6, type: 'B' }] },
  ],
};

function base(kind, stage) {
  const level = levels[kind][stage];
  return {
    kind,
    stage,
    open: level.open.slice(),
    player: clonePoint(level.start),
    helper: clonePoint(level.helper),
    goal: clonePoint(level.goal),
    moves: 0,
    events: [],
    done: false,
    bridge: kind === 'bridge' ? { wood: level.wood.slice(), edges: [] } : null,
    wave: kind === 'wave' ? { ttl: level.ttl, cells: {} } : null,
    shell: kind === 'shell' ? {
      carry: null,
      shells: level.shells.map(item => ({ ...item, picked: false, placed: false })),
      gates: level.gates.map(item => ({ ...item, open: false })),
    } : null,
  };
}

export function createGame(kind, stage = 0) {
  if (!levels[kind]) throw new Error(`unknown fragment ${kind}`);
  return base(kind, stage);
}

export function ruleText(kind) {
  return {
    bridge: '已知规则：从带木卷的格子跳走时，桥会向身后铺出一格。',
    wave: '已知规则：移动后留下的尾浪只存在两回合，同伴站在尾浪上才会跟进。',
    shell: '已知规则：把拾到的贝壳放下会打开对应的门，门会一直保持打开。',
  }[kind];
}

export function stageText(stage) {
  return ['到达绿色出口，让两个圆点汇合。先观察再行动。', '规则已经公开。请用它完成新的起点和出口。', '规则仍然有效。这一段改变了处境，请自己决定下一步。'][stage];
}

function isOpen(state, position) {
  return has(state.open, key(position));
}

function gateAt(state, position) {
  if (state.kind !== 'shell') return null;
  return state.shell.gates.find(gate => gate.x === position[0] && position[1] === 2) ?? null;
}

function canEnter(state, position) {
  if (!isOpen(state, position)) return false;
  const gate = gateAt(state, position);
  return !gate || gate.open;
}

function event(state, message) {
  state.events = [...state.events.slice(-3), message];
}

function moveHelper(state) {
  const distance = state.player[0] - state.helper[0];
  if (distance === 0) return false;
  const direction = Math.sign(distance);
  const next = [state.helper[0] + direction, state.helper[1]];
  if (!canEnter(state, next)) return false;
  state.helper = next;
  return true;
}

function checkDone(state) {
  if (same(state.player, state.goal) && same(state.helper, state.goal)) {
    state.done = true;
    event(state, '两个圆点已经汇合。');
  }
}

function stepBridge(state, direction) {
  const delta = DIRECTIONS[direction];
  const from = clonePoint(state.player);
  const next = [from[0] + delta[0], from[1] + delta[1]];
  if (!delta || !canEnter(state, next)) {
    event(state, '这一步走不通。');
    return state;
  }
  state.player = next;
  state.moves += 1;
  if (has(state.bridge.wood, key(from))) {
    const behind = [from[0] - delta[0], from[1] - delta[1]];
    if (isOpen(state, behind)) {
      const edge = canonicalEdge(from, behind);
      if (!has(state.bridge.edges, edge)) state.bridge.edges.push(edge);
      event(state, '身后出现了一段可通行的连接。');
    }
  }
  if (moveHelper(state)) event(state, '同伴沿着刚才留下的连接靠近了一格。');
  checkDone(state);
  return state;
}

function stepWave(state, direction) {
  const delta = DIRECTIONS[direction];
  const from = clonePoint(state.player);
  const next = [from[0] + delta[0], from[1] + delta[1]];
  if (!delta || !canEnter(state, next)) {
    event(state, '这一步走不通。');
    return state;
  }
  state.player = next;
  state.moves += 1;
  state.wave.cells[key(from)] = state.wave.ttl;
  let followed = false;
  if ((state.wave.cells[key(state.helper)] ?? 0) > 0) followed = moveHelper(state);
  for (const cell of Object.keys(state.wave.cells)) {
    state.wave.cells[cell] -= 1;
    if (state.wave.cells[cell] <= 0) delete state.wave.cells[cell];
  }
  event(state, followed ? '同伴踩上波纹，跟进了一格。' : '身后留下了短暂的波纹。');
  checkDone(state);
  return state;
}

function stepShell(state, direction) {
  const delta = DIRECTIONS[direction];
  const next = [state.player[0] + delta[0], state.player[1] + delta[1]];
  if (!delta || !canEnter(state, next)) {
    event(state, '这一步走不通。');
    return state;
  }
  state.player = next;
  state.moves += 1;
  if (moveHelper(state)) event(state, '同伴沿着打开的道路靠近了一格。');
  checkDone(state);
  return state;
}

export function stepGame(current, direction) {
  if (current.done) return current;
  const state = structuredClone(current);
  if (state.kind === 'bridge') return stepBridge(state, direction);
  if (state.kind === 'wave') return stepWave(state, direction);
  return stepShell(state, direction);
}

export function actGame(current) {
  if (current.done || current.kind !== 'shell') return current;
  const state = structuredClone(current);
  const here = state.player[0];
  if (state.shell.carry === null) {
    const shell = state.shell.shells.find(item => item.x === here && !item.picked && !item.placed);
    if (!shell) {
      event(state, '这里没有可以带走的东西。');
      return state;
    }
    shell.picked = true;
    state.shell.carry = shell.type;
    event(state, `拾起了 ${shell.type} 贝壳。`);
    return state;
  }
  const carried = state.shell.shells.find(item => item.picked && !item.placed && item.type === state.shell.carry);
  carried.placed = true;
  const type = state.shell.carry;
  state.shell.carry = null;
  let opened = 0;
  for (const gate of state.shell.gates) {
    if (gate.type === type) {
      gate.open = true;
      opened += 1;
    }
  }
  event(state, opened ? `${type} 贝壳被留下，远处的门亮了。` : `${type} 贝壳被留下了。`);
  if (moveHelper(state)) event(state, '同伴沿着打开的道路靠近了一格。');
  checkDone(state);
  return state;
}

export function resetGame(kind, stage) {
  return createGame(kind, stage);
}

export function cellKey(position) {
  return key(position);
}

export function edgeKey(a, b) {
  return canonicalEdge(a, b);
}
