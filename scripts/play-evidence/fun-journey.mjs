import { check, text } from './fun-trace.mjs';
import { analyzeStockFlow } from './fun-trajectory.mjs';
import { analyzeFunLab } from './fun-lab.mjs';

const key = JSON.stringify;
const endings = ['won', 'lost', 'stopped', 'natural', 'error', 'cutoff'];
const root = run => key([run.scenario, run.seed, run.rootId]);
const groupKey = run => key([run.scenario, run.policy, run.split, run.origin, run.variant ?? 'base']);

function journey(run, index, context) {
  const { id, rootId, scenario, policy, seed, split, end, origin, reason, steps, episodes = [], variant = 'base' } = run;
  for (const [field, value] of Object.entries({ id, rootId, scenario, policy })) text(value, `runs[${index}].${field}`);
  check(Number.isSafeInteger(seed) && seed >= 0 && ['normal', 'probe'].includes(origin) &&
    ['discovery', 'holdout'].includes(split) && endings.includes(end), `${id} 开局、分组或结局错误`);
  check((run.game ?? context.game) === context.game, `${id} 项目不符`);
  const build = run.build ?? context.build;
  if (variant === 'base') check(build === context.build, `${id} 构建不符`);
  else check(origin === 'probe' && context.variants.get(variant)?.build === build && run.build, `${id} 变体构建不符`);
  if (['stopped', 'error', 'cutoff'].includes(end)) text(reason, `${id}.reason`);
  check(Array.isArray(steps) && Array.isArray(episodes), `${id} 缺少步骤或片段`);
  const first = new Map(), decisions = [];
  let refused = 0, alternatives = 0;
  for (const [seq, step] of steps.entries()) {
    const { phase, checkpoint, next, offered, accepted, milestones = [] } = step;
    for (const [field, value] of Object.entries({ phase, checkpoint, next })) text(value, `${id}.${seq}.${field}`);
    check(step.seq === seq && (!seq || steps[seq - 1].next === checkpoint), `${id} 步骤或起点不连续`);
    check(typeof accepted === 'boolean' && Array.isArray(offered) && Array.isArray(milestones), `${id}.${seq} 决策记录不全`);
    if (!accepted) refused++;
    if (offered.length > 1) alternatives++;
    for (const event of milestones) {
      text(event, 'milestone');
      if (!first.has(event)) first.set(event, seq);
    }
    if (milestones.length || !accepted || offered.length > 1) decisions.push({ seq, phase, accepted, choices: offered.length,
      action: typeof step.action === 'string' ? step.action : null, cost: Number.isFinite(step.cost) ? step.cost : null,
      evidenceRef: `runs[${index}].steps[${seq}]` });
  }
  if (run.branch?.seq !== undefined) {
    const pivot = steps[run.branch.seq];
    check(pivot?.accepted && steps.every(step => step.accepted), `${id} 分支未接收或无对应操作`);
  }
  const stocks = Object.create(null), clips = [], keys = new Set();
  for (const [i, episode] of episodes.entries()) {
    const { scope, stepSeq, clock, sourceRef, series, seriesSha256, lab } = episode;
    text(scope, 'episode.scope');
    text(sourceRef, 'episode.sourceRef');
    const at = key([scope, stepSeq, clock]);
    check(!keys.has(at) && Number.isSafeInteger(stepSeq) && steps[stepSeq] && ['simulation', 'presentation'].includes(clock), `${id} 片段重复、无对应步骤或时钟错误`);
    keys.add(at);
    check((episode.runId ?? id) === id && (episode.build ?? build) === build, `${id} 片段与开局不符`);
    const clip = { stepSeq, scope, clock, sourceRef, evidenceRef: `runs[${index}].episodes[${i}]` };
    if (lab) {
      check(lab.build === build && lab.clock === clock && (lab.game ?? context.game) === context.game && lab.runs?.length === 1, `${id} 局部测量不符`);
      const { control, readyPredicate, opportunityUnit, runs: [local], target, footageOnly, objective } = analyzeFunLab(lab);
      clip.payoff = { control, readyPredicate, opportunityUnit, ...local.payoff };
      clip.measurement = { target, footageOnly, objective, id: local.id, source: local.source, value: local.value,
        reached: local.reached, complete: local.complete, reason: local.reason };
    }
    if (seriesSha256 !== undefined) check(!series && /^[a-f0-9]{64}$/.test(seriesSha256), `${id} 轨迹摘要无效或重复`);
    const ledger = seriesSha256 ? context.traces.get(seriesSha256) : series;
    let flow;
    if (ledger) check(ledger.scope === scope && clock === 'simulation', `${id} 不能跨范围或跨时钟合并账本`);
    for (const spec of context.stockChecks) {
      if (scope !== spec.scope || clock !== 'simulation' || spec.stepSeq != null && spec.stepSeq !== stepSeq) continue;
      flow ??= ledger ? analyzeStockFlow(ledger) : { status: 'uncovered', end: null, reason: '缺少原始账本' };
      (clip.stockChecks ??= []).push(spec.id);
      stocks[spec.id] = Object.hasOwn(stocks, spec.id) ? { status: 'incomparable', reason: '多个片段，需指定 stepSeq', end: null } : flow;
    }
    clips.push(clip);
  }
  return { id, rootId, scenario, policy, seed, split, origin, end, reason, variant, build, count: steps.length, refused, alternatives,
    decisions, first: Object.fromEntries(first), clips, stocks, evidenceRef: `runs[${index}]` };
}

