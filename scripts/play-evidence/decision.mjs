function record(value, path) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${path} 应为对象`);
}

function list(value, path) {
  if (!Array.isArray(value)) throw new Error(`${path} 应为数组`);
}

function text(value, path, seen) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${path} 应为非空字符串`);
  if (seen?.has(value)) throw new Error(`${path} 重复：${value}`);
}

function number(value, path, nonnegative = false) {
  if (!Number.isFinite(value) || (nonnegative && value < 0)) {
    throw new Error(`${path} 应为${nonnegative ? '非负' : ''}有限数`);
  }
}

// Recovery is a separate paired observation. Costs here describe actual consumption on each branch.
function compareRecovery(trial, path) {
  record(trial, path);
  const controls = ['failure', 'loss', 'aid', 'usage'];
  const { keep, switch: change, bypass } = trial;
  for (const key of ['keep', 'switch', 'bypass']) {
    if (key === 'bypass' && !Object.hasOwn(trial, key)) continue;
    const branch = trial[key], at = `${path}.${key}`;
    record(branch, at);
    for (const field of controls) text(branch[field], `${at}.${field}`);
    text(branch.action, `${at}.action`);
    number(branch.cost, `${at}.cost`, true);
    for (const field of ['won', 'advanced']) {
      if (branch[field] !== null && typeof branch[field] !== 'boolean') throw new Error(`${at}.${field} 应为布尔值或 null`);
    }
  }
  if (bypass && bypass.won !== null) throw new Error(`${path}.bypass.won 绕过未再战，应为 null`);
  const reasons = controls.filter(key => keep[key] !== change[key]).map(key => `${key} 不同`);
  if (keep.action === change.action) reasons.push('action 未改变');
  for (const key of ['keep', 'switch']) {
    for (const field of ['won', 'advanced']) if (trial[key][field] === null) reasons.push(`${key}.${field} 未知`);
  }
  const comparable = !reasons.length;
  const success = change.won && change.advanced;
  return { keep, switch: change, bypass: bypass ?? null, comparable, reasons,
    recovered: comparable ? !keep.won && success : null,
    changedOutcome: comparable ? (keep.won && keep.advanced) !== success : null };
}

// Each row controls its own prefix, resources and randomness. Never match action IDs across samples.
function matrix(sample, path, scope, reasons, overBudget) {
  const ids = new Set(), rows = [];
  for (const [i, situation] of sample.situations.entries()) {
    const at = `${path}.situations[${i}]`;
    record(situation, at);
    const { id, visible, start, results } = situation;
    text(id, `${at}.id`, ids);
    ids.add(id);
    if (visible !== null) text(visible, `${at}.visible`);
    text(start, `${at}.start`);
    list(results, `${at}.results`);
    const seen = new Set(), available = new Map();
    for (const [j, result] of results.entries()) {
      const cell = `${at}.results[${j}]`;
      record(result, cell);
      const { action, cost, value } = result;
      text(action, `${cell}.action`, seen);
      if (!scope.actions.has(action)) throw new Error(`${cell}.action 未声明：${action}`);
      seen.add(action);
      text(result.start, `${cell}.start`);
      number(cost, `${cell}.cost`, true);
      if (result.costUnit !== undefined && result.costUnit !== scope.costUnit) {
        throw new Error(`${cell}.costUnit 须与本次预算的 costUnit 相同，异单位分开调查`);
      }
      number(value, `${cell}.value`);
      if (result.start !== start) reasons.push(`${id} / ${action} 起点不符`);
      if (cost > scope.budget) overBudget.push({ situation: id, action, cost });
      else available.set(action, { action, cost, value, met: scope.sign * value >= scope.target });
    }
    for (const action of scope.actions) if (!seen.has(action)) reasons.push(`${id} 缺少操作 ${action}`);
    rows.push({ id, visible, available });
  }
  return rows;
}

