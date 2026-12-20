import { defineWhitebox, intParam } from '../../../generation/whitebox';
import { byDecision, count, junction, label, strokes } from '../core/crown';
import {
  advance, applyAction, blocked, fits, frostDays, goal, initial, legal, terminal, win,
  type Action, type Event, type State,
} from '../core/game';
import { anomaly, buildTags, heuristic, pacing } from './strategy';

function labels(mask: number, width: 4 | 5) {
  const result: string[] = [];
  for (; mask; mask &= mask - 1) {
    const bit = 31 - Math.clz32(mask & -mask);
    result.push(label(junction(bit % width, Math.floor(bit / width))));
  }
  return result;
}

interface Checkpoint {
  readonly day: number;
  readonly frostDays: number;
  readonly goal: number;
  readonly fruit: number;
  readonly enclosed: number;
  readonly outcome: 'harvest' | 'frost' | 'growing';
  readonly flowers: readonly string[];
  readonly ripe: readonly string[];
  readonly buds: readonly string[];
  readonly branches: readonly string[];
}

function checkpoint(s: State): Checkpoint {
  return {
    day: s.day, frostDays: s.frostDays, goal, fruit: count(s.fruit), enclosed: s.enclosed,
    outcome: win(s) ? 'harvest' : terminal(s) ? 'frost' : 'growing',
    flowers: labels(s.flowers, 4), ripe: labels(s.fruit, 4), buds: labels(s.buds, 5),
    branches: s.branches.flatMap((present, i) => present ? [strokes[i]!.decision] : []),
  };
}

function longGrafts(s: State) {
  if (terminal(s)) return [];
  const choices: string[] = [];
  for (const stroke of strokes) {
    if (stroke.second !== undefined && fits(s, stroke)) choices.push(stroke.decision);
  }
  return choices;
}

export function createDevAdapter() {
  return defineWhitebox<State, Action, Event, Checkpoint>({
    id: 'graft-v1', title: '一枝两圈',
    description: '每天嫁接一枝，封住独花结金果，果圈边的芽能直伸两格。霜降前挂满八果。',
    actions: [{
      kind: 'graft', description: '从已有枝节直接一格，或从绿芽直接两格。端点从左到右或从上到下书写。',
      example: { kind: 'graft', decision: 'B2-B3' },
      validate: action => typeof action.decision === 'string' && byDecision.has(action.decision)
        ? null : '请选择树冠内相距一格或两格的同排或同列枝节',
    }],
    parameters: [intParam('frostDays', '第几天嫁接结算后霜降', frostDays.default, frostDays.min, frostDays.max)],
    createInitialState(seed, params) {
      return initial(seed, Number(params.frostDays ?? frostDays.default));
    },
    applyAction, legal, isTerminal: terminal, isWin: win,
    score: s => count(s.fruit),
    strategy: '优先隔开同圈多花，再从芽伸长、封漏口，避开没有花的空圈。',
    heuristic, detectAnomaly: anomaly, extractCheckpoint: checkpoint,
    extractPacing: pacing, extractBuildTags: buildTags,
    classifyArchetype(s, history) {
      const tags = buildTags(s, history);
      return tags.length ? tags.join('+') : 'single-edge';
    },
    resampleHidden: s => s,
    summarizeState(s) {
      return {
        ...checkpoint(s), coordinates: 'A1 至 E5 为枝节，花格以左上角枝节命名。',
        zones: s.zones.map(zone => ({
          cells: labels(zone.cells, 4), flowers: labels(zone.flowers, 4),
          leaks: zone.leaks.map(edge => strokes[edge]!.decision),
        })),
        longGrafts: longGrafts(s),
      };
    },
    previewAction(s, action) {
      const reason = blocked(s, action);
      if (reason) return { legal: false, reason, deltas: [] };
      const next = advance(s, byDecision.get(action.decision)!);
      const warnings: string[] = [];
      for (const zone of next.zones) {
        if (!zone.flowers || (zone.flowers & next.fruit)) continue;
        const flowers = labels(zone.flowers, 4).join('、');
        warnings.push(zone.leaks.length
          ? `${flowers} 通向冠外，漏口 ${zone.leaks.map(edge => strokes[edge]!.decision).join('、')}`
          : `${flowers} 同圈，须隔开`);
      }
      if (terminal(next) && !win(next)) warnings.push(`霜降，还差 ${goal - count(next.fruit)} 果`);
      return {
        legal: true, warnings,
        deltas: [
          { targetId: 'season', field: 'daysLeft', before: s.frostDays - s.day, after: s.frostDays - next.day },
          { targetId: 'tree', field: 'fruit', before: count(s.fruit), after: count(next.fruit),
            tag: pacing(next).synergyTriggered ? 'synergy' : next.last!.ripened ? 'positive' : undefined },
          ...labels(next.buds & ~s.buds, 5).map(targetId => ({ targetId, field: 'bud', before: 0, after: 1 })),
          ...labels(s.buds & ~next.buds, 5).map(targetId => ({ targetId, field: 'bud', before: 1, after: 0 })),
        ],
        chainNodes: [
          ...labels(next.last!.ripened, 4).map(targetId => ({ sourceId: action.decision, targetId, label: '结金果' })),
          ...longGrafts(next).map(targetId => ({ sourceId: action.decision, targetId, label: '明日可直伸' })),
        ],
      };
    },
  });
}
