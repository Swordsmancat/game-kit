import type { Ending, Rules } from '../../../../game';

export const size = 6;
export const capacity = size * size;
export const limit = 12;
export const right = 1;
export const down = 2;
export const fresh = 4;

interface Garden {
  readonly flowers: string;
  readonly bees: string;
}

const first: Garden = {
  flowers: 'rryybb' + 'rybbyy' + 'ybbyrr' + 'ybyrrb' + 'byrrby' + 'byrbyy',
  bees: 'rbbyry' + 'rbbyrb',
};

export interface Flight {
  readonly bee: number;
  readonly paths: readonly number[];
  readonly count: number;
}

export interface State extends Garden {
  readonly bloomed: readonly boolean[];
  readonly sent: number;
  readonly total: number;
  readonly best: number;
  readonly changesLeft: number;
  readonly guide: boolean;
  readonly preview: Flight | null;
  readonly last: Flight | null;
}

export const actions: readonly string[] = Array.from({ length: size * 2 }, (_, i) => `bee-${i}`);

// Every route to (x,y) takes x+y minus the source diagonal, plus one beat.
// A row-major sweep therefore collects every arrival before resolving the cell.
function trace(garden: Garden, bloomed: readonly boolean[], bee: number, paths: number[]): number {
  paths.fill(0);
  const firstCell = bee < size ? bee * size : bee - size;
  paths[firstCell] = bee < size ? right : down;
  const pollen = garden.bees[bee];
  let count = 0;
  for (let i = firstCell; i < capacity; i++) {
    let directions = paths[i]!;
    if (!directions) continue;
    if (!bloomed[i]) {
      paths[i] = directions | fresh;
      count++;
      if (garden.flowers[i] !== pollen) continue;
      directions = right | down;
    }
    if ((directions & right) && i % size < size - 1) paths[i + 1] = paths[i + 1]! | right;
    if ((directions & down) && i + size < capacity) paths[i + size] = paths[i + size]! | down;
  }
  return count;
}

function bloom(bloomed: boolean[], paths: readonly number[]) {
  for (let i = 0; i < capacity; i++) {
    if (paths[i]! & fresh) bloomed[i] = true;
  }
}

function solvable(garden: Garden): boolean {
  const opened = new Array<boolean>(capacity).fill(false);
  let bestPath = new Array<number>(capacity);
  let trial = new Array<number>(capacity);
  let remaining = capacity;
  for (let turn = 0; turn < limit; turn++) {
    let best = 0;
    for (let bee = 0; bee < actions.length; bee++) {
      const count = trace(garden, opened, bee, trial);
      if (count === remaining) return true;
      if (count <= best) continue;
      best = count;
      const spare = bestPath;
      bestPath = trial;
      trial = spare;
    }
    bloom(opened, bestPath);
    remaining -= best;
  }
  return false;
}

function generate(seed: number): Garden {
  let cursor = seed >>> 0;
  function colors(length: number) {
    let result = '';
    for (let i = 0; i < length; i++) {
      cursor = (Math.imul(cursor, 1664525) + 1013904223) >>> 0;
      result += 'ryb'[Math.floor(cursor * 3 / 4294967296)]!;
    }
    return result;
  }
  for (;;) {
    const garden = { flowers: colors(capacity), bees: colors(actions.length) };
    if (solvable(garden)) return garden;
  }
}

function end(state: State): Ending | null {
  const won = state.total === capacity;
  if (!won && state.sent < limit) return null;
  return {
    won,
    title: won ? '整座花园都开花了！' : '派送次数用完了',
    detail: `派送 ${state.sent} 次，盛开 ${state.total} 朵，${won ? '花海升上了彩虹' : `还剩 ${capacity - state.total} 朵花苞`}。最大连锁 ${state.best} 朵。`,
    score: state.total,
    chain: { label: '最大连锁', value: state.best, unit: '朵' },
  };
}

function available(state: State, bee: number): boolean {
  if (state.preview && !state.changesLeft) return state.preview.bee === bee;
  const start = bee < size ? bee * size : bee - size;
  const stride = bee < size ? 1 : size;
  for (let i = 0; i < size; i++) {
    if (!state.bloomed[start + i * stride]) return true;
  }
  return false;
}

export const rules: Rules<State> = {
  start(seed) {
    return {
      ...(seed === 0 ? first : generate(seed)),
      bloomed: new Array<boolean>(capacity).fill(false), sent: 0, total: 0, best: 0,
      // Keep one preview and one confirmation available for every delivery.
      changesLeft: 40 - 2 * limit,
      guide: seed === 0, preview: null, last: null,
    };
  },
  moves(state) {
    if (end(state)) return [];
    return actions.filter((_, bee) => available(state, bee));
  },
  apply(state, move) {
    const bee = actions.indexOf(move);
    if (bee < 0 || end(state) || !available(state, bee)) return state;
    const flight = state.preview;
    if (!flight || flight.bee !== bee) {
      const paths = new Array<number>(capacity);
      const count = trace(state, state.bloomed, bee, paths);
      return {
        ...state, preview: { bee, paths, count }, last: null,
        changesLeft: state.changesLeft - (flight ? 1 : 0), guide: false,
      };
    }
    const bloomed = state.bloomed.slice();
    bloom(bloomed, flight.paths);
    return {
      ...state, bloomed, preview: null, last: flight, sent: state.sent + 1,
      total: state.total + flight.count, best: Math.max(state.best, flight.count),
    };
  },
  end,
};
