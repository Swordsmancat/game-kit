import assert from 'node:assert/strict';
import { realpathSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Unverified } from './runtime.mjs';
import { trackObservations } from './observations.mjs';
import { compareRoutes } from './paired-routes.mjs';

const key = ({ table, id }) => JSON.stringify([table, id]);

// One invocation per check, even when several fields or dependent checks select it.
// Reverse references in `affected` are not requests to verify those rows.
export function groupProjectChecks(routes, { plan, reasons }) {
  const groups = new Map();
  for (const id of plan) {
    if (id === 'source.revision') continue;
    const scope = routes.scope && Object.hasOwn(routes.scope, id) ? routes.scope[id] : 'route';
    if (!['target', 'representative', 'aggregate', 'route'].includes(scope)) {
      throw new Unverified(`${id} 未知的核对范围：${scope}`);
    }
    groups.set(id, { scope, targets: new Map() });
  }
  function add(check, token, table, id) {
    const group = groups.get(check);
    if (group.targets.has(token)) return;
    group.targets.set(token, { table, id, status: 'unverified' });
    for (const required of routes.requires?.[check] ?? []) add(required, token, table, id);
  }
  for (const reason of reasons) {
    if (reason.id === undefined) continue;
    const token = key(reason);
    for (const check of reason.checks) add(check, token, reason.table, reason.id);
  }
  return groups;
}

// Never copy the verdict for a whole batch to each member of that batch.
export function projectResult(check, group, reason) {
  if (group.scope !== 'target') return check;
  const { id, evidence, durationMs } = check;
  const target = group.targets.get(key(reason));
  return { id, evidence, durationMs, scope: target ? 'target' : 'route', status: target?.status ?? check.status };
}

async function runCheck(id, checks, context, samples, group, requirements, results) {
  const targets = Array.from(group.targets.values(), ({ table, id }) => ({ table, id }));
  const perTarget = group.scope === 'target';
  if (perTarget && !targets.length) throw new Unverified(`${id} 未指定待核对的对象，请为文件改动登记整体检查`);
  const request = { ...context, targets };
  const required = typeof requirements === 'function' ? requirements(request) : requirements;
  const track = trackObservations(id, group, required, samples, context.runtime.progress);
  let compared = false;
  function observe(label, actual, expected, { target, observed, checkpoint } = {}) {
    if (!label || actual === undefined || expected === undefined) throw new Unverified(`${id} 缺少可核对的观测值或期望`);
    samples.push({ label, actual, expected, target, observed, checkpoint });
    const result = perTarget && target && group.targets.get(key(target));
    if (perTarget && target) {
      if (!result) throw new Unverified(`${id} 核对对象不在本次目标中：${key(target)}`);
      if (!observed?.table || observed.id == null || observed.id === '' || observed === target) {
        throw new Unverified(`${id} 缺少独立观测的对象键：${key(target)}`);
      }
      result.status = 'failed';
      assert.deepEqual({ table: observed.table, id: observed.id }, { table: result.table, id: result.id }, `${label} 对象不符`);
    }
    track.observe(label, actual, expected, checkpoint);
    if (result) result.status = 'passed';
    compared = true;
  }
  function resultOf(prerequisite) {
    if (!context.routes.requires?.[id]?.includes(prerequisite) || !results.has(prerequisite)) {
      throw new Unverified(`${id} 缺少已通过的前置结果 ${prerequisite}`);
    }
    return results.get(prerequisite);
  }
  const value = await checks[id]({ ...request, samples, observe, resultOf, compareInputs: track.compareInputs,
    compareRoutes(options) {
      const comparison = compareRoutes(options);
      samples.push({ comparison });
      group.comparison = comparison.summary;
      return comparison;
    },
    unverified(reason) { throw new Unverified(reason); },
  });
  track.complete();
  if (perTarget) {
    for (const target of group.targets.values()) {
      if (target.status !== 'passed') throw new Unverified(`${id} 未核对对象：${key(target)}`);
    }
  }
  if (!compared) throw new Unverified(`${id} 没有核对任何观测值`);
  if (value !== undefined) results.set(id, value);
}

/** Never resolve a script from an edit, a saved preview or a recording. */
export async function loadProjectChecks(root, request, groups) {
  const file = join(root, 'src', 'dev', 'content-checks.mjs');
  if (!statSync(file, { throwIfNoEntry: false })?.isFile() || realpathSync(file) !== file) {
    throw new Unverified('需要项目内的 src/dev/content-checks.mjs，不能使用链接');
  }
  const { domain, source, modules = [], checks, checkpoints = {} } = await import(pathToFileURL(file).href);
  const results = new Map();
  if (domain !== request.domain || source !== request.source || !checks || typeof checks !== 'object') {
    throw new Unverified('项目验收模块与当前内容域或路径不符');
  }
  return { modules, checks: context => Object.fromEntries(context.plan.filter(id => Object.hasOwn(checks, id)).map(id => [id, async samples => {
    if (typeof checks[id] !== 'function') throw new Unverified(`未登记 ${id}`);
    await runCheck(id, checks, context, samples, groups.get(id), checkpoints[id], results);
  }])) };
}
