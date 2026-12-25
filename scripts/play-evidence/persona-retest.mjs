import { appendFileSync, existsSync, mkdirSync, readFileSync, rmdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { readJson, saveJson } from './evidence.mjs';
import { conditionKeys, digest } from './persona-evidence.mjs';

export const retestUsage = 'node scripts/play-evidence/persona-panel.mjs retest --before REPORT --after REPORT --plan FILE --history FILE [--out NEW_FILE]';

const text = v => typeof v === 'string' && v.trim().length > 0;
const known = v => text(v) && v.trim() === v && !/^unknown$/i.test(v);
const positive = v => Number.isSafeInteger(v) && v > 0;
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const hash = value => digest(JSON.stringify(value, (_, v) => object(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v));
const byPersona = (a, b) => a.personaId < b.personaId ? -1 : a.personaId > b.personaId ? 1 : 0;
const stepKey = (id, step) => JSON.stringify([id, step]);

function check(ok, message) {
  if (!ok) throw new Error(message);
}

// This file is an analysis input only. Never send a criterion to the playing controller.
export function criteria(plan) {
  check(object(plan) && Object.keys(plan).length === 1 && Array.isArray(plan.issues) && plan.issues.length,
    '复测计划须包含非空的 issues 数组');
  const ids = new Set();
  for (const row of plan.issues) {
    check(object(row) && known(row.id) && !ids.has(row.id) && ['fix', 'protect'].includes(row.kind) &&
      Array.isArray(row.personaIds) && row.personaIds.length && row.personaIds.every(known) && new Set(row.personaIds).size === row.personaIds.length &&
      (Object.keys(row).length === 4 && known(row.criterion) || Object.keys(row).length === 7 &&
        [row.stage, row.target, row.expectation].every(known) && typeof row.matchedExpectation === 'boolean'),
    '每项须指定唯一 id、kind（fix/protect）、不重复的 personaIds 和行为判据 criterion，或精确操作条件');
    row.personaIds.sort();
    ids.add(row.id);
  }
  return plan.issues;
}

function deliberate(action) {
  if (!object(action)) return false;
  switch (action.kind) {
    case 'click': case 'mouseDown': case 'mouseUp':
      return [undefined, 'left', 'right', 'middle'].includes(action.button) &&
        ((action.kind !== 'click' && action.x === undefined && action.y === undefined) ||
          [action.x, action.y].every(n => Number.isFinite(n) && n >= 0));
    case 'press': case 'keyDown': case 'keyUp': return text(action.key);
    case 'wheel': return Number.isFinite(action.dx) && Number.isFinite(action.dy);
    default: return false;
  }
}

function validTrajectory(run) {
  const { durationMs, actions, budget, stages, decisions, waits, moves } = run;
  if (run.independent !== true || run.captureError || !known(run.sessionId) || !known(run.trajectoryId) ||
      !['voluntary', 'satisfied', 'budget', 'prompted', 'unknown'].includes(run.stopReason) ||
      !Number.isFinite(durationMs) || durationMs <= 0 || !positive(actions) || !positive(budget) || actions > budget ||
      !Array.isArray(decisions) || decisions.length !== actions || !Array.isArray(stages) || !stages.every(text)) return false;
  let total = budget;
  if (waits !== undefined || moves !== undefined) {
    if (![waits, moves].every(n => Number.isSafeInteger(n) && n >= 0)) return false;
    total = actions + waits + moves;
    if (total > budget || (run.stopReason === 'budget' && total !== budget)) return false;
  }
  let step = 0, elapsed = 0;
  for (const d of decisions) {
    if (!object(d) || !positive(d.stepIndex) || d.stepIndex <= step || d.stepIndex > total ||
        !Number.isFinite(d.elapsedMs) || d.elapsedMs < elapsed || d.elapsedMs > durationMs ||
        !deliberate(d.action) || !stages.includes(d.stage) || !text(d.target) || !text(d.expectation) ||
        (d.matchedExpectation != null && typeof d.matchedExpectation !== 'boolean') ||
        (d.observation != null && !text(d.observation))) return false;
    step = d.stepIndex;
    elapsed = d.elapsedMs;
  }
  return true;
}

function confirmed(actual, declared) {
  return known(declared?.model) && known(declared.effort) && actual?.model === declared.model && actual.effort === declared.effort;
}

// Compare the selection and input conditions. Stages reached and review coverage are outcomes.
function trial(path, side, excluded) {
  const report = readJson(statSync(path).isDirectory() ? join(path, 'report.json') : path);
  check(object(report), '复测需要报告对象');
  const { panelId, genreId, phase, round, protocol, analysisRuntime, reviewsByPersona, adjudications = [] } = report;
  const { build, ...conditions } = report.conditions ?? {};
  const reject = reason => excluded.push(`${side}：${reason}`);
  if (report.valid !== true || report.evidenceSource !== 'synthetic-persona' || !known(panelId) || !known(genreId) ||
      !['blind', 'guided'].includes(phase) || !positive(round) || report.rosterMissing?.length ||
      (report.validationIssues !== undefined && (!Array.isArray(report.validationIssues) ||
        report.validationIssues.some(issue => issue?.severity === 'error')))) reject('须为完整有效的独立合成试玩报告');
  for (const key of conditionKeys) if (!known(report.conditions?.[key])) reject(`条件 ${key} 缺失或未知`);
  const roster = Array.isArray(report.roster) ? report.roster.filter(object).sort(byPersona) : [];
  const ids = roster.map(row => row.personaId);
  const weight = roster.reduce((sum, row) => sum + row.originalWeight, 0);
  if (!ids.length || roster.length !== report.roster.length || new Set(ids).size !== ids.length || roster.some(row =>
    !known(row.personaId) || !['core', 'crossover', 'baseline-control'].includes(row.tier) ||
    !Number.isFinite(row.originalWeight) || row.originalWeight <= 0 || row.originalWeight > 1 ||
    !Number.isFinite(row.normalizedWeight) || row.normalizedWeight <= 0 || row.normalizedWeight > 1 ||
    Math.abs(row.normalizedWeight - row.originalWeight / weight) > 0.000050001)) reject('画像选择或权重无效');
  const roles = protocol?.roles;
  if (protocol !== undefined && (!['quick', 'focused', 'full'].includes(protocol?.mode) ||
      typeof protocol.focus !== 'string' || (protocol.mode === 'focused' && !known(protocol.focus)) ||
      !positive(protocol.budget) || !positive(protocol.concurrency) || roles?.play?.model !== conditions.model ||
      !confirmed(analysisRuntime, roles?.analysis))) reject('模式、模型、并发、预算或分析实档未确认');

  const runs = new Map(Array.isArray(report.runs) ? report.runs.filter(object).map(r => [r.personaId, r]) : []);
  if (!object(reviewsByPersona) || !isDeepStrictEqual(Object.keys(reviewsByPersona).sort(), ids) ||
      !Array.isArray(report.runs) || report.runs.length !== ids.length || !isDeepStrictEqual([...runs.keys()].sort(), ids)) {
    reject('轨迹或评审不完整、重复或与画像选择不符');
  }
  const inputs = [], sessions = [], judgments = new Map();
  for (const personaId of ids) {
    const run = runs.get(personaId);
    if (!run) continue;
    const review = reviewsByPersona?.[personaId];
    if (!object(review) || run.phase !== phase || run.round !== round || review.personaId !== personaId || review.sessionId !== run.sessionId ||
        review?.evidenceSource !== 'synthetic-persona' || (review.captureSessionId !== undefined && review.captureSessionId !== run.sessionId) ||
        ['panelId', 'phase', 'round'].some(k => review[k] !== undefined && review[k] !== report[k])) reject(`${personaId} 的会话不一致`);
    if (!validTrajectory(run)) reject(`${personaId} 的主动输入轨迹无效或中断`);
    const { profileDigest, controllerDigest, channel, browserVersion, guideDigest, budget, viewport, runtime, reviewRuntime, concurrency } = run;
    if (![profileDigest, controllerDigest, channel, browserVersion].every(known) ||
        (phase === 'guided' ? !known(guideDigest) : guideDigest != null)) reject(`${personaId} 的画像、控制器、浏览器或引导条件无效`);
    if (protocol !== undefined && (!confirmed(runtime, roles?.play) || !confirmed(reviewRuntime, roles?.review) ||
        concurrency !== protocol?.concurrency || budget !== protocol?.budget)) reject(`${personaId} 的试玩、评审实档或预算与协议不符`);
    inputs.push({ personaId, profileDigest, controllerDigest, channel, browserVersion, guideDigest, budget, viewport, runtime, reviewRuntime,
      reviewControllerDigest: run.reviewControllerDigest, workbench: run.workbench, concurrency });
    sessions.push({ personaId, sessionId: run.sessionId, trajectoryId: run.trajectoryId, runDigest: hash(run) });
  }
  if (!Array.isArray(adjudications)) reject('复核记录须为数组');
  else for (const row of adjudications) {
    const key = stepKey(row?.personaId, row?.stepIndex);
    const decisions = runs.get(row?.personaId)?.decisions;
    if (!object(row) || !['correct', 'misread', 'misclick', 'unknown'].includes(row.kind) || !text(row.reason) ||
        !Array.isArray(decisions) || !decisions.some(d => d?.stepIndex === row.stepIndex) || judgments.has(key)) {
      reject('复核记录缺少依据、重复或未指向主动输入');
    } else judgments.set(key, row);
  }
  const assessments = report.assessments ?? [];
  const planned = protocol?.checks ?? [];
  if (!Array.isArray(assessments) || !Array.isArray(planned)) reject('复测观察格式错误');
  else {
    const seen = new Set();
    for (const a of assessments) {
      const key = JSON.stringify([a?.id, a?.personaId]);
      const registered = planned.find(c => c.id === a?.id && c.criterion === a.criterion && c.kind === a.kind && c.personaIds.includes(a.personaId));
      if (!registered || seen.has(key) || !known(a.reason) || !runs.has(a.personaId) || runs.get(a.personaId).sessionId !== a.sessionId) {
        reject('复测观察不属于本轮已登记的唯一画像与判据');
      }
      seen.add(key);
    }
  }
  const cohort = { formatVersion: report.formatVersion, genreId, phase, round, roster, conditions, protocol, analysisRuntime,
    selection: report.selection, analysisControllerDigest: report.analysisControllerDigest, viewport: report.viewport, inputs };
  return { cohort, runs, judgments, assessments: Array.isArray(assessments) ? assessments : [], identity: { panelId, build, sessions } };
}

function measure({ runs, judgments, assessments }, criterion, personaId) {
  const run = runs.get(personaId);
  const sample = { personaId, sessionId: run?.sessionId, trajectoryId: run?.trajectoryId, passed: null };
  const assessment = criterion.criterion && assessments.find(a => a?.personaId === personaId && a.id === criterion.id &&
    a.criterion === criterion.criterion && a.sessionId === run?.sessionId && a.kind === criterion.kind);
  if (criterion.criterion && (!assessment || typeof assessment.passed !== 'boolean' || !text(assessment.reason))) {
    return { ...sample, reason: assessment?.reason || '没有同判据的复测观察' };
  }
  const decision = Array.isArray(run?.decisions) && run.decisions.find(d => assessment ? d.stepIndex === assessment.stepIndex :
    d?.stage === criterion.stage && text(d.target) && d.target.trim() === criterion.target && text(d.expectation) && d.expectation.trim() === criterion.expectation);
  if (!decision) return { ...sample, reason: run ? '未遇到计划中的同一操作机会' : '缺少轨迹' };
  const { stepIndex, elapsedMs, action, stage, target, expectation, observation, matchedExpectation } = decision;
  const adjudication = judgments.get(stepKey(personaId, stepIndex));
  Object.assign(sample, { stepIndex, elapsedMs, action, stage, target, expectation, observation, matchedExpectation, adjudication });
  if (!positive(stepIndex) || !deliberate(action)) sample.reason = '缺少有效的主动输入';
  else if (adjudication && adjudication.kind !== 'correct') sample.reason = `操作或读图未核实：${adjudication.reason}`;
  else if (assessment) {
    sample.assessment = assessment;
    if (adjudication?.kind !== 'correct' || !text(observation)) sample.reason = '复核未确认该步的操作与观察';
    else sample.passed = assessment.passed;
  }
  else if (!text(observation) || typeof matchedExpectation !== 'boolean') sample.reason = '缺少结果观察或是否符合预期的记录';
  else sample.passed = matchedExpectation === criterion.matchedExpectation;
  return sample;
}

function summarize(samples) {
  return { planned: samples.length, opportunities: samples.filter(s => s.stepIndex != null).length,
    measured: samples.filter(s => s.passed !== null).length, passed: samples.filter(s => s.passed).length, evidence: samples };
}

function evaluate(criterion, before, after, excluded, history) {
  const a = summarize(criterion.personaIds.map(id => measure(before, criterion, id)));
  const b = summarize(criterion.personaIds.map(id => measure(after, criterion, id)));
  const reasons = [...excluded];
  if (a.measured < a.planned || b.measured < b.planned) reasons.push('计划画像未全部取得可核实的双侧操作结果');
  if (criterion.kind === 'protect' && a.passed < a.planned) reasons.push('旧版未证实所有指定画像都具备这项优势');
  let result = 'unverified';
  if (!reasons.length) {
    const lost = a.evidence.some((s, i) => s.passed && !b.evidence[i].passed);
    if (lost) {
      const resolved = new Set();
      for (const event of history) {
        if (event.result === 'resolved' || (event.result === 'retained' && resolved.has(event.before.build))) resolved.add(event.after.build);
      }
      result = resolved.has(before.identity.build) ? 'recurred' : 'regressed';
    } else if (b.passed < b.planned) result = 'persistent';
    else result = a.passed < a.planned ? 'resolved' : 'retained';
  }
  return { ...criterion, before: a, after: b, reasons, result };
}

// Append only. A digest detects accidental edits; it cannot attest chronology or authorship.
function readHistory(file) {
  if (!existsSync(file)) return [];
  const raw = readFileSync(file, 'utf8');
  check(!raw || raw.endsWith('\n'), '复测历史末行不完整，拒绝追加');
  const events = [];
  for (const line of raw.trimEnd().split('\n')) {
    if (!line) continue;
    const { checksum, ...event } = JSON.parse(line);
    check(event.formatVersion === 1 && hash(event) === checksum, '复测历史格式或摘要无效，拒绝追加');
    events.push(event);
  }
  return events;
}

function mismatches(a, b, excluded, prefix = '') {
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (isDeepStrictEqual(a[key], b[key])) continue;
    if (object(a[key]) && object(b[key])) mismatches(a[key], b[key], excluded, `${prefix}${key}.`);
    else if (key === 'inputs' && !prefix && a[key].length === b[key].length) {
      a[key].forEach((input, i) => mismatches(input, b[key][i], excluded, `${input.personaId}.`));
    } else excluded.push(`复测条件不同：${prefix}${key}`);
  }
}

function compare(before, after, plan, excluded, events) {
  if (before.identity.build === after.identity.build) excluded.push('须比较两个不同版本');
  mismatches(before.cohort, after.cohort, excluded);
  const cohort = hash(before.cohort);
  const pair = { before: before.identity, after: after.identity };
  const current = new Map();
  for (const side of Object.values(pair)) {
    for (const session of side.sessions) {
      for (const key of ['sessionId', 'trajectoryId']) {
        const id = `${key}:${session[key]}`;
        if (current.has(id)) excluded.push(`重复使用 ${key}`);
        current.set(id, { ...session, build: side.build, panelId: side.panelId });
      }
    }
  }
  // The same intact baseline may be cited again. Renaming or changing its run cannot create a new trial.
  for (const event of events) {
    if (event.excluded.length) continue;
    for (const side of [event.before, event.after]) {
      for (const session of side.sessions) {
        const reused = current.get(`sessionId:${session.sessionId}`) ?? current.get(`trajectoryId:${session.trajectoryId}`);
        if (reused && !isDeepStrictEqual(reused, { ...session, build: side.build, panelId: side.panelId })) {
          excluded.push('历史会话或轨迹被改写后复用');
        }
      }
    }
  }
  const additions = [];
  const issues = plan.map(criterion => {
    const history = events.filter(e => e.cohort === cohort && e.id === criterion.id);
    const criterionDigest = hash(criterion);
    check(!history.some(e => e.criterionDigest !== criterionDigest), `同一复测条件下 ${criterion.id} 的判据已变动，请使用新 id`);
    let issue = evaluate(criterion, before, after, excluded, history);
    const entryId = hash([cohort, criterionDigest, pair, excluded, issue.before, issue.after]);
    const prior = history.find(e => e.entryId === entryId);
    if (prior) issue = prior.issue;
    else {
      const event = { formatVersion: 1, entryId, cohort, criterionDigest, ...pair, excluded, id: criterion.id, result: issue.result, issue };
      additions.push(JSON.stringify({ ...event, checksum: hash(event) }));
      history.push(event);
    }
    return { ...issue, entryId, history: history.map(e => ({ entryId: e.entryId, before: e.before.build, after: e.after.build, result: e.result })) };
  });
  const output = { kind: 'retest', evidenceSource: 'synthetic-persona', calibrationStatus: 'uncalibrated', comparable: !excluded.length,
    excluded, ...pair, cohort, planDigest: hash(plan), issues, appended: additions.length };
  return { output, additions };
}

export function runRetestCommand(args) {
  const options = Object.fromEntries(['before', 'after', 'plan', 'history', 'out'].map(k => [k, { type: 'string', multiple: true }]));
  const { values } = parseArgs({ args, options });
  for (const key of Object.keys(options)) {
    if (key !== 'out' || values.out) check(values[key]?.length === 1 && text(values[key][0]), retestUsage);
  }
  const [history] = values.history, out = values.out?.[0];
  check(!out || relative(history, out), '历史文件与输出文件必须分开');
  const plan = criteria(readJson(values.plan[0]));
  const excluded = [];
  const before = trial(values.before[0], '旧版', excluded);
  const after = trial(values.after[0], '新版', excluded);
  for (const trial of [before, after]) {
    const checks = trial.cohort.protocol?.checks;
    if ((checks || plan.some(c => c.criterion)) && !isDeepStrictEqual(checks, plan)) excluded.push('判据与预登记计划不同');
  }
  const lock = `${history}.lock`;
  mkdirSync(lock);
  try {
    const { output, additions } = compare(before, after, plan, excluded, readHistory(history));
    if (out) saveJson(out, output);
    if (additions.length) appendFileSync(history, additions.join('\n') + '\n');
    return output;
  } finally {
    rmdirSync(lock);
  }
}
