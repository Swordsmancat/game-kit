import { isDeepStrictEqual } from 'node:util';
import { check, text } from './fun-trace.mjs';
import { digest } from './measurements.mjs';
import { journeys, milestoneCoverage } from './fun-journey.mjs';
import { divergence } from './fun-variants.mjs';
import { branchPatterns, branchTable, fixedSolutions, sameResult } from './fun-contrasts.mjs';
import { revealDecision } from './study-view.mjs';
import { buildContrasts, buildJourneys, payoffWindows } from './fun-build.mjs';

const sources = { playerObservation: 'human-playtest', presentation: 'presentation', persona: 'synthetic-persona' };
const sourceOf = spec => Object.hasOwn(sources, spec.kind) ? sources[spec.kind] : 'simulation';
const codes = {
  milestone: ['reached', 'missed'], stockFlow: ['atCapacity', 'belowCapacity'],
  sameResult: ['sameSurvival', 'oppositeSurvival', 'sameValue', 'differentValue'],
  fixed: ['common', 'noCommon'], variant: ['improved', 'worse', 'unchanged'],
  buildTransformation: ['old_action_value_increased', 'old_action_value_decreased', 'old_action_value_reversed', 'unchanged_action'],
  buildJourney: ['notFormed', 'noRecordedInvestment', 'notPaid', 'paidOnce', 'paidAgain', 'probe'],
  payoffWindow: ['noInvestment', 'closedBeforeInvestment', 'noOpportunity', 'lateOpportunity', 'unusedOpportunity', 'latePayoff', 'onTime'],
  choicePayoff: ['notOffered', 'notChosen', 'noChance', 'blocked', 'unused', 'noImpact', 'paidOnce', 'paidAgain'],
  agency: ['playerChoice', 'automaticChoice', 'noAlternative', 'unknownActor', 'notReached'],
  capability: ['newCapability', 'alreadyCapable', 'stillUnable', 'capabilityLost'],
};
const byId = (items, name) => {
  check(Array.isArray(items), `${name} 需要数组`);
  const map = new Map();
  for (const item of items) {
    text(item?.id, `${name}.id`);
    check(!map.has(item.id), `${name} 重复 ID ${item.id}`);
    map.set(item.id, item);
  }
  return map;
};
const strings = (list, name) => {
  check(Array.isArray(list), `${name} 需要数组`);
  for (const item of list) text(item, name);
};
const decodeChoice = value => {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return value; }
};
const choices = value => Array.isArray(value) ? value.map(decodeChoice) : [];
const choiceKey = value => JSON.stringify(value);
const uniqueChoices = value => [...new Map(choices(value).map(choice => [choiceKey(choice), choice])).values()];
const actorOf = (step, run) => step.actor ?? run.actor ?? (run.policy ? 'script' : null);
const actorKind = actor => ['player', 'human', 'user'].includes(actor) ? 'player' :
  ['automatic', 'script', 'policy'].includes(actor) || typeof actor === 'string' && actor.startsWith('policy:') ? 'automatic' : 'unknown';
const declaredReward = step => step.reward ?? step.results?.reward ?? step.results?.loot ?? null;

