import { defineWhitebox, intParam } from '../../../generation/whitebox';
import {
  applyAction, controls, legal, LIMIT, MARKS, ORDER, outcome, STACKS, validControl,
  type Action, type Event, type State,
} from '../core/kiln';
import { loadKiln } from '../core/load';
import { checkpoint, detectAnomaly, pacing, previewAction, type Checkpoint } from './observations';
import { heuristic, litMarks } from './strategy';

export function createDevAdapter() {
  return defineWhitebox<State, Action, Event, Checkpoint>({
    id: 'kiln-v1', title: '同开一扇风门',
    description: '每摞从底向上，火印从左到右。文武火全窑同烧，满三印再烧即裂。开门收红坯，其余退一印。交七件收窑。',
    parameters: [intParam('stepLimit', '整窑可用步数，点火与开风门各耗一步', LIMIT.default, LIMIT.min, LIMIT.max)],
    createInitialState(seed, params) {
      const limit = params.stepLimit ?? LIMIT.default;
      if (typeof limit !== 'number') throw new TypeError('步数须为整数');
      return loadKiln(seed, limit);
    },
    actions: [{ kind: 'kiln', description: '全窑选文火、武火或开风门', example: controls[0],
      validate: action => validControl(action) ? null : '选择文火、武火或开风门' }],
    legal, applyAction, previewAction, detectAnomaly,
    isWin: s => outcome(s) === 'fulfilled',
    isTerminal: s => outcome(s) !== 'firing',
    resampleHidden: s => s,
    summarizeState: s => ({ ...checkpoint(s), remaining: s.stepLimit - s.steps, target: ORDER }),
    extractCheckpoint: checkpoint,
    score: s => s.delivered >= ORDER ? 1 : (s.delivered + litMarks(s) / (STACKS * (MARKS + 1))) / ORDER,
    strategy: '预排到下一次开门，优先同收多件，兼顾退印、裂坯和剩步。',
    heuristic,
    extractPacing: pacing,
    extractBuildTags(state, history) {
      const tags: string[] = [];
      if (state.lastBatch >= 2 || history.some(s => s.lastBatch >= 2)) tags.push('同拍出窑');
      if (state.cracked) tags.push('裂坯');
      return tags;
    },
    classifyArchetype(state, history) {
      const peak = history.reduce((max, s) => Math.max(max, s.lastBatch), state.lastBatch);
      if (!peak) return null;
      return peak === STACKS ? '三摞齐收' : peak === 2 ? '双摞并收' : '单件出窑';
    },
  });
}
