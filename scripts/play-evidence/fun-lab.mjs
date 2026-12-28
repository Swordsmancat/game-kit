import { analyzeTrace, check, difference, text } from './fun-trace.mjs';
import { buildContrasts } from './fun-build.mjs';

const experiments = ['growth', 'combo', 'contribution'];
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

export function checkConditions(c, path) {
  for (const key of ['start', 'enemy', 'action']) text(c?.[key], `${path}.${key}`);
  check(Number.isSafeInteger(c.seed) && c.seed >= 0, `${path}.seed 需要非负整数`);
  check(Array.isArray(c.loadout), `${path}.loadout 需要有序数组`);
  for (const part of c.loadout) text(part, `${path}.loadout`);
  for (const [key, value] of Object.entries(c)) {
    check(key === 'loadout' || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value),
      `${path}.${key} 额外控制条件应为标量`);
  }
}

function comboControl(a, b) {
  if (b.length < 2) return null;
  if (a.length === b.length && same(a.toSorted(), b.toSorted())) return 'reorder';
  if (a.length !== b.length - 1) return null;
  let i = 0;
  for (const part of b) if (part === a[i]) i++;
  return i === a.length ? 'remove-one' : null;
}

function contrast(kind, left, right, direction) {
  const a = left.run.conditions, b = right.run.conditions;
  const before = left.summary, after = right.summary;
  const reasons = [];
  if (!before.complete || !after.complete) reasons.push('记录中断');
  if (!before.reached || !after.reached) reasons.push('未抵达');
  if (before.source !== 'probe' || after.source !== 'probe') reasons.push('对照必须使用独立试验');
  if (before.cohort !== after.cohort) reasons.push('cohort 不同');
  let control = null;
  if (!a || !b) reasons.push('缺少控制条件');
  else {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (key !== 'action' && key !== 'loadout' && a[key] !== b[key]) reasons.push(`${key} 不同`);
    }
    const sameBuild = same(a.loadout, b.loadout), sameAction = a.action === b.action;
    if (kind === 'contribution') {
      if (!sameBuild) reasons.push('操作对照同时改变了构筑');
      if (sameAction) reasons.push('操作未改变');
    } else {
      if (!sameAction) reasons.push('操作不同');
      if (sameBuild) reasons.push('构筑未改变');
      if (kind === 'combo') {
        control = comboControl(a.loadout, b.loadout);
        if (!control) reasons.push('组合对照不是同件换序或逐件去除');
      }
    }
  }
  const pair = { before: before.id, after: after.id, cohort: before.cohort, control };
  if (reasons.length) return { ...pair, status: 'incomparable', reasons };
  const gained = difference(right.signatures, left.signatures), lost = difference(left.signatures, right.signatures);
  const gain = before.value === null || after.value === null ? null : (after.value - before.value) * (direction === 'min' ? -1 : 1);
  check(gain === null || Number.isFinite(gain), '目标差值超出范围');
  const outcome = before.won === null || after.won === null ? 'unknown' : before.won === after.won ? 'same' : after.won ? 'rescue' : 'regression';
  return { ...pair, status: 'comparable', gained, lost, outcome, gain,
    behavior: gained.count || lost.count ? 'changed' : before.behaviors ? 'same' : 'uncovered',
    actions: [a.action, b.action], loadouts: [a.loadout, b.loadout],
    delta: { impacts: after.impacts - before.impacts, defeats: after.defeats - before.defeats,
      paid: after.payoff.paid - before.payoff.paid, durationMs: after.durationMs - before.durationMs } };
}