function protocol(plan) {
  for (const field of ['question', 'decision']) text(plan?.[field], field);
  for (const field of ['alternatives', 'preserve']) strings(plan[field], field);
  check(new Set(plan.alternatives).size >= 2, '列出维持原样和不同改法');
  const checks = byId(plan.checks, 'checks'), hypotheses = byId(plan.hypotheses, 'hypotheses');
  const experiments = byId(plan.experiments ?? [], 'experiments'), variants = byId(plan.variants ?? [], 'variants');
  check(hypotheses.size > 0, '至少需要一项可推翻的解释');
  for (const variant of variants.values()) {
    check(variant.base === plan.build && variant.id !== 'base' && variant.build !== variant.base, '变体与基线不符');
    for (const field of ['changed', 'heldFixed', 'comparableOutcomes']) strings(variant[field], field);
    check(!variant.changed.some(k => plan.preserve.includes(k) || variant.heldFixed.includes(k)), '变体与保留项冲突');
  }
  for (const spec of checks.values()) {
    check(!spec.split || ['discovery', 'holdout'].includes(spec.split), `${spec.id} split 无效`);
    if (sourceOf(spec) !== 'simulation') {
      text(spec.criterion, `${spec.id}.criterion`);
      strings(spec.outcomes, `${spec.id}.outcomes`);
    } else check(Object.hasOwn(codes, spec.kind), `未知检查器 ${spec.kind}`);
    if (spec.kind === 'stockFlow') {
      text(spec.scope, 'stockFlow.scope');
      check(spec.unit === 'entityLife' && (spec.stepSeq == null || Number.isSafeInteger(spec.stepSeq) && spec.stepSeq >= 0), '存量单位或步骤无效');
    }
    if (spec.kind === 'milestone') text(spec.event, 'milestone.event');
    if (spec.kind === 'choicePayoff') {
      for (const field of ['action', 'scope', 'target', 'readyPredicate', 'opportunityUnit']) text(spec[field], `${spec.id}.${field}`);
      if (spec.policy !== undefined) text(spec.policy, 'policy');
      check(['player', 'automatic', 'unknown'].includes(spec.control), 'choicePayoff 需要声明触发控制方');
    }
    if (spec.kind === 'agency') {
      text(spec.event, 'agency.event');
      check(spec.minOptions === undefined || Number.isSafeInteger(spec.minOptions) && spec.minOptions >= 2, 'agency.minOptions 需为至少 2 的整数');
    }
    if (spec.kind === 'capability') {
      check(Array.isArray(spec.before) && Array.isArray(spec.after) && JSON.stringify(spec.before) !== JSON.stringify(spec.after),
        'capability 需要不同的 before 与 after 编制');
      for (const loadout of [spec.before, spec.after]) for (const part of loadout) text(part, 'capability.loadout');
      for (const field of ['action', 'metric']) text(spec[field], `capability.${field}`);
      check(['min', 'max'].includes(spec.direction) && Number.isFinite(spec.threshold), 'capability 需要方向和阈值');
    }
    if (spec.kind === 'sameResult' && spec.contrast?.endsWith('.end')) {
      check(checks.get(spec.contrast.slice(0, -4))?.kind === 'stockFlow', '存量对照须引用 stockFlow');
    }
    if (spec.kind === 'variant') {
      const variant = variants.get(spec.variant);
      check(variant?.comparableOutcomes.includes(spec.metric) && ['min', 'max'].includes(spec.direction), '变体未声明可比指标或方向');
    }
  }
  for (const h of hypotheses.values()) {
    for (const k of ['claim', 'scope', 'predicted', 'contrary', 'onSupport', 'onContrary']) text(h[k], `${h.id}.${k}`);
    check(h.onSupport !== h.onContrary, `${h.id} 反证没有改变制作动作`);
    const spec = checks.get(h.scope);
    check(spec && h.evidenceKind === sourceOf(spec), `${h.id} 引用或证据类型不符`);
    if (h.minRate !== undefined) check(spec.kind === 'milestone' && spec.policy && Number.isFinite(h.minRate) &&
      h.minRate > 0 && h.minRate <= 1, '覆盖率需限定普通开局策略及 (0,1] 内的判据');
    const allowed = spec.kind === 'sameResult' ? spec.contrast.endsWith('.end') ? codes.sameResult.slice(0, 2) : codes.sameResult.slice(2)
      : codes[spec.kind] ?? spec.outcomes;
    check(allowed.includes(h.predicted) && allowed.includes(h.contrary) && h.predicted !== h.contrary, `${h.id} 预测与反证须为不同的有效结果码`);
  }
  return { checks, hypotheses, experiments, variants };
}

