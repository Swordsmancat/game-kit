import { defineWhitebox } from '../generation/whitebox';
import type { Rules, Analysis } from './game';

type Choice = { kind: string; decision: string };
type Brief = { id: string; name: string; prompt: string };

/** The simulation consumes the same rules object used by the server. Only instrumentation is separate. */
export function adapt<S>(brief: Brief, rules: Rules<S>, tools: { analysis: Analysis<S>; family(move: string): string },
  examples: ReadonlyMap<string, string>) {
  const { analysis, family } = tools;
  const choice = (decision: string): Choice => ({ kind: family(decision), decision });
  const combo = (s: S) => analysis.pacing(s).synergyTriggered;
  return defineWhitebox<S, Choice, never, S>({
    id: brief.id, title: brief.name, description: brief.prompt, parameters: [],
    createInitialState: rules.start,
    actions: Array.from(examples, ([kind, move]) => ({
      kind, description: `${brief.name} · ${kind}`, example: choice(move),
      validate: action => typeof action.decision === 'string' && family(action.decision) === kind ? null : '无效操作',
    })),
    legal: state => rules.moves(state).map(choice),
    applyAction: (state, action) => ({ state: rules.apply(state, action.decision), events: [] }),
    summarizeState: state => ({ progress: analysis.progress(state), ...analysis.pacing(state), end: rules.end(state) }),
    extractCheckpoint: state => state,
    isWin: state => rules.end(state)?.won === true,
    isTerminal: state => rules.end(state) !== null,
    score: analysis.progress,
    strategy: '仅根据当前可见信息选择动作',
    heuristic(state) {
      const decision = analysis.strategy(state);
      if (decision === null && rules.end(state)) return null;
      if (decision === null || !rules.moves(state).includes(decision)) throw Error(`${brief.id}: invalid strategy move ${decision}`);
      return choice(decision);
    },
    detectAnomaly: analysis.anomaly,
    resampleHidden: analysis.redraw,
    previewAction(state, { decision }) {
      if (!rules.moves(state).includes(decision)) return { legal: false, reason: '当前不可选', deltas: [] };
      const sample = analysis.redraw(state, 1);
      const next = rules.apply(sample, decision);
      return { legal: true, warnings: ['隐藏信息按抽样估计'], deltas: [
        { targetId: brief.id, field: '进度', before: analysis.progress(sample), after: analysis.progress(next) },
        { targetId: brief.id, field: '压力', before: analysis.pacing(sample).pressure, after: analysis.pacing(next).pressure },
      ] };
    },
    extractPacing(state) {
      const sample = analysis.pacing(state);
      return { ...sample, burstValue: sample.output };
    },
    extractBuildTags: (_state, history) => history.some(combo) ? ['触发联动'] : [],
    classifyArchetype: (_state, history) => history.some(combo) ? '触发联动' : '未触发联动',
  });
}