// Interrupted runs stay in the entry denominator but never become completed failures.
function summarize(runs, footageOnly) {
  const { source, cohort } = runs[0];
  const counts = { source, cohort, started: runs.length, interrupted: 0, completed: 0, reached: 0, formed: 0,
    withChance: 0, withTrigger: 0, withPayoff: 0, withPostPayoffOpportunity: 0, chances: 0, used: 0, paid: 0,
    postPayoffOpportunities: 0, postPayoffActionable: 0, postPayoffActionableUnused: 0,
    risk: 0, actionable: 0, actionableUnused: 0, untriggered: 0, blocked: 0, noImpact: 0,
    withBurst: 0, withAttributedBurst: 0, staged: 0, visual: 0 };
  const examples = new Map();
  function note(key, run) {
    if (!examples.has(key) || run.id < examples.get(key)) examples.set(key, run.id);
  }
  for (const run of runs) {
    const { payoff: p, domination: d, evolution: e } = run;
    if (!run.complete) { counts.interrupted++; note('interrupted', run); continue; }
    counts.completed++;
    if (!run.reached) { note('unreached', run); continue; }
    counts.reached++;
    if (e.transitions.length) {
      counts.staged++;
      if (e.transitions.every(t => t.visual.status === 'sampled')) { counts.visual++; note('visual', run); }
      else note('visualGap', run);
    } else if (footageOnly) note('visualGap', run);
    if (footageOnly) continue;
    counts.formed += Number(p.readyMs !== null);
    counts.withChance += Number(p.chances > 0);
    counts.withTrigger += Number(p.used > 0);
    counts.withPayoff += Number(p.paid > 0);
    for (const field of ['risk', 'chances', 'used', 'paid', 'actionable', 'actionableUnused', 'untriggered', 'blocked', 'noImpact']) {
      counts[field] += p[field];
    }
    if (p.readyMs === null) note('notFormed', run);
    else if (!p.chances) note('noChance', run);
    if (p.untriggered > p.actionableUnused) note('unused', run);
    if (p.actionableUnused) note('actionableUnused', run);
    if (p.blocked) note('blocked', run);
    if (p.noImpact) note('noImpact', run);
    if (p.paid) note('payoff', run);
    if (p.postPayoff?.opportunities) {
      counts.withPostPayoffOpportunity++;
      counts.postPayoffOpportunities += p.postPayoff.opportunities;
      counts.postPayoffActionable += p.postPayoff.actionable;
      counts.postPayoffActionableUnused += p.postPayoff.actionableUnused;
    }
    if (run.won === true && p.readyMs !== null && !p.used) note('wonWithoutTrigger', run);
    if (run.won === false && p.paid) note('lostWithPayoff', run);
    if (d) {
      if (d.afterReady.firstMs !== null) counts.withBurst++;
      if (d.attributed.firstMs !== null) { counts.withAttributedBurst++; note('burst', run); }
      else if (d.afterReady.firstMs !== null) note('unattributedBurst', run);
      else if (p.paid) note('noBurst', run);
    }
  }
  if (footageOnly || !runs[0].domination) counts.withBurst = counts.withAttributedBurst = null;
  return { ...counts, examples: Object.fromEntries(examples) };
}

