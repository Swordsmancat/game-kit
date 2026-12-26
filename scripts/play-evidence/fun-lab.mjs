import { analyzeTrace, check, difference, text } from './fun-trace.mjs';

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
function summarize(runs) {
  const { source, cohort } = runs[0];
  const counts = { source, cohort, started: runs.length, interrupted: 0, completed: 0, reached: 0, formed: 0,
    withChance: 0, withTrigger: 0, withPayoff: 0, chances: 0, used: 0, paid: 0,
    withBurst: 0, withAttributedBurst: 0, staged: 0, visual: 0 };
  const examples = new Map();
  function note(key, run) { if (!examples.has(key)) examples.set(key, run.id); }
  for (const run of runs) {
    const { payoff: p, domination: d, evolution: e } = run;
    if (!run.complete) { counts.interrupted++; note('interrupted', run); continue; }
    counts.completed++;
    if (!run.reached) { note('unreached', run); continue; }
    counts.reached++;
    counts.formed += Number(p.readyMs !== null);
    counts.withChance += Number(p.chances > 0);
    counts.withTrigger += Number(p.used > 0);
    counts.withPayoff += Number(p.paid > 0);
    counts.chances += p.chances;
    counts.used += p.used;
    counts.paid += p.paid;
    if (p.readyMs === null) note('notFormed', run);
    else if (!p.chances) note('noChance', run);
    if (p.chances > p.used) note('unused', run);
    if (p.used > p.paid) note('noImpact', run);
    if (p.paid) note('payoff', run);
    if (d) {
      if (d.afterReady.firstMs !== null) counts.withBurst++;
      if (d.attributed.firstMs !== null) { counts.withAttributedBurst++; note('burst', run); }
      else if (d.afterReady.firstMs !== null) note('unattributedBurst', run);
      else if (p.readyMs !== null) note('noBurst', run);
    }
    if (e.transitions.length) {
      counts.staged++;
      if (e.transitions.every(t => t.visual.status === 'sampled')) { counts.visual++; note('visual', run); }
      else note('visualGap', run);
    }
  }
  if (!runs[0].domination) counts.withBurst = counts.withAttributedBurst = null;
  return { ...counts, examples: Object.fromEntries(examples) };
}

function findings(cohorts, pairs) {
  const rows = [];
  const suggest = (id, run, next) => rows.push({ id, run, next });
  const checks = {
    interrupted: '补齐中断前后的记录，不把中断计作没兑现。',
    unreached: '未抵达目标场景，回看前段失利或退出原因；不计作缺乏兴趣。',
    notFormed: '核对何时能拿齐材料；用同进度成型试验区分拿不到与成型后仍平淡。',
    noChance: '已成型却没有适用局面；换一处有目标的场景再比。',
    unused: '有机会未触发；复看决定前线索与实际输入，区分没发现和主动放弃。',
    noImpact: '已触发却未产生可追溯后果；查打空、时序与父事件漏记。',
    payoff: '原速复看第一次兑现，问玩家能否指出自己改变了什么、是否值得再试。',
    burst: '保留成型后的集中清场，另试疏散目标，核对是不是同一组合造成。',
    unattributedBurst: '全场清除达到窗口目标，目标链未达到；查其他来源，不归功于该构筑。',
    noBurst: '成型后未达到预设窗口；只换敌群密度或延长兑现机会再试。',
    visualGap: '补齐前中后同机位实拍；不同取景不能比较。',
  };
  for (const group of cohorts) for (const [key, run] of Object.entries(group.examples)) {
    if (Object.hasOwn(checks, key)) suggest(key, run, checks[key]);
  }
  if (!cohorts.some(g => g.source === 'normal' && g.completed)) suggest('normalMissing', null, '缺少完整普通开局；特设战斗不能证明出现频率。');
  if (!cohorts.some(g => g.visual)) suggest('framesMissing', null, '没有完整的同机位三阶段图像，不能判断画面演化。');
  for (const [kind, group] of Object.entries(pairs)) {
    if (!group.comparable) suggest(`${kind}.missing`, null, '缺少可比对照，检查起点、敌阵、随机条件和唯一变量。');
    const seen = new Set();
    for (const row of group.pairs) {
      if (row.status !== 'comparable') continue;
      const result = kind === 'contribution' ? row.outcome : row.behavior;
      if (seen.has(result)) continue;
      seen.add(result);
      const next = {
        changed: '复看新增和失去的实际作用路径；换一组未调过的敌阵检查。',
        same: kind === 'contribution' ? '胜负未反转，核对目标收益、代价和固定解。' : '作用路径相同；检查是否只改数值、次数或未记录语义。',
        uncovered: '没有实际作用事件，不能判断行为质变。',
        rescue: '保留翻盘输入，再试不操作、提前与延后；确认玩家能利用当时的线索。',
        regression: '保留反向输局，核对新操作的机会成本。',
        unknown: '无完整胜负对照，改看实收目标或补齐结果。',
      }[result];
      suggest(`${kind}.${result}`, row.after, next);
    }
  }
  return rows;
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
  const traces = new Map(), paths = new Map(), groups = new Map();
  for (const run of runs) {
    text(run?.id, 'run.id');
    text(run.cohort, `${run.id}.cohort`);
    check(!traces.has(run.id), `重复 run.id ${run.id}`);
    check(run.source === 'normal' || run.source === 'probe', `${run.id}.source 应为 normal 或 probe`);
    check((run.target === undefined || run.target === target) && (run.build === undefined || run.build === build) &&
      (run.clock === undefined || run.clock === clock) &&
      (run.game === undefined || run.game === input.game), `${run.id} 项目、版本或时钟不符`);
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
  const cohorts = Array.from(groups.values(), summarize);
  return { build, target, clock, windowMs, minDefeats,
    objective: objective ? { metric: objective.metric, direction: objective.direction } : null,
    cohorts, ...comparisons, runs: Array.from(traces.values(), trace => trace.summary),
    findings: findings(cohorts, comparisons),
    limit: '仅复算项目提交的事件和采样。行为差异与成型爆发不是乐趣分，也不证明真人发现、喜爱或版本一致。' };
}
