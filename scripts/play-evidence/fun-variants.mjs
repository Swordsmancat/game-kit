import { isDeepStrictEqual as equal } from 'node:util';
import { check, text } from './fun-trace.mjs';

// The plan can select an already registered experiment. It cannot supply its
// implementation or change what the registration says is being tested.
export function registerVariants(plan, driver) {
  const ids = new Set(['base']);
  check(Array.isArray(plan.variants ?? []), 'variants 需要数组');
  return (plan.variants ?? []).map(spec => {
    const { id, kind, base, build, changed, heldFixed, comparableOutcomes } = spec;
    text(id, 'variant.id');
    text(build, 'variant.build');
    check(!ids.has(id) && base === plan.build && build !== base, '变体 ID 或构建不符');
    ids.add(id);
    check(['rule', 'slice', 'numeric'].includes(kind), '未知变体类型');
    for (const list of [changed, heldFixed, comparableOutcomes]) {
      check(Array.isArray(list) && list.length && new Set(list).size === list.length, '变体声明缺失或重复');
      for (const value of list) text(value, id);
    }
    check(!changed.some(key => heldFixed.includes(key)), '变体同时改变与固定同一条件');
    check(!changed.some(key => plan.preserve?.includes(key)), `${id} 变体违反 preserve 保留条件`);
    const report = { id, status: 'designOnly', bundle: changed.length > 1, cases: [] };
    if (kind === 'numeric') {
      report.status = 'simCompare';
      return { report };
    }
    const entry = driver.variants && Object.hasOwn(driver.variants, id) && driver.variants[id];
    if (!entry || typeof entry.replay !== 'function') return { report };
    if (!['id', 'kind', 'base', 'build', 'changed', 'heldFixed', 'comparableOutcomes'].every(key => equal(entry[key], spec[key]))) {
      report.status = 'failed';
      report.reason = 'registrationMismatch';
      return { report };
    }
    report.status = 'unverified';
    return { report, spec, start: entry.replay.bind(entry) };
  });
}

export function divergence(base, trial) {
  for (const [seq, step] of trial.steps.entries()) {
    const { change, ...observation } = step;
    const observed = !equal(observation, base.steps[seq]) ||
      (seq === base.steps.length - 1 && trial.steps.length === base.steps.length && base.end !== trial.end);
    if (observed || change !== undefined) return { seq, change: change ?? null, observed };
  }
  if (base.end !== trial.end || base.reason !== trial.reason || base.steps.length !== trial.steps.length) {
    return { seq: trial.steps.length, change: null, observed: true };
  }
  return null;
}

// Replaying the original inputs is essential here. Even a perfectly reasonable
// policy substitution would change both the rule and the intervention.
export async function compareVariants(variants, roots, execute, runs) {
  for (const variant of variants) {
    const { report, spec } = variant;
    if (!spec) continue;
    for (const root of roots) {
      const base = root.baseline;
      const row = { rootId: root.id, split: root.split, baseRunId: base?.id ?? null, status: 'unverified' };
      report.cases.push(row);
      if (root.invalid || !base || !['won', 'lost', 'natural'].includes(base.end)) {
        row.reason = 'missingBaseline';
        continue;
      }
      if (spec.kind === 'slice' && !base.steps.some(step => step.accepted && step.action !== null)) {
        row.reason = 'noPlayableAction';
        continue;
      }
      for (const enabled of [false, true]) {
        const trial = await execute(root, base.policy, { variant, enabled, replay: base });
        if (!trial || trial.end === 'error' || (trial.end === 'cutoff' && trial.reason !== 'illegalAction')) {
          row.reason = trial?.reason ?? 'budget';
          if (trial?.end === 'error') row.status = 'failed';
          break;
        }
        const first = divergence(base, trial);
        if (!enabled) {
          if (first) {
            Object.assign(row, { status: 'failed', reason: 'offMismatch', firstDivergence: first });
            break;
          }
          row.off = trial.id;
          runs.push(trial);
          continue;
        }
        if (first) row.firstDivergence = first;
        if (trial.reason === 'illegalAction') {
          row.illegalAt = trial.steps.length - Number(trial.steps.at(-1)?.accepted === false);
          row.status = 'forked';
        } else row.status = first ? 'changed' : 'unchanged';
        if (first && (!first.observed || !spec.changed.includes(first.change) ||
            trial.steps[first.seq]?.checkpoint !== base.steps[first.seq]?.checkpoint)) {
          row.status = 'failed';
          row.reason = 'undeclaredDivergence';
          break;
        }
        if (trial.steps.length !== base.steps.length) row.status = 'forked';
        row.on = trial.id;
        runs.push(trial);
      }
    }
    const statuses = new Set(report.cases.map(row => row.status));
    if (statuses.has('failed')) report.status = 'failed';
    else if (statuses.size === 2 && statuses.has('changed') && statuses.has('unchanged')) report.status = 'verified';
  }
}