// Retain one witness per direction, preferring cases where the objective changes hands.
function findReversals(rows, { actions, sign }) {
  const pairs = [], names = [...actions];
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const evidence = [null, null];
      for (const { id, available } of rows) {
        const a = available.get(names[i]), b = available.get(names[j]);
        if (!a || !b || a.value === b.value) continue;
        const winner = sign * a.value > sign * b.value ? 0 : 1;
        const threshold = a.met !== b.met;
        if (!evidence[winner] || (threshold && !evidence[winner].threshold)) {
          evidence[winner] = { situation: id, winner: winner ? b.action : a.action, threshold };
        }
        if (evidence[0]?.threshold && evidence[1]?.threshold) break;
      }
      if (evidence[0] && evidence[1]) pairs.push({ actions: [names[i], names[j]], evidence,
        threshold: evidence[0].threshold && evidence[1].threshold });
    }
  }
  return pairs;
}

// A policy must commit to one executable action for an entire information set.
function bestAction(group, { actions, sign }, common) {
  let best = null;
  candidate: for (const action of actions) {
    let met = 0, totalValue = 0, totalCost = 0, maxCost = 0;
    for (const row of group) {
      const result = row.available.get(action);
      if (!result) continue candidate;
      met += Number(result.met);
      totalValue += result.value;
      totalCost += result.cost;
      maxCost = Math.max(maxCost, result.cost);
    }
    number(totalValue, `${group[0].id} / ${action} totalValue`);
    number(totalCost, `${group[0].id} / ${action} totalCost`);
    if (common && met === group.length) common.push({ action, maxCost, totalCost });
    if (!best || met > best.met || (met === best.met && (sign * totalValue > sign * best.totalValue ||
        (totalValue === best.totalValue && totalCost < best.totalCost)))) {
      best = { action, met, totalValue, totalCost };
    }
  }
  return best;
}

function policy(rows, groups, scope, fixed, common) {
  for (const group of groups) {
    const best = bestAction(group, scope, common);
    if (!best) return null;
    for (const row of group) row.choice = row.available.get(best.action);
  }
  // Accumulate in the same situation order even if visible groups interleave.
  let met = 0, totalCost = 0, totalValue = 0;
  const choices = rows.map(({ id, visible, choice }) => {
    met += Number(choice.met);
    totalValue += choice.value;
    totalCost += choice.cost;
    return { situation: id, visible, ...choice };
  });
  number(totalValue, `${rows[0].id} totalValue`);
  number(totalCost, `${rows[0].id} totalCost`);
  let gain = null;
  if (fixed) {
    const value = scope.sign * (totalValue - fixed.totalValue) || 0;
    number(value, `${rows[0].id} gain.value`);
    const cost = fixed.totalCost - totalCost;
    const kind = met !== fixed.met ? 'met' : value !== 0 ? 'value' : cost > 0 ? 'cost' : 'none';
    gain = { met: met - fixed.met, value, cost, kind };
  }
  return { met, totalValue, totalCost, choices, gain };
}

