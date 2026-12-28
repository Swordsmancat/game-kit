import { analyzeDecision } from './decision.mjs';
import { checkConditions } from './fun-lab.mjs';
import { check, text } from './fun-trace.mjs';

const key = JSON.stringify;
const entries = object => Object.keys(object).sort().map(k => [k, object[k]]);
const controls = (c, variable) => entries(c).filter(([k]) => k !== 'loadout' && k !== 'action' && k !== variable);
const identity = (row, variable) => [row.split, row.scenario, row.seed, row.policy, controls(row.conditions, variable)];
const finite = value => typeof value === 'boolean' || typeof value === 'string' || Number.isFinite(value);
const win = row => row.results.won === true;

// A repeated prefix collected by several strategies is still one experimental condition.
export function branchTable(runs) {
  const unique = new Map(), excluded = [];
  for (const run of runs) {
    if (!run.branch || run.variant && run.variant !== 'base') continue;
    const { conditions, results, visible, cost } = run.branch;
    const { id, rootId, split, seed, scenario, stocks } = run;
    if (run.branch.seq !== undefined) {
      const { step, endResults } = run.receipt;
      const expected = { ...endResults };
      if (run.end !== 'natural') expected.won = run.end === 'won';
      check(key(entries(expected)) === key(entries(results)) && (cost == null || step.cost === cost), `${id} 分支结算与原始步骤不符`);
    }
    checkConditions(conditions, id);
    check(results && !Array.isArray(results) && typeof results === 'object' && Object.values(results).every(finite), `${id}.results 需要标量结果`);
    check(results.won === undefined || typeof results.won === 'boolean', `${id}.won 无效`);
    if (['won', 'lost'].includes(run.end) && results.won !== undefined) check((run.end === 'won') === results.won, `${id} 结局不符`);
    if (run.origin !== 'probe' || !['won', 'lost', 'natural'].includes(run.end) || conditions.budget == null) {
      excluded.push({ id, reason: '只比较有明确预算、完整结算的特设分支' });
      continue;
    }
    const row = { id, rootId, split, seed, scenario, policy: conditions.followUp ?? run.policy, conditions, results, stocks, visible, cost };
    const k = key([...identity(row), conditions.loadout, conditions.action]);
    if (!unique.has(k)) unique.set(k, row);
    else {
      const previous = unique.get(k);
      if (previous && (key(entries(previous.results)) !== key(entries(results)) || key(entries(previous.stocks)) !== key(entries(stocks)) ||
        previous.cost !== cost || key(previous.visible) !== key(visible))) {
        excluded.push({ id: previous.id, reason: '同一条件结算冲突' });
        unique.set(k, null);
      }
      excluded.push({ id, reason: unique.get(k) ? '重复条件' : '同一条件结算冲突' });
    }
  }
  return { rows: [...unique.values()].filter(Boolean), excluded };
}