// Programmatic comparison of measured results only. Recheck the disabled control
// and declared first divergence instead of trusting a saved variant verdict.
function variantsFor(input, spec, variant, add, maps) {
  const { metric, direction } = spec;
  for (const [baseId, candidates] of maps) {
    const on = candidates.find(r => r.enabled === true), off = candidates.find(r => r.enabled === false);
    if (!on || !off || on.split !== (spec.split ?? 'discovery')) continue;
    const base = input.runs.find(r => r.id === baseId);
    const fail = reason => add(null, [on.id], { reason }, 'incomparable');
    if (!base || base.origin !== 'normal' || candidates.length !== 2 || !['won', 'lost', 'natural'].includes(base.end) ||
        !['won', 'lost', 'natural'].includes(on.end) || base.end !== off.end || variant.base !== input.build ||
        candidates.some(r => r.rootId !== base.rootId || r.split !== base.split) || !isDeepStrictEqual(base.steps, off.steps)) {
      fail('关闭对照、版本、起点或结算不符');
      continue;
    }
    const first = divergence(base, on);
    if (on.steps.length !== base.steps.length || on.steps.some((step, i) => step.action !== base.steps[i].action || !step.accepted) ||
        first && (!first.observed || !variant.changed.includes(first.change) || on.steps[first.seq]?.checkpoint !== base.steps[first.seq]?.checkpoint)) {
      fail('输入已分叉或首个变化与声明不符');
      continue;
    }
    const values = [base, on].map(r => metric === 'won' ? ({ won: 1, lost: 0 })[r.end] : r.steps.at(-1)?.results?.[metric]);
    if (!values.every(Number.isFinite)) { fail('缺可比结算'); continue; }
    const gain = (values[1] - values[0]) * (direction === 'min' ? -1 : 1);
    if (!first && (gain || base.end !== on.end)) { fail('结算与轨迹不符'); continue; }
    add(gain > 0 ? 'improved' : gain < 0 ? 'worse' : 'unchanged', [base.id, off.id, on.id],
      { metric, values, firstDivergence: first?.seq ?? null, bundle: variant.changed.length !== 1 });
  }
}

// Measure the first offer, not the best later attempt. Only a complete local
// simulation at this decision can distinguish zero opportunities from no data.
function choicePayoff(spec, input, byRun, split, add) {
  const seen = new Set();
  for (const run of input.runs) {
    if (run.split !== split || run.origin !== 'normal' || (spec.policy && spec.policy !== run.policy)) continue;
    const key = JSON.stringify([run.rootId, run.policy]);
    if (seen.has(key)) continue;
    seen.add(key);
    const summary = byRun.get(run.id);
    const step = run.steps.find(s => s.offered.includes(spec.action));
    const detail = { policy: run.policy, scenario: run.scenario, stepSeq: step?.seq ?? null, end: run.end,
      chosen: step?.action ?? null, actor: step ? actorOf(step, run) : null };
    const missing = (reason, status = 'uncovered') => add(null, [run.id], { ...detail, reason }, status);
    if (!run.steps.length || !['won', 'lost', 'natural'].includes(run.end)) {
      missing(run.reason ?? '开局记录不完整');
    } else if (!step) add('notOffered', [run.id], detail);
    else if (!step.accepted || !step.offered.includes(step.action) || detail.actor === 'automatic' || uniqueChoices(step.offered).length < 2) {
      missing('首次提供时无自主选项或输入未被接收');
    } else if (step.action !== spec.action) add('notChosen', [run.id], detail);
    else {
      const clip = summary.clips.find(c => c.clock === 'simulation' && c.stepSeq === step.seq && c.scope === spec.scope);
      if (!clip?.measurement) { missing('缺同一步、同范围的局部规则测量'); continue; }
      const { measurement: m, payoff: p } = clip;
      detail.sourceRef = clip.sourceRef;
      detail.clipRef = clip.evidenceRef;
      if (m.source !== run.origin || m.target !== spec.target || m.footageOnly || p.control !== spec.control ||
          p.opportunityUnit !== spec.opportunityUnit || p.readyPredicate !== spec.readyPredicate) {
        missing('样本来源、目标或机会口径不符', 'incomparable');
        continue;
      }
      if (!m.complete || !m.reached || p.readyMs === null) { missing(m.reason ?? '窗口未完成或未成型'); continue; }
      const code = p.paid ? (p.postPayoff.paid ? 'paidAgain' : 'paidOnce') : p.used ? 'noImpact'
        : !p.chances ? 'noChance' : p.blocked === p.chances ? 'blocked' : 'unused';
      add(code, [run.id], { ...detail, chances: p.chances, blocked: p.blocked, used: p.used, paid: p.paid,
        firstPayoff: p.firstPayoff, postPayoff: p.postPayoff, objective: m.objective, value: m.value }, 'observed', clip.evidenceRef);
    }
  }
}