export function journeys(input, variants, traces) {
  const stockChecks = input.plan.checks.filter(c => c.kind === 'stockFlow');
  const context = { build: input.build, game: input.game, stockChecks, variants, traces };
  const ids = new Set(), splits = new Map(), roots = new Map();
  const runs = input.runs.map((run, index) => {
    const summary = journey(run, index, context);
    check(!ids.has(run.id), `重复 run.id ${run.id}`);
    ids.add(run.id);
    const entry = key([run.scenario, run.seed]);
    check(!splits.has(entry) || splits.get(entry) === run.split, `${run.id} 同一起点混入留出`);
    splits.set(entry, run.split);
    check(!roots.has(run.rootId) || roots.get(run.rootId) === entry, `${run.id} 开局 ID 与场景或种子不符`);
    roots.set(run.rootId, entry);
    return summary;
  });
  const cohorts = [];
  for (const group of Map.groupBy(runs, groupKey).values()) {
    const { scenario, policy, split, origin, variant } = group[0];
    const starts = Map.groupBy(group, root);
    cohorts.push({ scenario, policy, split, origin, variant, roots: starts.size, attempts: group.length,
      endings: Object.fromEntries(Array.from(Map.groupBy(group, r => r.end), ([type, matches]) => [type, matches.length])),
      interruptions: group.filter(r => r.reason).map(({ id, reason }) => ({ id, reason })) });
  }
  return { runs, cohorts };
}

// Report each opening once. A milestone reached during a retry is not a first-attempt arrival.
export function milestoneCoverage(runs, spec) {
  const samples = runs.filter(r => r.origin === 'normal' && r.variant === 'base' && (!spec.policy || spec.policy === r.policy));
  return Array.from(Map.groupBy(samples, groupKey).values(), group => {
    const { scenario, policy, split } = group[0];
    const waits = [], missed = [], unknown = [], ids = [];
    for (const [first] of Map.groupBy(group, root).values()) {
      const at = first.first[spec.event], from = spec.from ? first.first[spec.from] : 0;
      ids.push(first.id);
      if (Number.isInteger(at) && Number.isInteger(from) && at >= from) waits.push({ id: first.id, steps: at - from });
      else if (['error', 'cutoff'].includes(first.end) || !first.count || Number.isInteger(at)) unknown.push(first.id);
      else missed.push(first.id);
    }
    return { scenario, policy, split, ids, started: ids.length, reached: waits.length, waits, missed, unknown };
  });
}