function analyzeSample(sample, path, scope) {
  const { id, cohort, situations, reason } = sample;
  text(cohort, `${path}.cohort`);
  list(situations, `${path}.situations`);
  if (!situations.length || Object.hasOwn(sample, 'reason')) text(reason, `${path}.reason`);
  const recovery = Object.hasOwn(sample, 'recovery') ? compareRecovery(sample.recovery, `${path}.recovery`) : null;
  const reasons = [], overBudget = [];
  const report = { id, cohort, situations, status: 'incomparable', reasons, overBudget, common: null,
    cheapestCost: null, reversals: null, fixed: null, visible: null, oracle: null, recovery };
  if (!situations.length) return { ...report, status: 'unreached', reasons: [reason] };
  if (reason) report.reason = reason;
  const rows = matrix(sample, path, scope, reasons, overBudget);
  if (rows.length < 2) reasons.push('局面不足两种');
  if (scope.actions.size < 2) reasons.push('操作不足两种');
  if (reasons.length) return report;

  report.common = [];
  report.fixed = policy(rows, [rows], scope, null, report.common);
  for (const { maxCost } of report.common) report.cheapestCost = Math.min(report.cheapestCost ?? Infinity, maxCost);
  if (!report.fixed) reasons.push('预算内无适用于全部局面的固定操作');
  for (const row of rows) if (row.available.size < 2) reasons.push(`${row.id} 预算内操作不足两种`);
  // A pair can trade places in two rows even if neither action is affordable in a third.
  if (!reasons.length) report.status = 'comparable';
  const reversals = findReversals(rows, scope);
  if (reversals.length || report.status === 'comparable') report.reversals = reversals;
  // Unknown visibility cannot be used as a cue, even alongside known labels.
  const baseline = report.status === 'comparable' ? report.fixed : null;
  if (rows.some(row => row.visible === null)) reasons.push('选前可见信息未知');
  else {
    report.visible = policy(rows, Map.groupBy(rows, row => row.visible).values(), scope, baseline);
    if (!report.visible) reasons.push('同一可见组内无统一可执行操作');
  }
  report.oracle = policy(rows, rows.map(row => [row]), scope, baseline);
  return report;
}

function summarize(cohort, samples) {
  const counts = { cohort, started: samples.length, unreached: 0, reached: 0, incomparable: 0, comparable: 0,
    withCommon: 0, withReversal: 0, withThresholdReversal: 0, visibleComparable: 0, withVisibleGain: 0,
    withVisibleValueGain: 0, withVisibleCostSaving: 0 };
  for (const sample of samples) {
    counts[sample.status]++;
    if (sample.status !== 'unreached') counts.reached++;
    if (sample.status !== 'comparable') continue;
    if (sample.common.length) counts.withCommon++;
    if (sample.reversals.length) counts.withReversal++;
    if (sample.reversals.some(pair => pair.threshold)) counts.withThresholdReversal++;
    if (sample.visible) {
      counts.visibleComparable++;
      if (sample.visible.gain.met > 0) counts.withVisibleGain++;
      if (sample.visible.gain.value > 0) counts.withVisibleValueGain++;
      if (sample.visible.gain.kind === 'cost') counts.withVisibleCostSaving++;
    }
  }
  return counts;
}

/**
 * Analyze supplied observations only. Budget applies per situation. cheapestCost is the smallest
 * worst-case cost among fixed solutions. Policies maximize hits, then directed total value, then
 * minimize total cost, breaking exact ties in declared action order. Positive gains favor switching.
 * A shared visible label means indistinguishable situations. null means unrecorded visibility.
 */
export function analyzeDecision(input) {
  record(input, 'decision');
  const { build, objective, budget, costUnit, actions, samples } = input;
  if (costUnit !== undefined) text(costUnit, 'costUnit');
  text(build, 'build');
  record(objective, 'objective');
  text(objective.metric, 'objective.metric');
  if (!['min', 'max'].includes(objective.direction)) throw new Error('objective.direction 应为 min 或 max');
  number(objective.threshold, 'objective.threshold');
  number(budget, 'budget', true);
  list(actions, 'actions');
  list(samples, 'samples');
  const sign = objective.direction === 'max' ? 1 : -1;
  const scope = { budget, costUnit, sign, target: sign * objective.threshold, actions: new Set() };
  for (const [i, action] of actions.entries()) {
    text(action, `actions[${i}]`, scope.actions);
    scope.actions.add(action);
  }
  const reports = [], ids = new Set();
  for (const [i, sample] of samples.entries()) {
    const path = `samples[${i}]`;
    record(sample, path);
    text(sample.id, `${path}.id`, ids);
    ids.add(sample.id);
    reports.push(analyzeSample(sample, path, scope));
  }
  const cohorts = [];
  for (const [cohort, group] of Map.groupBy(reports, sample => sample.cohort)) cohorts.push(summarize(cohort, group));
  return { build, objective, actions, budget, costUnit: costUnit ?? null, cohorts, samples: reports };
}