function observe(spec, ctx) {
  const { input, byRun, branches, variants, observations } = ctx;
  const split = spec.split ?? 'discovery', evidenceKind = sourceOf(spec);
  const cases = [];
  function add(code, ids, detail, status = 'observed', ref) {
    const evidenceRef = ids.map(id => byRun.get(id).evidenceRef);
    if (ref) evidenceRef.push(ref);
    cases.push({ caseId: `${spec.id}:${cases.length}`, status, evidenceKind, code, ids, evidenceRef, detail });
  }
  const rows = branches.rows.filter(r => r.split === split);
  const runs = [...byRun.values()].filter(r => r.split === split && r.variant === 'base');
  const result = { id: spec.id, kind: spec.kind, split, evidenceKind, cases };
  if (spec.kind === 'milestone') {
    result.groups = milestoneCoverage(runs, spec);
    for (const g of result.groups) {
      for (const { id, steps } of g.waits) add('reached', [id], { steps });
      for (const id of g.missed) add('missed', [id], { end: byRun.get(id).end });
      for (const id of g.unknown) add(null, [id], { reason: '记录不足或先后次序不明' }, 'uncovered');
    }
  } else if (spec.kind === 'stockFlow') {
    for (const run of runs) {
      const stock = run.stocks[spec.id];
      if (!stock) continue;
      const { end, firstFullTick, peak, born, reason, status, crossCheck } = stock;
      const known = status === 'observed' && stock.segments?.length && stock.segments.every(s => s.capacity != null);
      add(firstFullTick != null ? 'atCapacity' : known ? 'belowCapacity' : null, [run.id],
        { end, firstFullTick, peak, born, crossCheck, reason }, status);
    }
  } else if (spec.kind === 'sameResult') {
    const { examples, missing } = sameResult(rows, spec);
    result.missing = missing;
    for (const { code, ids, ...detail } of examples) add(code, ids, detail);
  } else if (spec.kind === 'fixed') {
    for (const sample of fixedSolutions(rows, spec, input.build)) {
      const { ids } = sample;
      const { status, common, reasons, fixed, visible, oracle, reversals } = sample;
      add(status === 'comparable' ? common.length ? 'common' : 'noCommon' : null, ids,
        { common, reasons, fixed, visible, oracle, reversals }, status === 'comparable' ? 'observed' : 'incomparable');
    }
  } else if (spec.kind === 'variant') {
    variantsFor(input, spec, variants.get(spec.variant), add,
      Map.groupBy(input.runs.filter(run => run.variant === spec.variant), run => run.baseRunId));
  } else if (spec.kind === 'buildTransformation') {
    result.transformation = buildContrasts(spec, rows, add);
  } else if (spec.kind === 'buildJourney') {
    buildJourneys(spec, input, split, add);
  } else if (spec.kind === 'payoffWindow') {
    result.deadline = spec.deadline;
    payoffWindows(spec, input, split, add);
  } else if (spec.kind === 'choicePayoff') {
    result.action = spec.action;
    result.scope = spec.scope;
    result.target = spec.target;
    result.opportunityUnit = spec.opportunityUnit;
    choicePayoff(spec, input, byRun, split, add);
    result.groups = Array.from(Map.groupBy(cases, c => JSON.stringify([c.detail.scenario, c.detail.policy])).values(), group => ({
      scenario: group[0].detail.scenario, policy: group[0].detail.policy, started: group.length,
      counts: Object.fromEntries(Array.from(Map.groupBy(group, c => c.code ?? c.status), ([code, rows]) => [code, rows.length])),
    }));
  } else if (spec.kind === 'agency') {
    const minOptions = spec.minOptions ?? 2;
    for (const run of runs.filter(r => r.origin === 'normal')) {
      const raw = input.runs.find(item => item.id === run.id);
      const index = raw?.steps.findIndex(step => step.milestones?.includes(spec.event)) ?? -1;
      if (index < 0) {
        if (['won', 'lost', 'natural'].includes(run.end)) add('notReached', [run.id], { end: run.end });
        else add(null, [run.id], { reason: '记录未到达或中断' }, 'uncovered');
        continue;
      }
      const step = raw.steps[index];
      const actor = actorOf(step, raw), kind = actorKind(actor);
      const offered = uniqueChoices(step.offered);
      const laterChoices = raw.steps.slice(index + 1).filter(next => next.accepted && uniqueChoices(next.offered).length >= minOptions);
      const laterPlayerChoices = laterChoices.filter(next => actorKind(actorOf(next, raw)) === 'player').map(next => next.seq);
      const code = offered.length < minOptions ? 'noAlternative' : kind === 'player' ? 'playerChoice' :
        kind === 'automatic' ? 'automaticChoice' : 'unknownActor';
      add(code, [run.id], { choiceSeq: step.seq, actor, actorKind: kind, offered: offered.length, alternatives: offered,
        action: decodeChoice(step.action), prompted: typeof step.prompted === 'boolean' ? step.prompted : null,
        cue: step.cue ?? step.cues ?? step.visible?.cue ?? step.visible?.cues ?? null,
        reward: declaredReward(step), laterChoices: laterChoices.map(next => next.seq), laterPlayerChoices,
        laterChoiceCount: laterChoices.length, laterPlayerChoiceCount: laterPlayerChoices.length });
    }
  } else if (spec.kind === 'capability') {
    const sides = new Map();
    const controls = row => JSON.stringify(Object.entries(row.conditions).filter(([key]) => key !== 'loadout' && key !== 'action')
      .sort(([a], [b]) => a.localeCompare(b)));
    for (const row of rows.filter(item => item.conditions.action === spec.action)) {
      const side = JSON.stringify(row.conditions.loadout) === JSON.stringify(spec.before) ? 'before' :
        JSON.stringify(row.conditions.loadout) === JSON.stringify(spec.after) ? 'after' : null;
      if (!side) continue;
      const key = controls(row);
      const group = sides.get(key) ?? { before: [], after: [] };
      group[side].push(row);
      sides.set(key, group);
    }
    const valuePasses = value => Number.isFinite(value) && (spec.direction === 'max' ? value >= spec.threshold : value <= spec.threshold);
    for (const group of sides.values()) {
      const before = group.before.length === 1 ? group.before[0] : null;
      const after = group.after.length === 1 ? group.after[0] : null;
      if (!before || !after) {
        add(null, [...group.before, ...group.after].map(row => row.id),
          { reason: '同一条件的 before/after 不完整或重复' }, 'uncovered');
        continue;
      }
      const beforeValue = before.results[spec.metric], afterValue = after.results[spec.metric];
      if (!Number.isFinite(beforeValue) || !Number.isFinite(afterValue)) {
        add(null, [before.id, after.id], { reason: '能力阈值缺少可比结果' }, 'uncovered');
        continue;
      }
      const beforePass = valuePasses(beforeValue), afterPass = valuePasses(afterValue);
      const code = afterPass && !beforePass ? 'newCapability' : beforePass && afterPass ? 'alreadyCapable' :
        !beforePass && !afterPass ? 'stillUnable' : 'capabilityLost';
      add(code, [before.id, after.id], { action: spec.action, metric: spec.metric, threshold: spec.threshold,
        direction: spec.direction, beforeValue, afterValue, beforePass, afterPass,
        beforeCost: before.cost ?? null, afterCost: after.cost ?? null });
    }
  } else {
    for (const [index, item] of observations.get(spec.id) ?? []) {
      const run = byRun.get(item.runId);
      text(item.sourceRef, 'sourceRef');
      const whole = evidenceKind === 'human-playtest' && spec.scope === 'whole_game';
      check((whole || run) && item.evidenceKind === evidenceKind && spec.outcomes.includes(item.code), `${spec.id} 观察来源或结果码错误`);
      const ref = `observations[${index}]`;
      if (evidenceKind === 'human-playtest' && item.consented !== true) {
        add(null, [], { reason: '未声明同意' }, 'uncovered');
      } else if (whole) {
        check(item.runId == null && item.stepSeq == null && spec.stepSeq == null && item.scope === spec.scope, '整作评价不得指定分支或步骤');
        if (item.build !== input.build || (item.split ?? 'discovery') !== split || spec.unprompted && item.prompted !== false) {
          add(null, [], { reason: '整作评价构建、分组或提示条件不符' }, 'incomparable', ref);
        } else add(item.code, [], { sourceRef: item.sourceRef, scope: item.scope }, 'observed', ref);
      } else if (item.build !== run.build || run.split !== split || (spec.scope && item.scope !== spec.scope) ||
          (spec.stepSeq != null && spec.stepSeq !== item.stepSeq) ||
          (item.stepSeq != null && (!Number.isSafeInteger(item.stepSeq) || item.stepSeq < 0 || item.stepSeq >= run.count)) ||
          ctx.anchors && !ctx.anchors.some(c => c.ids.includes(item.runId) && c.caseId === item.caseId) ||
          spec.unprompted && item.prompted !== false ||
          evidenceKind === 'presentation' && !run.clips.some(clip => clip.clock === 'presentation' &&
            clip.sourceRef === item.sourceRef && clip.scope === item.scope && (item.stepSeq == null || clip.stepSeq === item.stepSeq))) {
        add(null, [run.id], { reason: '构建、分组、范围或实拍片段不符' }, 'incomparable', ref);
      } else add(item.code, [run.id], { sourceRef: item.sourceRef, prompted: item.prompted ?? null,
        stepSeq: item.stepSeq ?? null, scope: item.scope ?? null, anchor: item.caseId ?? null }, 'observed', ref);
    }
  }
  if (!cases.length) add(null, [], { reason: '缺少对应原始观察或受控对照' }, 'uncovered');
  return result;
}

