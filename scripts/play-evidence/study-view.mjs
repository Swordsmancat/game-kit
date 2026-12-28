import { isDeepStrictEqual } from 'node:util';
import { check, text } from './fun-trace.mjs';
import { digest } from './measurements.mjs';

function publicStep(step) {
  check(Array.isArray(step.offered) && step.offered.every(a => typeof a === 'string'), '缺少公开动作');
  return { seq: step.seq, visible: step.visible ?? null, offered: step.offered };
}

function locate(input, { runId, stepSeq } = {}) {
  check(Array.isArray(input?.runs), '研究输入缺少 runs');
  const index = input.runs.findIndex(r => runId === undefined ? r.steps?.some(s => s.offered?.length > 1) : r.id === runId);
  const run = input.runs[index];
  check(run && Array.isArray(run.steps) && !input.runs.some((r, i) => i !== index && r.id === run.id), '需要唯一有效的开局');
  const seq = stepSeq ?? run.branch?.seq ?? run.steps.findIndex(s => s.offered.length > 1);
  check(Number.isSafeInteger(seq) && seq >= 0 && run.steps[seq], '指定选择步骤不存在');
  for (let i = 0; i <= seq; i++) {
    const s = run.steps[i];
    check(s?.seq === i && (!i || run.steps[i - 1].next === s.checkpoint), '选择前轨迹不连续');
  }
  return { index, run, seq };
}

// One cut per packet. Another branch or a later decision could disclose the answer.
export function studyDecisionPreview(input, options) {
  const { index, run, seq } = locate(input, options);
  const prefix = run.steps.slice(0, seq).map(s => ({ ...publicStep(s), action: s.action, accepted: s.accepted }));
  const decision = publicStep(run.steps[seq]);
  const previewSha256 = digest(JSON.stringify([input.game, run.build ?? input.build, run.id, index, prefix, decision]));
  return { previewSha256, prefix, decision, limit: '仅含项目声明的公开信息和此前输入。未核实玩家是否注意到线索。' };
}

export function revealDecision(input, options = {}) {
  const { index, run, seq } = locate(input, options);
  const step = run.steps[seq], prediction = options.prediction;
  let review = null;
  if (prediction) {
    const { previewSha256 } = studyDecisionPreview(input, options);
    check(prediction.previewSha256 === previewSha256, '预测与选择前材料不匹配');
    const { intent, action, expected, disconfirm, cues } = prediction;
    if (intent !== null) text(intent, 'intent');
    if (expected !== null) text(expected, 'expected');
    text(disconfirm, 'disconfirm');
    check(action === null || step.offered.includes(action), '预测动作不在公开选项中');
    check(Array.isArray(cues) && cues.every(i => Number.isSafeInteger(i) && i >= 0 && i <= seq && run.steps[i].visible != null), '预测线索必须来自当时或此前的可见步骤');
    review = { previewSha256, intent, action, expected, disconfirm, cues,
      matchesAction: action === null ? null : action === step.action && step.accepted };
  }
  const next = run.steps[seq + 1];
  const alternatives = [];
  for (const other of input.runs) {
    if (other.rootId !== run.rootId || other.branch?.seq !== seq || (other.build ?? input.build) !== (run.build ?? input.build) ||
        !['won', 'lost', 'natural'].includes(other.end)) continue;
    const option = other.steps[seq];
    if (!option?.accepted || !step.offered.includes(option.action) || option.action === step.action || option.checkpoint !== step.checkpoint ||
        !isDeepStrictEqual(option.visible, step.visible) || !isDeepStrictEqual(option.offered, step.offered)) continue;
    let samePrefix = true;
    for (let i = 0; i < seq; i++) if (!isDeepStrictEqual(run.steps[i], other.steps[i])) { samePrefix = false; break; }
    if (samePrefix) alternatives.push({ runId: other.id, action: option.action, cost: option.cost, outcome: option.outcome, end: other.end });
  }
  const clips = run.episodes?.filter(e => e.stepSeq === seq && e.clock === 'presentation').map(e => e.sourceRef) ?? [];
  return { build: run.build ?? input.build, rootId: run.rootId, runId: run.id, split: run.split, origin: run.origin,
    policy: run.policy, actor: step.actor ?? run.actor ?? (input.search?.order ? 'script' : 'unknown'),
    evidenceRef: `runs[${index}].steps[${seq}]`, decision: publicStep(step), review, clips, alternatives,
    actual: { action: step.action, accepted: step.accepted, cost: step.cost ?? null, outcome: step.outcome ?? null,
      milestones: step.milestones ?? [], results: step.results ?? null },
    next: next ? publicStep(next) : null, end: run.end };
}