export function branchPatterns(rows, referenceAction, objectives = []) {
  const reversals = new Map(), alignments = new Map(), orders = new Map();
  const extrema = [], alternatives = [];
  const conditions = objectives.length ? Map.groupBy(rows, r => key(identity(r))) : null;
  for (const { metric, direction, knownActions, threshold } of objectives) {
    if (knownActions !== undefined) check(Array.isArray(knownActions) && knownActions.every(a => typeof a === 'string') &&
      Number.isFinite(threshold), '找其他解需要已知动作和目标线');
    text(metric, 'objective.metric');
    check(['min', 'max'].includes(direction), '需要独立搜索目标的方向');
    const sign = direction === 'min' ? -1 : 1;
    for (const group of conditions.values()) {
      let best, worst;
      for (const row of group) {
        const value = row.results[metric];
        if (!Number.isFinite(value)) continue;
        if (knownActions && !knownActions.includes(row.conditions.action) && (value - threshold) * sign >= 0 &&
            Number.isFinite(row.cost) && row.cost >= 0 && row.cost <= row.conditions.budget) {
          alternatives.push({ id: row.id, split: row.split, action: row.conditions.action, loadout: row.conditions.loadout,
            metric, value, cost: row.cost, visible: row.visible != null });
        }
        if (!best || (value - best.value) * sign > 0) best = { id: row.id, value };
        if (!worst || (value - worst.value) * sign < 0) worst = { id: row.id, value };
      }
      if (best && worst.value !== best.value) extrema.push({ metric, direction, split: group[0].split, best, worst });
    }
  }
  for (const group of Map.groupBy(rows, r => key([...identity(r), r.conditions.loadout])).values()) {
    const base = group.find(r => r.conditions.action === referenceAction);
    if (base?.results.won == null) continue;
    for (const row of group) {
      if (row === base || row.results.won == null || win(base) === win(row)) continue;
      const { action, start, loadout } = row.conditions;
      const direction = win(row) ? 'rescue' : 'regression';
      const cluster = key([...identity(row), row.visible ?? null, action, direction]);
      if (!reversals.has(cluster)) reversals.set(cluster, { split: row.split, start, from: referenceAction, action, direction, pairs: [] });
      const pair = { before: base.id, after: row.id, loadout };
      reversals.get(cluster).pairs.push(pair);
      const axis = key([row.split, row.policy, action]);
      if (!alignments.has(axis)) alignments.set(axis, { split: row.split, action });
      alignments.get(axis)[direction] ??= pair;
    }
  }
  // Count only strata where both relative orders occur with the same inventory and controls.
  const groups = Map.groupBy(rows.filter(r => r.results.won != null), row =>
    key([...identity(row), row.conditions.action, row.conditions.loadout.toSorted()]));
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const { split, policy, conditions: { loadout, start } } = group[0];
    const inventory = loadout.toSorted();
    const parts = inventory.filter((part, i) => inventory[i - 1] !== part && inventory[i + 1] !== part);
    for (let i = 0; i < parts.length; i++) for (const b of parts.slice(i + 1)) {
      const a = parts[i];
      const { true: first, false: last } = Object.groupBy(group, row => row.conditions.loadout.indexOf(a) < row.conditions.loadout.indexOf(b));
      if (!first || !last) continue;
      const axis = key([split, policy, inventory, a, b]);
      if (!orders.has(axis)) orders.set(axis, { split, policy, inventory, pair: [a, b], starts: new Set(),
        forward: { won: 0, total: 0 }, reverse: { won: 0, total: 0 }, strata: [] });
      const order = orders.get(axis);
      order.starts.add(key([start, group[0].conditions.seed, group[0].conditions.enemy]));
      const count = (side, bucket) => {
        const won = bucket.filter(win).length;
        side.won += won;
        side.total += bucket.length;
        return { won, total: bucket.length, ids: bucket.map(r => r.id) };
      };
      order.strata.push({ start, action: group[0].conditions.action, forward: count(order.forward, first), reverse: count(order.reverse, last) });
    }
  }
  const spread = row => Math.abs(row.forward.won / row.forward.total - row.reverse.won / row.reverse.total);
  return { extrema, alternatives, reversals: [...reversals.values()], opposite: [...alignments.values()].filter(a => a.rescue && a.regression),
    orders: Array.from(orders.values(), row => ({ ...row, starts: row.starts.size })).sort((a, b) => spread(b) - spread(a)) };
}

// Only one declared variable is released. Adjacent swaps and single removals
// use direct lookups; a permutation does not establish that a UI drag was made.
function* neighbors(group, variable) {
  if (variable === 'action' || variable === 'recipient') {
    let low = group[0], high = low;
    for (const item of group) {
      if (item.value < low.value) low = item;
      if (item.value > high.value) high = item;
    }
    if (group.length > 1) yield [low, low === high ? group[1] : high];
    return;
  }
  const byLoadout = new Map(group.map(item => [key(item.row.conditions.loadout), item]));
  for (const item of group) {
    const parts = item.row.conditions.loadout;
    for (let i = 0; i < parts.length; i++) {
      if (variable === 'remove-one' ? parts[i] === parts[i - 1] : !i || parts[i - 1] >= parts[i]) continue;
      const neighbor = variable === 'remove-one' ? parts.toSpliced(i, 1) : parts.toSpliced(i - 1, 2, parts[i], parts[i - 1]);
      const other = byLoadout.get(key(neighbor));
      if (other) yield [item, other, variable === 'remove-one' ? [parts[i]] : [parts[i - 1], parts[i]]];
    }
  }
}

