import { isDeepStrictEqual } from 'node:util';

const levels = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
const text = v => typeof v === 'string' && !!v.trim() && v.trim() === v;
const keys = (value, allowed) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).every(k => allowed.includes(k));
const roleDefaults = { play: 'low', review: 'medium', analysis: 'high' };

export function runtime(value) {
  if (!keys(value, ['model', 'effort']) || !text(value.model) || /^unknown$/i.test(value.model) || !levels.includes(value.effort)) {
    throw new Error('需要明确的 model 和 effort，不能用未知档代替实际回执');
  }
  return { model: value.model, effort: value.effort };
}

export function protocolFor({ mode, focus, model, roles = {}, budget, concurrency, count, clock, view }) {
  if (!mode) {
    if ([focus, budget, concurrency, clock, view].some(v => v !== undefined) || Object.keys(roles).length) throw new Error('请先指定 --mode');
    return;
  }
  const defaults = { quick: 8, focused: 20, full: 30 };
  if (!Object.hasOwn(defaults, mode) || !keys(roles, Object.keys(roleDefaults))) throw new Error('未知模式或模型角色');
  if ((mode === 'focused' || focus !== undefined) && !text(focus)) throw new Error('专项试玩须指定 --focus，目标不会下发给盲玩代理');
  budget ??= defaults[mode];
  concurrency ??= Math.min(3, count);
  if (!Number.isSafeInteger(budget) || budget < 1 || budget > (mode === 'quick' ? 8 : 500) ||
      !Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > count) throw new Error('无效输入预算或并发数');
  const requested = {};
  for (const [key, effort] of Object.entries(roleDefaults)) {
    requested[key] = runtime(roles[key] ?? { model, effort });
  }
  if (requested.play.model !== model) throw new Error('试玩模型与 --model 不一致');
  if (clock !== undefined && (!keys(clock, ['time', 'resource']) || !text(clock.time) || !text(clock.resource) || clock.time === clock.resource)) {
    throw new Error('游戏时钟需要两个不同的字段：time（毫秒）和 resource');
  }
  if (view !== undefined && !['raw', 'grid', 'zoom'].includes(view)) throw new Error('视图须为 raw、grid 或 zoom');
  return { mode, focus: focus ?? '', roles: requested, concurrency, budget, view: view ?? 'raw', ...(clock && { clock }) };
}

export function selectRoster(personas, genreId, { mode, preset, includePersonas, personaIds }) {
  if (!mode && !personaIds) return personas.selectPersonaPanelRoster(genreId, { preset, includePersonas });
  if (!mode || preset !== 'standard' || includePersonas.length) throw new Error('--mode 不与 --preset/--include 混用，精确选择请使用 --personas');
  if (!personaIds) return personas.selectPersonaPanelRoster(genreId, mode === 'full' ? { preset: 'standard' } : { count: 3 });
  const count = personaIds.length;
  if (!Array.isArray(personaIds) || new Set(personaIds).size !== count ||
      (mode === 'focused' ? count < 2 || count > 4 : count !== (mode === 'quick' ? 3 : 6))) {
    throw new Error('画像不得重复：quick 3 位、focused 2–4 位、full 6 位');
  }
  const selection = personas.selectPersonaPanelRoster(genreId, { preset: 'full', includePersonas: personaIds });
  const entries = personaIds.map(id => selection.entries.find(e => e.persona.id === id));
  const total = entries.reduce((sum, e) => sum + e.originalWeight, 0);
  return { ...selection, preset: 'custom', entries: entries.map(e => ({ ...e, normalizedWeight: e.originalWeight / total })) };
}

// Only accept a host receipt, never copy the requested level into the result.
export function receipt(reply, requested) {
  if (requested || reply.runtime !== undefined) {
    const actual = runtime(reply.runtime);
    if (requested && !isDeepStrictEqual(actual, requested)) throw new Error(`模型回执不符：请求 ${requested.model}:${requested.effort}，收到 ${actual.model}:${actual.effort}`);
  }
  if (reply.usage !== undefined) {
    const { usage } = reply;
    if (!keys(usage, ['inputTokens', 'outputTokens', 'costUsd']) || !Object.keys(usage).length ||
        Object.entries(usage).some(([key, n]) => n < 0 || !(key === 'costUsd' ? Number.isFinite(n) : Number.isSafeInteger(n)))) {
      throw new Error('usage 只接受非负 inputTokens、outputTokens 和 costUsd');
    }
  }
  return { runtime: reply.runtime, usage: reply.usage };
}

export function studyReady(report) {
  const p = report.protocol;
  if (!p) return true;
  const match = (actual, role) => !!role?.model && levels.includes(role.effort) && isDeepStrictEqual(actual, role);
  return p.roles?.play?.model === report.conditions.model && match(report.analysisRuntime, p.roles?.analysis) &&
    report.runs.every(r => match(r.runtime, p.roles.play) && match(r.reviewRuntime, p.roles.review) &&
      r.concurrency === p.concurrency && r.budget === p.budget);
}

export function validateAnalysis(input, report) {
  if (!keys(input, ['runtime', 'usage', 'summary', 'adjudications', 'recommendations', 'assessments']) || !text(input.summary) ||
      !Array.isArray(input.adjudications) || !Array.isArray(input.recommendations)) throw new Error('分析须有 summary、adjudications 和 recommendations');
  receipt(input, report.protocol?.roles.analysis);
  const seen = new Set();
  for (const row of input.adjudications) {
    const run = report.runs.find(r => r.personaId === row?.personaId);
    const key = `${row?.personaId}:${row?.stepIndex}`;
    if (!keys(row, ['personaId', 'sessionId', 'stepIndex', 'kind', 'reason']) || !run || row.sessionId !== run.sessionId ||
        !run.decisions.some(d => d.stepIndex === row.stepIndex) || !['correct', 'misread', 'misclick', 'unknown'].includes(row.kind) ||
        !text(row.reason) || seen.has(key)) throw new Error(`复核须指向唯一的本次主动操作并注明理由：${key}`);
    seen.add(key);
  }
  const assessments = input.assessments ?? [];
  if (!Array.isArray(assessments)) throw new Error('复测观察必须是数组');
  const expected = new Set((report.protocol?.checks ?? []).flatMap(c => c.personaIds.map(id => JSON.stringify([c.id, id]))));
  for (const a of assessments) {
    const run = report.runs.find(r => r.personaId === a?.personaId);
    if (!keys(a, ['id','personaId','sessionId','stepIndex','passed','reason']) || !run || a.sessionId !== run.sessionId ||
        !expected.delete(JSON.stringify([a.id, a.personaId])) || !text(a.reason) ||
        (a.passed === null ? a.stepIndex != null : typeof a.passed !== 'boolean' ||
          !run.decisions.some(d => d.stepIndex === a.stepIndex && d.observation) ||
          !input.adjudications.some(j => j.sessionId === a.sessionId && j.stepIndex === a.stepIndex && j.kind === 'correct'))) {
      throw new Error('行为判据须指向已复核的本次操作；无机会时 passed 用 null 并说明原因');
    }
  }
  if (expected.size) throw new Error('缺少计划内的复测观察，没机会也需保留');
  const ids = new Set(report.feedback.tasks.map(t => t.id));
  for (const row of input.recommendations) {
    if (!keys(row, ['id', 'action', 'acceptance', 'counterexample']) || !ids.delete(row.id) ||
        ![row.action, row.acceptance, row.counterexample].every(text)) throw new Error('分析建议须指向唯一的已取证任务，包含改动、判据和反例');
  }
}
