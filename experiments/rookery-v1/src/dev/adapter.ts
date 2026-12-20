import type { ActionPreview, ActionPreviewDelta } from '@game-kit/plugin-dev-console/pure';
import { defineWhitebox, intParam } from '../../../generation/whitebox';
import { ROCKS, START, WALL_COUNT } from '../core/canyon';
import { INNER, cells, count, occupied, type Action, type Bird, type Cell, type Wall } from '../core/formation';
import {
  REQUIRED, applyAction, initialState, isTerminal, isWin, legal, parseMove, resolveMove, traverse,
  type Event, type State,
} from '../core/rules';
import { heuristic, pressure } from './strategy';

function terrain(wall: Wall) {
  return { rocks: cells(wall.rocks), ice: cells(wall.ice) };
}

type Checkpoint = {
  readonly passed: number;
  readonly flock: readonly Bird[];
  readonly shattered: readonly Cell[];
  readonly outcome: 'arrived' | 'failed' | 'flying';
};

function checkpoint(state: State): Checkpoint {
  return {
    passed: state.passed,
    flock: state.flock,
    shattered: cells(state.shattered),
    outcome: isWin(state) ? 'arrived' : isTerminal(state) ? 'failed' : 'flying',
  };
}

function previewAction(state: State, action: Action): ActionPreview {
  const move = resolveMove(state, action);
  if (typeof move === 'string') return { legal: false, reason: move, deltas: [] };
  const { state: next, events } = traverse(state, move);
  const deltas: ActionPreviewDelta[] = [];
  const chainNodes: { sourceId: string; targetId: string; label: string }[] = [];
  const warnings: string[] = [];
  for (const event of events) {
    switch (event.kind) {
      case 'shift':
        deltas.push({ targetId: event.bird.id, field: 'row', before: event.fromRow, after: event.bird.row });
        break;
      case 'rock':
      case 'blocked': {
        const { id, column, row } = event.bird;
        deltas.push({ targetId: id, field: 'inFlight', before: 1, after: 0, lethal: true, tag: 'negative' });
        const cause = event.kind === 'rock' ? 'rock' : `ice, missing ${event.missing} support`;
        warnings.push(`${id} lost at (${column},${row}): ${cause}`);
        break;
      }
      case 'break': {
        const { column, row, id } = event.bird;
        deltas.push({ targetId: `ice-${column}-${row}`, field: 'intact', before: 1, after: 0, tag: 'synergy' });
        chainNodes.push({ sourceId: event.left, targetId: id, label: 'left wing' },
          { sourceId: event.right, targetId: id, label: 'right wing' });
        break;
      }
      case 'crossed':
        deltas.push({ targetId: 'flock', field: 'passed', before: state.passed, after: next.passed });
        break;
      case 'failed':
        warnings.push(`Flight ends with fewer than ${REQUIRED} birds`);
        break;
      case 'arrived':
        deltas.push({ targetId: 'flock', field: 'arrived', before: 0, after: next.flock.length, tag: 'positive' });
        break;
    }
  }
  return { legal: true, deltas, chainNodes, warnings };
}

function detectAnomaly(state: State): string | null {
  if (!Number.isInteger(state.passed) || state.passed < 0 || state.passed > WALL_COUNT) return 'Invalid crossing count';
  if (state.walls.length !== WALL_COUNT || !Number.isInteger(state.rocksPerWall) ||
      state.rocksPerWall < ROCKS.min || state.rocksPerWall > ROCKS.max) return 'Invalid canyon parameters';
  for (const wall of state.walls) {
    if (!Number.isInteger(wall.rocks) || (wall.rocks & 0xffff) !== wall.rocks || count(wall.rocks) !== state.rocksPerWall ||
        !Number.isInteger(wall.ice) || !wall.ice || (wall.ice & INNER) !== wall.ice || (wall.rocks & wall.ice)) {
      return 'Invalid rock or ice placement';
    }
  }
  const ids = new Set<string>();
  for (const { id, column, row } of state.flock) {
    if (ids.has(id) || !START.some(bird => bird.id === id)) return 'Duplicate or unknown bird';
    ids.add(id);
    if (![column, row].every(value => Number.isInteger(value) && value >= 1 && value <= 4)) return 'Bird outside canyon';
  }
  const mask = occupied(state.flock);
  if (count(mask) !== ids.size) return 'Birds overlap';
  const last = state.walls[state.passed - 1];
  if (!last && ids.size !== START.length) return 'Incomplete starting formation';
  if (mask & (last?.rocks ?? 0)) return 'Bird survived a rock';
  if (state.shattered !== (mask & (last?.ice ?? 0))) return 'Ice crossing mismatch';
  return null;
}

export function createDevAdapter() {
  return defineWhitebox<State, Action, Event, Checkpoint>({
    id: 'rookery-v1',
    title: '夹冰过隙',
    description: '六雁飞越十二面明牌峡壁，至少五只到岸。先撞岩，再由左右紧邻的两翼同时破冰。',
    parameters: [intParam('rocksPerWall', '每面峡壁的岩格数量', ROCKS.defaultValue, ROCKS.min, ROCKS.max)],
    createInitialState(seed, params) {
      return initialState(seed, Number(params.rocksPerWall ?? ROCKS.defaultValue));
    },
    actions: [{
      kind: 'fly',
      description: '直飞 straight，或选第 1 至 4 列整体升降一格，列号从左向右，行号从上向下。',
      example: { kind: 'fly', decision: 'up-3' },
      validate: action => parseMove(action) ? null : 'Expected straight, up-1…up-4, or down-1…down-4',
    }],
    legal, applyAction, isTerminal, isWin, detectAnomaly, previewAction,
    resampleHidden: state => state,
    summarizeState: state => ({
      ...checkpoint(state), required: REQUIRED, rocksPerWall: state.rocksPerWall,
      walls: state.walls.map(terrain), legal: legal(state),
    }),
    extractCheckpoint: checkpoint,
    strategy: '查看三面明牌峡壁，优先保住更多雁，再给下一拍留出更多走法。',
    heuristic,
    score: state => (state.passed / WALL_COUNT) * (state.flock.length / START.length),
    extractPacing: state => ({
      pressure: pressure(state),
      output: state.passed ? state.flock.length : 0,
      synergyTriggered: state.shattered !== 0,
      burstValue: count(state.shattered),
    }),
    extractBuildTags(_state, history) {
      const tags = new Set<string>();
      for (const step of history) {
        if (step.shattered) tags.add(count(step.shattered) === 1 ? '单冰夹击' : '双冰齐破');
      }
      return [...tags];
    },
    classifyArchetype(_state, history) {
      if (history.length < 2) return null;
      let crossings = 0;
      for (const step of history) if (step.shattered) crossings++;
      return crossings * 2 >= history.length - 1 ? '结阵破冰' : '绕冰穿行';
    },
  });
}
