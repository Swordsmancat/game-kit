import { check, text } from './fun-trace.mjs';
import { analyzeBuildTransformation } from '../../packages/sim-tools/src/experience/buildTransformationRuntime.mjs';

const key = JSON.stringify;
const terminal = new Set(['won', 'lost', 'natural']);

// A route supplies all events in its own order. A retry or a pre-equipped
// comparison cannot fill a missing part of the original route.
export function buildJourneys(spec, input, split, add) {
  const seen = new Set();
  for (const k of ['invest', 'formed', 'payoff']) text(spec[k], k);
  check(new Set([spec.invest, spec.formed, spec.payoff]).size === 3, '投入、成型与兑现必须分开记录');
  if (spec.reuse !== undefined) text(spec.reuse, 'reuse');
  for (const run of input.runs) {
    if (run.split !== split || (run.variant ?? 'base') !== 'base' || spec.policy && spec.policy !== run.policy) continue;
    const normal = run.origin === 'normal';
    const root = key([run.rootId, run.policy]);
    if (normal && seen.has(root)) continue;
    if (normal) seen.add(root);
    const investments = [];
    let formed = null, payoff = null, reuse = null, opportunities = 0;
    for (const s of run.steps) {
      if (!s.accepted) continue;
      const has = event => s.milestones?.includes(event);
      if (formed === null && s.offered.length > 1 && s.offered.includes(s.action) && s.actor !== 'automatic') {
        opportunities++;
        if (has(spec.invest)) investments.push({ seq: s.seq, action: s.action, cost: s.cost ?? null,
          forgone: s.offered.filter(a => a !== s.action) });
      }
      if (formed === null && has(spec.formed)) formed = s.seq;
      if (formed !== null && payoff === null && has(spec.payoff)) payoff = s.seq;
      if (payoff !== null && s.seq > payoff && has(spec.reuse ?? spec.payoff)) { reuse = s.seq; break; }
    }
    const detail = { policy: run.policy, origin: run.origin, opportunities, investments, formed, payoff, reuse, end: run.end,
      laterChoices: payoff === null ? null : run.steps.filter(s => s.seq > payoff && s.offered.length > 1).length };
    const code = !normal ? 'probe' : formed === null ? 'notFormed' : !investments.length ? 'noRecordedInvestment'
      : payoff === null ? 'notPaid' : reuse === null ? 'paidOnce' : 'paidAgain';
    if (!run.steps.length || (!terminal.has(run.end) && !['probe', 'paidAgain'].includes(code))) {
      add(null, [run.id], { ...detail, reason: run.reason ?? '缺少完整记录' }, 'uncovered');
    } else add(code, [run.id], detail);
  }
}

// A target can disappear before the investment. Keep the first deadline even
// if a later cycle would make the same purchase look timely.
export function payoffWindows(spec, input, split, add) {
  const events = [spec.invest, spec.opportunity, spec.payoff, spec.deadline];
  for (const name of events) text(name, 'payoffWindow 里程碑');
  check(new Set(events).size === events.length, '投入、机会、兑现和截止须使用不同里程碑');
  if (spec.policy !== undefined) text(spec.policy, 'policy');
  const seen = new Set();
  for (const run of input.runs) {
    if (run.origin !== 'normal' || run.split !== split || spec.policy && spec.policy !== run.policy) continue;
    const root = key([run.rootId, run.policy]);
    if (seen.has(root)) continue;
    seen.add(root);
    let invest = null, opportunity = null, payoff = null, deadline = null;
    for (const { accepted, seq, milestones } of run.steps) {
      if (!accepted || !milestones?.length) continue;
      if (milestones.includes(spec.deadline)) deadline ??= seq;
      if (milestones.includes(spec.invest)) invest ??= seq;
      if (invest === null) continue;
      if (milestones.includes(spec.opportunity)) opportunity ??= seq;
      if (milestones.includes(spec.payoff)) payoff ??= seq;
    }
    const detail = { scenario: run.scenario, policy: run.policy, invest, opportunity, payoff, deadline, end: run.end };
    const missing = reason => add(null, [run.id], { ...detail, reason }, 'uncovered');
    if (!terminal.has(run.end)) missing(run.reason);
    else if (deadline === null) missing('未记录目标截止');
    else if (payoff !== null && (opportunity === null || payoff < opportunity)) missing('兑现前缺少对应机会');
    else if ([invest, opportunity, payoff].includes(deadline)) missing('与截止同一步，需按实际结算顺序拆步');
    else {
      const code = invest === null ? 'noInvestment' : invest > deadline ? 'closedBeforeInvestment'
        : opportunity === null ? 'noOpportunity' : opportunity > deadline ? 'lateOpportunity'
        : payoff === null ? 'unusedOpportunity' : payoff > deadline ? 'latePayoff' : 'onTime';
      add(code, [run.id], detail);
    }
  }
}