function evaluate(hypothesis, report) {
  const { id, scope, claim, predicted, contrary, evidenceKind, onSupport, onContrary } = hypothesis;
  const caseIds = [], contraryCaseIds = [], missing = [];
  for (const row of report.cases) {
    if (row.status !== 'observed' || !row.code) missing.push(row.caseId);
    else if (row.detail.categories?.includes(predicted) && row.detail.categories.includes(contrary)) missing.push(row.caseId);
    else if (row.code === predicted || row.detail.categories?.includes(predicted)) caseIds.push(row.caseId);
    else if (row.code === contrary || row.detail.categories?.includes(contrary)) contraryCaseIds.push(row.caseId);
    else missing.push(row.caseId);
  }
  const basis = hypothesis.minRate !== undefined ? 'coverage' : evidenceKind !== 'simulation' ? evidenceKind
    : ['fixed', 'variant', 'buildTransformation', 'sameResult'].includes(report.kind) ? 'contrast' : 'example';
  let status = caseIds.length ? contraryCaseIds.length ? 'mixed' : 'supported' : contraryCaseIds.length ? 'contradicted' : 'unresolved';
  let coverage;
  if (basis === 'coverage') {
    const total = report.groups.reduce((sum, group) => sum + group.started, 0);
    const threshold = hypothesis.minRate * total;
    coverage = { total, observed: caseIds.length, unknown: total - caseIds.length - contraryCaseIds.length, minRate: hypothesis.minRate };
    status = !total ? 'unresolved' : caseIds.length >= threshold ? 'supported'
      : total - contraryCaseIds.length < threshold ? 'contradicted' : 'unresolved';
  } else if (basis !== 'example' && (missing.length || report.missing) && status !== 'mixed') status = 'unresolved';
  return { id, claim, scope, evidenceKind, basis, split: report.split, coverage, status, caseIds, contraryCaseIds, missing, onSupport, onContrary };
}