function findings(cohorts, pairs, control, footageOnly) {
  const rows = [];
  const suggest = (id, run, next) => rows.push({ id, run, next });
  const checks = {
    interrupted: '记录中断，补齐前后片段。',
    unreached: '未抵达目标场景，核对记录的中止原因。',
    notFormed: '未记录目标前提成立，先核对成型条件与采集范围。',
    noChance: control === 'automatic' ? '已成型，未记录自动触发条件成立。仅处于风险中的对象不计作机会。' : '已成型，未记录适用机会。',
    unused: control === 'automatic' ? '自动条件成立后未见触发，核对规则结算和阻止记录。' : '记录了机会，未见触发或阻止。尚未确认存在可执行的玩家窗口。',
    actionableUnused: '已确认可执行的玩家窗口内未见触发。复看当时线索、输入与接收记录，不推断动机。',
    blocked: '请求被阻止，核对结算原因与实际额度。',
    noImpact: '已触发却未产生可追溯后果，查作用对象、时序与父事件漏记。',
    payoff: '复看第一次可追溯后果，对照未发生时的局面和结算。',
    wonWithoutTrigger: '本局未见目标触发仍获胜，保留这条胜局作对照。',
    lostWithPayoff: '本局目标已兑现仍落败，核对后续局面与其他代价。',
    burst: '保留成型后的集中清场，另试疏散目标，核对是不是同一组合造成。',
    unattributedBurst: '全场清除达到窗口目标，目标链未达到；查其他来源，不归功于该构筑。',
    noBurst: '成型后未达到预设窗口；只换敌群密度或延长兑现机会再试。',
    visualGap: '补齐前中后同机位实拍；不同取景不能比较。',
  };
  for (const group of cohorts) for (const [key, run] of Object.entries(group.examples)) {
    if (Object.hasOwn(checks, key)) suggest(key, run, checks[key]);
  }
  if (!cohorts.some(g => g.visual)) suggest('framesMissing', null, '没有完整的同机位三阶段图像，不能判断画面演化。');
  if (footageOnly) return rows;
  if (!cohorts.some(g => g.source === 'normal' && g.completed)) suggest('normalMissing', null, '缺少完整普通开局；特设战斗不能证明出现频率。');
  for (const [kind, group] of Object.entries(pairs)) {
    if (!group.comparable) suggest(`${kind}.missing`, null, '缺少可比对照，检查起点、敌阵、随机条件和唯一变量。');
    for (const row of group.pairs) {
      if (!row.representative) continue;
      const result = kind === 'contribution' ? row.outcome : row.behavior;
      const next = {
        changed: '复看新增和失去的实际作用路径；换一组未调过的敌阵检查。',
        same: kind === 'contribution' ? '胜负未反转，核对目标收益、代价和固定解。' : '作用路径相同；检查是否只改数值、次数或未记录语义。',
        uncovered: '没有实际作用事件，不能判断行为质变。',
        rescue: '保留战果反转的两条分支，复核第一处实际分歧与可复现条件。',
        regression: '保留反向输局，核对新操作的机会成本。',
        unknown: '无完整胜负对照，改看实收目标或补齐结果。',
      }[result];
      rows.push({ id: `${kind}.${result}`, before: row.before, run: row.after, next });
    }
  }
  return rows;
}

// Preserve both witnesses, including a loss despite a new path, and distinguish
// a measured zero from an unmeasured payoff. Use IDs to break equivalent ties.
function representatives(cohorts, comparisons) {
  const ids = new Set(cohorts.flatMap(group => Object.values(group.examples)));
  for (const group of Object.values(comparisons)) {
    const selected = new Map();
    for (const row of group.pairs) {
      if (row.status !== 'comparable') continue;
      const key = JSON.stringify([row.cohort, row.control, row.behavior, row.outcome, row.gain === null ? null : Math.sign(row.gain)]);
      const old = selected.get(key);
      if (!old || row.before < old.before || (row.before === old.before && row.after < old.after)) selected.set(key, row);
    }
    for (const row of selected.values()) {
      row.representative = true;
      ids.add(row.before);
      ids.add(row.after);
    }
  }
  return [...ids];
}