function validateLoadout(loadout) {
  check(Array.isArray(loadout), '构筑前后需给出实际配置');
  for (const part of loadout) text(part, 'loadout');
}

// Rows have already passed branchTable's duplicate, receipt and completion checks.
// Release only loadout and action. Explicitly retain an absent cell as missing.
export function buildContrasts(spec, rows, add) {
  const { before, after, reference, action, metric, direction, costWeight, contributions = [] } = spec;
  validateLoadout(before);
  validateLoadout(after);
  for (const name of [reference, action, metric]) text(name, '构筑对照');
  check(key(before) !== key(after) && reference !== action && ['max', 'min'].includes(direction) &&
    Number.isFinite(costWeight) && costWeight >= 0, '需不同的构筑和动作、目标方向及同单位的非负成本权重');
  check(Array.isArray(contributions) && new Set(contributions).size === contributions.length, '旧投入贡献字段重复');
  for (const field of contributions) text(field, 'contributions');
  const phases = new Map([[key(before), 'before'], [key(after), 'after']]);
  const groups = new Map();
  for (const row of rows) {
    const { loadout, action: move, ...controls } = row.conditions;
    const phase = phases.get(key(loadout));
    if (!phase || move !== action && move !== reference) continue;
    const id = key([row.rootId, row.scenario, row.seed, row.policy, Object.keys(controls).sort().map(k => [k, controls[k]])]);
    if (!groups.has(id)) groups.set(id, { before: {}, after: {} });
    const side = groups.get(id)[phase], column = move === action ? 'target' : 'control';
    check(!side[column], '同一格有重复的对照记录');
    side[column] = row;
  }
  const pairs = [], evidence = new Map();
  for (const group of groups.values()) {
    const cells = [group.before.control, group.before.target, group.after.control, group.after.target];
    const ids = cells.filter(Boolean).map(c => c.id);
    if (cells.some(c => !c || !Number.isFinite(c.results[metric]) || !Number.isFinite(c.cost) || !Number.isFinite(c.conditions.budget) ||
        c.cost < 0 || c.cost > c.conditions.budget || c.seed !== c.conditions.seed)) {
      add(null, ids, { reason: '同起点四格不全、成本超预算或目标不可比', cells: cells.map(c => c?.id ?? null) }, 'uncovered');
      continue;
    }
    const controlId = cells[0].id;
    const values = cells.map(c => c.results[metric]);
    const costs = cells.map(c => c.cost);
    const net = values.map((v, i) => (direction === 'max' ? v : -v) - costs[i] * costWeight);
    check([net[1] - net[0], net[3] - net[2]].every(Number.isFinite), '净收益超出范围');
    const observe = value => [{ actionId: action, available: true, value }];
    const old = contributions.map(field => {
      const a = cells[1].results[field], b = cells[3].results[field];
      return { field, before: a ?? null, after: b ?? null, delta: Number.isFinite(a) && Number.isFinite(b) ? b - a : null };
    });
    pairs.push({ seed: cells[0].seed, controlId, before: observe(net[1] - net[0]), after: observe(net[3] - net[2]) });
    evidence.set(controlId, { ids, detail: { metric, action, reference, values, costs, net, old } });
  }
  const report = analyzeBuildTransformation({ pairs });
  for (const summary of report.actions) {
    const { ids, detail } = evidence.get(summary.controlId);
    const code = summary.categories.includes('old_action_value_reversed') ? 'old_action_value_reversed' : summary.categories[0];
    add(code, ids, { ...detail, ...summary });
  }
  report.pairs = groups.size;
  report.uncoveredPairs = groups.size - report.comparablePairs;
  if (report.comparablePairs && report.uncoveredPairs) report.status = 'warn';
  return report;
}