function prioritize(experiments, results, reports, preserve) {
  const open = new Map(results.filter(h => ['mixed', 'unresolved'].includes(h.status) || h.missing.length).map(h => [h.id, h]));
  const eligible = [], skipped = [];
  for (const exp of experiments.values()) {
    const { id, predictions, requires = [], changes, cost, nextAction, stopIf } = exp;
    text(nextAction, 'nextAction');
    text(stopIf, 'stopIf');
    strings(changes, 'changes');
    check(Array.isArray(requires), 'requires 需要数组');
    check(Number.isFinite(cost) && cost >= 0 && predictions && typeof predictions === 'object', `${id} 成本或预测错误`);
    const conflicts = changes.filter(change => preserve.includes(change));
    const missing = [], evidence = [];
    for (const requirement of requires) {
      const { check: checkId, code, evidenceKind, runId, stepSeq, caseId } = typeof requirement === 'string' ? { check: requirement } : requirement;
      const report = reports.get(checkId);
      check(report, `${id} 试验前提引用不存在`);
      const matches = report.cases.filter(c => c.status === 'observed' && (code === undefined || c.code === code) &&
        (evidenceKind === undefined || c.evidenceKind === evidenceKind) && (runId === undefined || c.ids.includes(runId)) &&
        (stepSeq === undefined || c.detail.stepSeq === stepSeq) && (caseId === undefined || c.caseId === caseId));
      if (!matches.length) missing.push(checkId);
      else evidence.push(...matches.map(c => c.caseId));
    }
    const ids = [];
    for (const [h, prediction] of Object.entries(predictions)) {
      check(results.some(item => item.id === h), `${id} 解释引用不存在`);
      if (prediction == null) continue;
      text(prediction, 'prediction');
      if (open.has(h)) ids.push(h);
    }
    const separates = [];
    for (const [i, a] of ids.entries()) for (const b of ids.slice(i + 1)) {
      if (predictions[a] !== predictions[b] && open.get(a).onSupport !== open.get(b).onSupport) separates.push([a, b]);
    }
    if (conflicts.length || missing.length || !separates.length) { skipped.push({ id, conflicts, missing, separates }); continue; }
    eligible.push({ decisionId: id, nextAction, stopIf, changes, cost, separates, caseIds: evidence,
      contraryCaseIds: ids.flatMap(h => open.get(h).contraryCaseIds), missing: ids.flatMap(h => open.get(h).missing) });
  }
  eligible.sort((a, b) => b.separates.length - a.separates.length || Number(!a.caseIds.length) - Number(!b.caseIds.length) ||
    a.changes.length - b.changes.length || a.cost - b.cost || a.decisionId.localeCompare(b.decisionId, 'en'));
  return { next: eligible[0] ?? null, skipped };
}

