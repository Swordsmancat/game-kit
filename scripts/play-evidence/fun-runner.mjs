import { checkConditions } from './fun-lab.mjs';
import { check, text } from './fun-trace.mjs';

// Generate local counterfactuals, not the factorial space of every inventory.
function* neighbors(parts) {
  for (let i = 0; i < parts.length; i++) {
    if (i && parts[i] === parts[i - 1]) continue;
    yield parts.toSpliced(i, 1);
    if (i) yield parts.toSpliced(i - 1, 2, parts[i], parts[i - 1]);
  }
}

/** Only a trusted project supplies play. Each branch must independently reconstruct
 * its start and return observed conditions, not just outcome numbers. */
export async function collectFunLab(plan, play) {
  const { probes, ...input } = plan;
  check(Array.isArray(probes) && typeof play === 'function', '需要 probes 和项目 play 回调');
  const runs = [...(input.runs ?? [])], pairs = [...(input.pairs ?? [])];
  if (input.transformations) input.transformations = [...input.transformations];
  const ids = new Set(runs.map(run => run.id));
  for (const probe of probes) {
    const { id, cohort, start, enemy, seed, actions, opening, built } = probe;
    text(id, 'probe.id');
    text(cohort, 'probe.cohort');
    check(Array.isArray(actions) && actions.length && new Set(actions).size === actions.length, `${id}.actions 缺失或重复`);
    const cache = new Map();
    async function collect(loadout, action) {
      const key = JSON.stringify([loadout, action]);
      if (cache.has(key)) return cache.get(key);
      const runId = `${id}:${cache.size}`;
      check(!ids.has(runId), `重复试验 ID ${runId}`);
      ids.add(runId);
      const requested = { start, enemy, seed, action, loadout };
      checkConditions(requested, runId);
      const run = await play({ ...requested, loadout: loadout.slice() });
      checkConditions(run?.conditions, runId);
      for (const field of Object.keys(requested)) {
        check(JSON.stringify(requested[field]) === JSON.stringify(run.conditions[field]), `${runId} 实际 ${field} 与计划不符`);
      }
      runs.push({ ...run, source: 'probe', id: runId, cohort });
      cache.set(key, runId);
      return runId;
    }
    const base = actions[0];
    const formed = await collect(built, base);
    if (opening !== undefined) pairs.push({ kind: 'growth', before: await collect(opening, base), after: formed });
    if (built.length >= 2) {
      for (const loadout of neighbors(built)) pairs.push({ kind: 'combo', before: await collect(loadout, base), after: formed });
    }
    if (probe.transformation) check(opening && actions.length > 1 && input.objective, '四格对照需要起始配置、两个动作和目标');
    for (const action of actions.slice(1)) {
      const target = await collect(built, action);
      pairs.push({ kind: 'contribution', before: formed, after: target });
      if (probe.transformation) {
        (input.transformations ??= []).push({ ...probe.transformation, before: opening, after: built, reference: base, action,
          ids: [await collect(opening, base), await collect(opening, action), formed, target] });
      }
    }
  }
  return { ...input, runs, pairs };
}
