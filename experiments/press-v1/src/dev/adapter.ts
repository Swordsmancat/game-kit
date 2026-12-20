import { defineWhitebox, intParam } from '../../../generation/whitebox';
import { deadline, isTerminal, isWin, progress, type Action, type Event, type State } from '../core/model';
import { createInitialState } from '../core/orders';
import { applyAction, legal, validDecision } from '../core/rules';
import { detectAnomaly, extractPacing, minimumBeats, technique } from './observations';
import { heuristic } from './policy';
import { previewAction } from './preview';

type Checkpoint = State & {
  readonly status: 'delivered' | 'expired' | 'printing';
  readonly minimumBeats: number;
};

function checkpoint(state: State): Checkpoint {
  return {
    ...state, status: isWin(state) ? 'delivered' : isTerminal(state) ? 'expired' : 'printing',
    minimumBeats: minimumBeats(state),
  };
}

function actionSpec(example: Action, description: string) {
  return {
    kind: example.kind, description, example,
    validate(action: Readonly<Record<string, unknown>>) {
      return action.kind === example.kind && validDecision(example.kind, action.decision) ? null : '无效的机位或铅字';
    },
  };
}

export function createDevAdapter() {
  return defineWhitebox<State, Action, Event, Checkpoint>({
    id: 'press-v1', title: '隔栏偷字',
    description: '两栏各十二字。每压回手抄对栏头字焊尾，最长三字。限拍印完两栏并撕净红纸。',
    parameters: [intParam('beatLimit', '交稿前可用拍数', deadline.standard, deadline.min, deadline.max)],
    createInitialState: (seed, params) => createInitialState(seed, Number(params.beatLimit ?? deadline.standard)),
    actions: [
      actionSpec({ kind: 'press', decision: 'left' }, '用栏头对应的铅串顺印，首错起留红纸堵栏'),
      actionSpec({ kind: 'tear', decision: 'right' }, '撕净该栏红纸，保留铅串'),
      actionSpec({ kind: 'trim', decision: '水' }, '从指定铅串剪掉一个尾字'),
    ],
    legal, applyAction, isTerminal, isWin, detectAnomaly, previewAction, extractPacing,
    resampleHidden: state => state,
    summarizeState: checkpoint, extractCheckpoint: checkpoint, score: progress,
    heuristic, strategy: '比较未来三拍的净进度，计入撕纸成本，优先保留能再用的连字。',
    extractBuildTags(_state, history) {
      const { cuts, tears, longest } = technique(history);
      const tags: string[] = [];
      if (longest >= 2) tags.push(longest === 3 ? '三字连印' : '双字连印');
      if (cuts) tags.push('剪尾');
      if (tears) tags.push('撕纸');
      return tags;
    },
    classifyArchetype(_state, history) {
      const { cuts, tears, longest } = technique(history);
      if (cuts || tears) return cuts > tears ? '剪短重配' : tears > cuts ? '保词撕纸' : '剪撕并用';
      return longest >= 2 ? '整词顺印' : null;
    },
  });
}