/** Recompute from JSON only. A digest matches a supplied plan, not its date or the truth of a report. */
export function analyzeFunStudy(input, { traces = new Map(), plan: saved, focus, prediction } = {}) {
  const { game, build, plan, runs, search, observations = [] } = input;
  text(game, 'game');
  text(build, 'build');
  check(Array.isArray(runs) && Array.isArray(observations), '需要原始 runs 和观察数组');
  const planSha256 = digest(JSON.stringify(plan ?? null));
  check((plan?.game ?? game) === game && (plan?.build ?? build) === build &&
    (input.planSha256 === undefined || planSha256 === input.planSha256) && (!saved || isDeepStrictEqual(plan, saved)), '计划、问题或构建不匹配');
  const { checks, hypotheses, experiments, variants } = protocol(plan);
  for (const [sha256, ledger] of traces) {
    check(typeof sha256 === 'string' && ledger && typeof ledger === 'object', '轨迹格式无效');
  }
  const journey = journeys(input, variants, traces);
  const byRun = new Map(journey.runs.map(r => [r.id, r]));
  const branches = branchTable(runs.flatMap(({ branch, steps }, i) => branch ? [{ ...journey.runs[i], branch,
    receipt: { step: steps[branch.seq], endResults: steps.at(-1)?.results } }] : []));
  const patterns = branchPatterns(branches.rows, plan.referenceAction, plan.objectives);
  const annotations = Map.groupBy(observations.entries(), ([, item]) => item.check);
  for (const id of annotations.keys()) check(checks.has(id) && sourceOf(checks.get(id)) !== 'simulation', `人工观察不能代替规则检查 ${id}`);
  const reports = new Map();
  for (const spec of checks.values()) if (sourceOf(spec) === 'simulation') {
    reports.set(spec.id, observe(spec, { byRun, input, variants, branches }));
  }
  for (const spec of checks.values()) if (sourceOf(spec) !== 'simulation') {
    const anchors = reports.get(spec.scope)?.cases.filter(c => c.status === 'observed' && c.evidenceKind === 'simulation');
    reports.set(spec.id, observe(spec, { byRun, input, variants, branches, observations: annotations, anchors }));
  }
  const results = Array.from(hypotheses.values(), h => evaluate(h, reports.get(h.scope)));
  const selection = prioritize(experiments, results, reports, plan.preserve);
  const gaps = [];
  for (const report of reports.values()) {
    if (report.transformation?.uncoveredPairs) gaps.push(`${report.id} 有 ${report.transformation.uncoveredPairs} 组四格缺证，不能推断反转`);
    if (report.kind === 'payoffWindow') {
      const missing = report.cases.filter(c => c.status === 'uncovered');
      if (missing.length) gaps.push(`${report.id} 缺少完整的投入与截止对照，见 ${missing[0].caseId}（${missing[0].detail.reason}）`);
    }
  }
  const incomplete = journey.runs.filter(run => Object.values(run.stocks).some(s => s.status !== 'observed'));
  if (incomplete.length) gaps.push(`${incomplete.length} 条记录存量缺失或无法核平，相关存量不参与比较`);
  if (!journey.runs.some(r => r.origin === 'normal' && r.count && ['won', 'lost', 'natural'].includes(r.end))) gaps.push('缺完整普通开局，不能估计出现频率');
  if (!journey.runs.some(r => r.clips.some(c => c.clock === 'presentation'))) gaps.push('缺对应实拍，无法判断可见性');
  if (![...reports.values()].some(r => r.evidenceKind === 'human-playtest' && r.cases.some(c => c.status === 'observed'))) gaps.push('缺获同意的真人观察，不能判定偏好');
  if (hypotheses.size < 2) gaps.push('仅有局部解释，不能据此选择整作方向');
  if (!search) gaps.push('仅在所交记录内寻找反例，未验证搜索覆盖');
  else if (search.exhausted?.length || search.failures?.length || search.coverage?.some(row => !row.exhaustive)) gaps.push('搜索未覆盖全部操作，不能声称唯一解或不可达');
  if (!selection.next) {
    const feasible = selection.skipped.filter(s => !s.conflicts.length && s.separates.length);
    const common = feasible[0]?.missing.find(id => feasible.every(s => s.missing.includes(id)));
    if (common) {
      const spec = checks.get(common);
      gaps.push(`研究前先核对 ${common} 的所需结果（${spec.criterion ?? spec.event ?? spec.kind}），所有可行对照均缺这项前提`);
    } else gaps.push('没有能分开未决解释的可用试验，按缺证项补采或重新提出解释');
  }
  const selected = focus ?? plan.focus;
  const segment = selected || prediction || runs.some(r => r.steps.some(s => s.offered.length > 1))
    ? revealDecision(input, { ...selected, prediction }) : null;
  const feedback = [...reports.values()].filter(r => r.evidenceKind === 'human-playtest').flatMap(r =>
    r.cases.filter(c => c.status === 'observed').map(c => ({ check: r.id, runId: c.ids[0], caseId: c.caseId, code: c.code, ...c.detail })));
  const segmentFeedback = feedback.filter(f => segment && segment.runId === f.runId && segment.decision.seq === f.stepSeq);
  if (segment) {
    const payoffs = [];
    for (const report of reports.values()) {
      if (report.kind !== 'choicePayoff') continue;
      const row = report.cases.find(r => r.ids[0] === segment.runId && r.detail.stepSeq === segment.decision.seq);
      if (row) payoffs.push({ check: report.id, caseId: row.caseId, action: report.action, code: row.code,
        status: row.status, contraryCaseIds: results.filter(h => h.scope === report.id).flatMap(h => h.contraryCaseIds) });
    }
    if (payoffs.length) segment.payoffs = payoffs;
  }
  if (segment && !segmentFeedback.length) gaps.push('本次选择没有对应步骤的真人意见，其他片段的评价不代入');
  strings(plan.decided ?? [], 'decided');
  return { game, build, question: plan.question, decision: plan.decision, preserve: plan.preserve, alternatives: plan.alternatives,
    planSha256, planStatus: saved ? 'matched' : 'exploratory', journey, segment, segmentFeedback, feedback, decided: plan.decided ?? [],
    branches: { compared: branches.rows.length, excluded: branches.excluded, ...patterns },
    checks: plan.checks.map(spec => reports.get(spec.id)), hypotheses: results, ...selection, gaps, search: search ?? null,
    limit: '仅对所交条件和原件复算。搜索覆盖由项目声明，改法均待验证。模拟、实拍、画像和真人分别判读。' };
}
