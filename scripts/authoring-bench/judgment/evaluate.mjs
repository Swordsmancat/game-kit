import { checkIssue } from '../../designMemory.mjs';
import { metrics } from '../metrics.mjs';

const text = value => typeof value === 'string' && value.trim() && value === value.trim();
const tri = value => value === true || value === false || value === null;
const sides = ['before', 'after'];
const codes = ['A', 'B'];
const picks = [...codes, 'both', 'none', 'unknown'];

function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}

export function studyPlan(plan) {
  const { issueId, mode, scope, prompt, group, split, calibrationGroups, fix, protect } = plan;
  checkIssue(issueId, scope);
  requireValue(['select', 'create', 'revise'].includes(mode) && text(prompt) && text(group), '需要选案、创作或返修题面及作品组');
  requireValue(['regression', 'holdout'].includes(split) && Array.isArray(calibrationGroups) && calibrationGroups.every(text), '需声明已用的作品组和分组');
  requireValue(split !== 'holdout' || !calibrationGroups.includes(group), '调校用过的同组作品不能留出');
  if (mode === 'revise') requireValue(text(fix) && text(protect) && fix !== protect, '返修需分别列出要修复和保护的表现');
  return { issueId, mode, scope, prompt, group, split, calibrationGroups, ...(mode === 'revise' && { fix, protect }) };
}

// A selection predicts a later preference. In the other arms the objects under
// review are the two frozen works themselves, never a prediction about them.
export function freezePair({ plan, packetSha256, order, files }, before, after) {
  const trials = {};
  for (const [i, row] of [before, after].entries()) {
    const { session, model, protocol, reason, disconfirm, preserve, pick, attempts } = row;
    requireValue([session, model, protocol, reason, disconfirm, preserve].every(text), '缺会话、模型、同预算协议、取舍依据、撤回条件或保护项');
    const trial = { session, model, protocol, reason, disconfirm, preserve, metrics: metrics(row.metrics) };
    if (plan.mode === 'select') {
      requireValue(row.packetSha256 === packetSha256 && picks.includes(pick), '选择与匿名材料不匹配或缺少取舍');
      const rejected = row.rejected === undefined ? (pick === 'none' ? codes : []) : row.rejected;
      requireValue(Array.isArray(rejected) && new Set(rejected).size === rejected.length &&
        (pick === 'none' ? rejected.length === 2 : codes.includes(pick) || !rejected.length) &&
        rejected.every(code => codes.includes(code) && code !== pick), '推荐与明确淘汰的作品矛盾');
      Object.assign(trial, { pick, rejected });
    } else {
      const file = files[order[i]];
      requireValue(row.workSha256 === file && (plan.mode !== 'revise' || row.originalSha256 === files.original), '作品或返修底稿不符');
      requireValue(Number.isSafeInteger(attempts) && attempts > 0, '制作需带实际尝试次数');
      trial.attempts = attempts;
    }
    trials[sides[i]] = trial;
  }
  requireValue(before.session !== after.session && before.model === after.model && before.protocol === after.protocol,
    '两份须使用独立会话、相同模型和预算协议');
  return trials;
}

function comparePrediction({ pick, rejected }, ballot) {
  const unknown = ballot.pick === 'unknown' || pick === 'unknown';
  return { matches: unknown ? null : pick === ballot.pick,
    recommendedRejected: codes.filter(code => (pick === code || pick === 'both') && ballot[code].keep === false),
    missed: rejected.filter(code => ballot[code].keep === true) };
}

function revision(row, original) {
  const repaired = original.fix === false && row.fix !== null ? row.fix : null;
  const regression = original.protect === true && row.protect !== null ? !row.protect : null;
  return { fix: row.fix, protect: row.protect, repaired, regression, evidence: row.evidence };
}

export function revealPair(study, trials, ballot) {
  const { plan, packetSha256, order, files } = study;
  requireValue(ballot.packetSha256 === packetSha256 && ballot.consented === true, '缺同一材料的获准反馈');
  const { pick, distinct } = ballot;
  requireValue(picks.includes(pick) && tri(distinct), '需要选择和实际差异判断');
  const revisionTask = plan.mode === 'revise';
  const labels = revisionTask ? [...codes, 'original'] : codes;
  for (const code of labels) {
    const row = ballot[code];
    requireValue(typeof row?.seen === 'boolean' && tri(row.keep) && (row.seen || row.keep === null), '未体验的作品不能填偏好');
    if (revisionTask) {
      requireValue(tri(row.fix) && tri(row.protect), '缺修复或保护判断，可填 null');
      if (row.fix !== null || row.protect !== null) requireValue(row.seen && text(row.evidence), '修复或保护判断需对应实际观察');
    }
  }
  const complete = labels.every(code => ballot[code].seen);
  requireValue(complete || (pick === 'unknown' && distinct === null), '未看完不能比较');
  if (files.A === files.B) requireValue(distinct !== true, '相同文件不能声明作品有差异');
  if (pick !== 'unknown') {
    requireValue(codes.every(code => ballot[code].keep !== null &&
      (pick === 'none' ? !ballot[code].keep : (pick !== code && pick !== 'both') || ballot[code].keep)), '偏好与单件取舍矛盾');
  }
  const anyKept = codes.some(c => ballot[c].keep === true) ? true : codes.every(c => ballot[c].keep === false) ? false : null;
  const report = { issueId: plan.issueId, group: plan.group, split: plan.split, scope: plan.scope, mode: plan.mode,
    packetSha256, complete, distinct, anyKept, preference: pick, prompt: plan.prompt,
    candidates: codes.map(code => ({ code, sha256: files[code], seen: ballot[code].seen, keep: ballot[code].keep })),
    ...(revisionTask && { fix: plan.fix, protect: plan.protect }),
    limit: '仅本次材料与反馈。分组、独立会话、预算、采集顺序和同意由操作者声明。可读性不等于偏好。' };
  const comparisons = {};
  for (const [i, side] of sides.entries()) {
    const trial = trials[side];
    if (plan.mode === 'select') comparisons[side] = { ...trial, ...comparePrediction(trial, ballot) };
    else {
      const code = order[i], row = ballot[code];
      comparisons[side] = { ...trial, code, keep: row.keep,
        ...(revisionTask && revision(row, ballot.original)) };
    }
  }
  if (plan.mode === 'select') {
    const a = comparisons.before.matches, b = comparisons.after.matches;
    report.change = a === null || b === null || distinct !== true ? 'unresolved' : a === b ? 'unchanged' : b ? 'corrected' : 'introduced';
  } else {
    report.preferredArm = codes.includes(pick) ? (distinct ? sides[order.indexOf(pick)] : 'unknown') : pick;
    if (revisionTask) report.original = { keep: ballot.original.keep, fix: ballot.original.fix, protect: ballot.original.protect,
      evidence: ballot.original.evidence };
  }
  return { ...report, ...comparisons };
}