/** Analyze one build and one intended payoff. No score or pass/fail for enjoyment. */
export function analyzeFunLab(input) {
  text(input?.build, 'build');
  const { build, target, clock, windowMs, minDefeats, objective, runs, pairs = [] } = input;
  text(target, 'target');
  check(['simulation', 'presentation'].includes(clock), 'clock 需要 simulation 或 presentation');
  if (windowMs !== undefined || minDefeats !== undefined) {
    check(Number.isFinite(windowMs) && windowMs > 0 && Number.isSafeInteger(minDefeats) && minDefeats > 0,
      '需同时给定正 windowMs 和正整数 minDefeats');
  }
  if (objective !== undefined) {
    text(objective?.metric, 'objective.metric');
    check(['min', 'max'].includes(objective.direction), 'objective.direction 应为 min 或 max');
  }
  check(Array.isArray(runs) && Array.isArray(pairs), 'runs 与 pairs 需要数组');
  const { control = 'unknown', readyPredicate = null, opportunityUnit = null } = input;
  check(['player', 'automatic', 'unknown'].includes(control), 'control 需要 player、automatic 或 unknown');
  if (control !== 'unknown' || readyPredicate !== null || opportunityUnit !== null) {
    text(readyPredicate, 'readyPredicate');
    text(opportunityUnit, 'opportunityUnit');
  }
  const footageOnly = input.footageOnly ?? (clock === 'presentation' && readyPredicate === null && !pairs.length &&
    runs.every(run => Array.isArray(run?.events) && run.events.every(event => !event?.role || event.role === 'step')));
  check(typeof footageOnly === 'boolean' && (!footageOnly || !pairs.length), 'footageOnly 仅用于无玩法对照的画面测量');
  const traces = new Map(), paths = new Map(), groups = new Map();
  for (const run of runs) {
    text(run?.id, 'run.id');
    text(run.cohort, `${run.id}.cohort`);
    check(!traces.has(run.id), `重复 run.id ${run.id}`);
    check(run.source === 'normal' || run.source === 'probe', `${run.id}.source 应为 normal 或 probe`);
    check((run.target === undefined || run.target === target) && (run.build === undefined || run.build === build) &&
      (run.clock === undefined || run.clock === clock) &&
      (run.game === undefined || run.game === input.game), `${run.id} 项目、版本或时钟不符`);
    check((run.control === undefined || run.control === control) &&
      (run.readyPredicate === undefined || run.readyPredicate === readyPredicate) &&
      (run.opportunityUnit === undefined || run.opportunityUnit === opportunityUnit), `${run.id} 成型条件、机会单位或 control 不同，需拆分目标`);
    if (run.conditions !== undefined) checkConditions(run.conditions, run.id);
    if (run.won != null) check(typeof run.won === 'boolean', `${run.id}.won 无效`);
    if (run.value != null) check(objective && Number.isFinite(run.value), `${run.id}.value 缺少目标或不是有限数`);
    const trace = analyzeTrace(run, input, paths);
    traces.set(run.id, trace);
    const group = JSON.stringify([run.source, run.cohort]);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(trace.summary);
  }
  const comparisons = Object.fromEntries(experiments.map(name => [name, { comparable: 0, incomparable: 0, pairs: [] }]));
  const seen = new Set();
  for (const { kind, before, after } of pairs) {
    const key = JSON.stringify([kind, before, after]);
    check(experiments.includes(kind) && traces.has(before) && traces.has(after) && before !== after && !seen.has(key),
      '对照类型、引用、重复配对或自比错误');
    seen.add(key);
    const pair = contrast(kind, traces.get(before), traces.get(after), objective?.direction);
    comparisons[kind][pair.status]++;
    comparisons[kind].pairs.push(pair);
  }
  const cohorts = Array.from(groups.values(), group => summarize(group, footageOnly));
  const representativeIds = representatives(cohorts, comparisons);
  const transformations = (input.transformations ?? []).map(spec => {
    check(!footageOnly && objective && Array.isArray(spec.ids) && new Set(spec.ids).size === spec.ids.length && spec.ids.length <= 4,
      '四格对照需要独立记录和可比目标');
    const rows = spec.ids.map(id => {
      const run = traces.get(id)?.run;
      check(run?.source === 'probe' && run.conditions, '缺少四格对照的受控分支');
      const { start, seed } = run.conditions;
      return { id, rootId: start, seed, policy: run.cohort, cost: run.cost, conditions: run.conditions,
        results: { ...run.contributions, [objective.metric]: run.complete && run.reached ? run.value : null } };
    });
    const cases = [];
    const report = buildContrasts({ ...spec, ...objective }, rows, (code, ids, detail, status = 'observed') => cases.push({ code, ids, detail, status }));
    return { ...report, cases };
  });
  return { build, target, clock, windowMs, minDefeats, readyPredicate, opportunityUnit, control, footageOnly, representativeIds,
    objective: objective ? { metric: objective.metric, direction: objective.direction } : null,
    cohorts, ...comparisons, transformations, runs: Array.from(traces.values(), trace => trace.summary),
    findings: findings(cohorts, comparisons, control, footageOnly),
    limit: '仅复算项目提交的事件和采样。行为差异与成型爆发不是乐趣分，也不证明真人发现、喜爱或版本一致。' };
}