export function sameResult(rows, spec) {
  const { match, contrast, variable = 'reorder' } = spec;
  check(['reorder', 'remove-one', 'action', 'recipient'].includes(variable), `${spec.id}.variable 无效`);
  check(Array.isArray(match) && match.length > 0, `${spec.id}.match 需要战果字段`);
  for (const field of match) text(field, 'match');
  text(contrast, 'contrast');
  const buckets = new Map();
  let missing = 0;
  for (const row of rows) {
    const value = contrast.endsWith('.end') ? row.stocks[contrast.slice(0, -4)]?.end : row.results[contrast];
    if (!Number.isFinite(value) || match.some(field => !Object.hasOwn(row.results, field))) { missing++; continue; }
    if (spec.where && Object.entries(spec.where).some(([field, expected]) => row.results[field] !== expected)) continue;
    const result = match.map(field => row.results[field]);
    if (variable === 'recipient' && row.conditions.recipient == null) { missing++; continue; }
    const fixed = variable === 'action' ? row.conditions.loadout : variable === 'recipient'
      ? [row.conditions.action, row.conditions.loadout] : row.conditions.action;
    const k = key([...identity(row, variable === 'recipient' ? variable : undefined), fixed, result]);
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push({ row, result, value });
  }
  const examples = [];
  for (const group of buckets.values()) {
    if (group.length < 2) continue;
    const witnesses = new Map();
    for (const [a, b, parts] of neighbors(group, variable)) {
      const code = contrast.endsWith('.end') ? (a.value > 0) === (b.value > 0) ? 'sameSurvival' : 'oppositeSurvival'
        : a.value === b.value ? 'sameValue' : 'differentValue';
      const gap = Math.abs(a.value - b.value);
      const relation = key([code, parts]);
      if (!witnesses.has(relation) || witnesses.get(relation).gap < gap) witnesses.set(relation, { code, gap, variable, parts,
        ids: [a.row.id, b.row.id], result: Object.fromEntries(match.map((field, i) => [field, a.result[i]])), values: [a.value, b.value] });
    }
    examples.push(...witnesses.values());
  }
  examples.sort((a, b) => Number(b.code === 'oppositeSurvival') - Number(a.code === 'oppositeSurvival') || b.gap - a.gap);
  return { examples, missing };
}

// Never let the best hindsight action fill a missing cell or stand in for a visible policy.
export function fixedSolutions(rows, spec, build) {
  const { actions, objective, budget, costUnit } = spec;
  check(Array.isArray(actions) && actions.length >= 2, `${spec.id} 需要至少两种操作`);
  const candidates = rows.filter(r => actions.includes(r.conditions.action));
  const samples = [];
  for (const group of Map.groupBy(candidates, r => key([r.split, r.policy, r.conditions.loadout, r.conditions.budget])).values()) {
    const situations = [];
    const ids = [];
    for (const cells of Map.groupBy(group, r => key(identity(r))).values()) {
      const { id, conditions: { start }, visible } = cells[0];
      const results = [];
      for (const cell of cells) {
        ids.push(cell.id);
        const value = cell.results[objective.metric];
        if (Number.isFinite(value) && Number.isFinite(cell.cost)) results.push({ start, action: cell.conditions.action, cost: cell.cost, value });
      }
      situations.push({ id, start, visible: typeof visible === 'string' && cells.every(c => c.visible === visible) ? visible : null, results });
    }
    samples.push({ id: group[0].id, cohort: group[0].split, situations, ids });
  }
  return analyzeDecision({ build, actions, objective, budget, costUnit, samples }).samples
    .map((sample, i) => ({ ...sample, ids: samples[i].ids }));
}
