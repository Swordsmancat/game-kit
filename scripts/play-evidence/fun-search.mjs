import { isDeepStrictEqual as equal } from 'node:util';
import { checkConditions } from './fun-lab.mjs';
import { check, text } from './fun-trace.mjs';
import { compareVariants, registerVariants } from './fun-variants.mjs';
import { digest } from './measurements.mjs';

const policies = ['baseline', 'pursue', 'avoid'];
const terminal = new Set(['won', 'lost', 'natural']);
const ends = new Set([...terminal, 'cutoff', 'error', 'stopped']);
const key = value => digest(JSON.stringify(value));
const integer = value => Number.isSafeInteger(value) && value >= 0;
const scalar = value => typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value);
const record = value => value && typeof value === 'object' && !Array.isArray(value);

// Snapshot receipts, never project state. Reject lossy JSON conversions and
// local source paths before they can appear in portable evidence.
function snapshot(value) {
  function validate(item) {
    if (typeof item === 'string') check(!/^(?:[a-z]:[\\/]|\\\\|\/.*\/|file:\/\/)/i.test(item), '证据不能含本机路径');
    if (item === null || scalar(item)) return;
    check(Array.isArray(item) || (record(item) && [null, Object.prototype].includes(Object.getPrototypeOf(item))), '需要纯 JSON');
    for (const child of Array.isArray(item) ? item : Object.values(item)) validate(child);
  }
  validate(value);
  return structuredClone(value);
}

function validatePlan(plan, driver) {
  text(plan.game, 'game');
  text(plan.build, 'build');
  const { scenarios, discovery, holdout = [], seed, maxBranches, maxRuleSteps, maxDepth, followUp } = plan.search;
  check(Array.isArray(scenarios) && scenarios.length && new Set(scenarios).size === scenarios.length, 'scenarios 缺失或重复');
  for (const name of scenarios) text(name, 'scenario');
  check(Array.isArray(discovery) && discovery.length && Array.isArray(holdout), '需要 discovery 种子');
  const seeds = [...discovery, ...holdout];
  check(seeds.every(integer) && new Set(seeds).size === seeds.length, '发现与留出种子无效或重复');
  check([seed, maxBranches, maxRuleSteps, maxDepth].every(integer) && maxDepth > 0, '搜索种子或预算无效');
  for (const method of ['start', 'observe', 'step', 'summarize']) check(typeof driver[method] === 'function', `缺少 ${method}`);
  for (const policy of policies) check(typeof driver.policies?.[policy] === 'function', `缺少策略 ${policy}`);
  if (plan.search.scope !== undefined) text(plan.search.scope, 'search.scope');
  check(policies.includes(followUp), '未登记的 followUp 策略');
}

function controls(conditions, seed) {
  check(record(conditions) && Number.isFinite(conditions.budget) && conditions.budget >= 0, '缺少实际预算');
  check(!['action', 'prefix', 'followUp'].some(field => Object.hasOwn(conditions, field)), '控制条件覆盖保留字段');
  check(conditions.seed === undefined || conditions.seed === seed, '实际种子不符');
  checkConditions({ ...conditions, seed, action: 'baseline' }, 'conditions');
}

function candidateSet(raw, root) {
  if (raw == null) return null;
  const { complete, actions, conditions = {} } = snapshot(raw);
  check(typeof complete === 'boolean' && Array.isArray(actions) && record(conditions), '候选范围缺失');
  const actual = { ...root.conditions, ...conditions };
  check(actual.start === root.conditions.start, '分支声称的入口与实际不符');
  controls(actual, root.seed);
  const byAction = new Map();
  for (const entry of actions) {
    const { action, treatment, loadout, cost } = entry;
    text(action, 'action');
    for (const field of ['category', 'recipient', 'path', 'direction', 'treatment']) {
      if (entry[field] !== undefined) text(entry[field], field);
    }
    if (cost !== undefined) check(Number.isFinite(cost) && cost >= 0, '候选成本无效');
    if (treatment !== undefined || loadout !== undefined) {
      check(Array.isArray(loadout), '排列对照需要实际 loadout');
      for (const part of loadout) text(part, 'loadout');
    }
    check(!byAction.has(action) || equal(entry, byAction.get(action)), '同一操作的候选信息矛盾');
    byAction.set(action, entry);
  }
  return { complete, actions: byAction, conditions: actual };
}

// Rotate across prefixes and, within a prefix, across action/recipient strata.
// Remove exhausted queues in place so a long tail stays linear in sample size.
function* rotate(groups) {
  const active = groups.filter(group => group.length);
  for (let i = 0; active.length; i++) {
    let kept = 0;
    for (const group of active) {
      yield group[i];
      if (i + 1 < group.length) active[kept++] = group;
    }
    active.length = kept;
  }
}

function sampleOrder(site, seed) {
  const entries = [...site.set.actions.values()];
  let state = parseInt(key([seed, site.root.id, site.prefix]).slice(0, 8), 16);
  for (let i = entries.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((state / 2 ** 32) * (i + 1));
    [entries[i], entries[j]] = [entries[j], entries[i]];
  }
  const original = site.set.actions.get(site.source.steps[site.seq]?.action);
  const order = new Set();
  if (original) order.add(original);
  let cheap;
  for (const item of entries) if (item.cost < (cheap?.cost ?? Infinity)) cheap = item;
  if (cheap) order.add(cheap);
  for (const field of ['path', 'direction']) {
    const other = entries.find(item => item[field] && item[field] !== original?.[field] && !order.has(item));
    if (other) order.add(other);
  }
  const strata = new Map();
  for (const item of entries) {
    if (order.has(item)) continue;
    const stratum = JSON.stringify([item.category, item.recipient]);
    if (!strata.has(stratum)) strata.set(stratum, []);
    strata.get(stratum).push(item);
  }
  for (const entry of rotate([...strata.values()])) order.add(entry);
  return [...order];
}

function intervention({ action, treatment, loadout, recipient }) {
  return JSON.stringify([action, treatment, loadout, recipient]);
}

function comparePaths(source, trial, seq) {
  const comparison = { sourceRunId: source.id, firstOutcome: null, firstRandomDifference: null };
  const n = Math.min(source.steps.length, trial.steps.length);
  for (let i = seq; i < n; i++) {
    const a = source.steps[i], b = trial.steps[i];
    if (comparison.firstOutcome == null && (!equal(a.outcome, b.outcome) || !equal(a.results, b.results) || !equal(a.eventKey, b.eventKey))) {
      comparison.firstOutcome = i;
    }
    if (a.randomKey != null && b.randomKey != null && !equal(a.randomKey, b.randomKey)) {
      comparison.firstRandomDifference ??= i;
    }
  }
  if (source.end !== trial.end || source.steps.length !== trial.steps.length) comparison.firstOutcome ??= n - 1;
  return comparison;
}

function branchRecord(site, candidate, run, followUp) {
  const { root, seq, prefix, set } = site;
  const { visible, checkpoint, cost } = run.steps[seq];
  const start = key([root.scenario, root.seed, set.conditions.start, prefix, checkpoint]);
  const conditions = { ...set.conditions, start, seed: root.seed, prefix, followUp, action: candidate.treatment ?? candidate.action };
  if (candidate.loadout) conditions.loadout = candidate.loadout;
  if (candidate.recipient) conditions.recipient = candidate.recipient;
  const results = { ...run.steps.at(-1).results };
  if (run.end !== 'natural') results.won = run.end === 'won';
  const branch = { seq, conditions, results, visible: !run.steps[seq].offered.includes(candidate.action) ? null :
    typeof visible === 'string' || visible === null ? visible :
    JSON.stringify(visible, (_, item) => record(item) ? Object.fromEntries(Object.keys(item).sort().map(k => [k, item[k]])) : item) };
  if (Number.isFinite(cost) && cost >= 0) branch.cost = cost;
  branch.comparison = comparePaths(site.source, run, seq);
  return branch;
}

function finish(search, run, end, reason) {
  run.end = end;
  if (reason !== undefined || !terminal.has(end)) run.reason = reason ?? end;
  if (end === 'error' || end === 'cutoff' || end === 'stopped' && run.origin === 'probe') {
    const seq = run.steps.length - Number(run.steps.at(-1)?.accepted === false);
    search.failures.push({ runId: run.id, rootId: run.rootId, seq, reason: run.reason });
  }
  return run;
}

function publicView({ phase, checkpoint, visible, offered }) {
  text(phase, 'phase');
  text(checkpoint, 'checkpoint');
  check(Array.isArray(offered) && new Set(offered).size === offered.length, '公开操作无效');
  for (const action of offered) text(action, 'offered');
  return snapshot({ phase, checkpoint, visible, offered });
}

function settlement(raw, end) {
  const { episodes, ...summary } = snapshot(raw);
  text(summary.next, 'next');
  check(Object.hasOwn(summary, 'cost') && Object.hasOwn(summary, 'outcome'), '缺少成本或结果');
  if (summary.milestones !== undefined) {
    check(Array.isArray(summary.milestones), 'milestones 需要数组');
    for (const item of summary.milestones) text(item, 'milestone');
  }
  if (summary.results !== undefined) {
    const { results } = summary;
    check(record(results) && Object.values(results).every(scalar), '战果需要标量');
    if (results.won !== undefined) check(typeof results.won === 'boolean' &&
      (!['won', 'lost'].includes(end) || results.won === (end === 'won')), '胜负矛盾');
  }
  return { episodes, summary };
}

function appendEpisodes(run, seq, episodes, build) {
  check(Array.isArray(episodes), 'episodes 需要数组');
  const seen = new Set();
  for (const episode of episodes) {
    text(episode.scope, 'scope');
    text(episode.sourceRef, 'sourceRef');
    check(['simulation', 'presentation'].includes(episode.clock), 'episode 时钟无效');
    const slot = JSON.stringify([episode.scope, episode.clock]);
    check(!seen.has(slot) && (episode.stepSeq ?? seq) === seq && (episode.runId ?? run.id) === run.id &&
      (episode.build ?? build) === build, '片段重复或来源不符');
    seen.add(slot);
    (run.episodes ??= []).push({ ...episode, runId: run.id, stepSeq: seq });
  }
}

// start and step are the only operations charged to these counters. Increment
// before dispatch, including failed dispatches, prefix replays and controls.
function executor(plan, driver, search) {
  const { used, budget } = search;
  const starts = new WeakSet();
  function exhausted(limit) {
    if (!search.exhausted.includes(limit)) search.exhausted.push(limit);
  }
  async function execute(root, policy, options = {}) {
    const { variant, enabled, site, candidate, replay, detail = 'summary', stepLimit = budget.maxDepth } = options;
    const { scenario, seed, split } = root;
    if (used.branches >= budget.maxBranches) exhausted('maxBranches');
    if (used.ruleSteps >= budget.maxRuleSteps) exhausted('maxRuleSteps');
    if (used.branches >= budget.maxBranches || used.ruleSteps >= budget.maxRuleSteps) return null;
    const origin = variant || site ? 'probe' : 'normal';
    const run = { id: `run:${++used.branches}`, rootId: root.id, scenario, seed, split, origin, policy, steps: [] };
    const attempt = { runId: run.id, rootId: root.id, policy, detail, origin };
    if (site) Object.assign(attempt, { prefix: site.prefix, seq: site.seq, action: candidate.action });
    if (variant) {
      Object.assign(run, { build: variant.spec.build, variant: variant.spec.id, enabled, baseRunId: replay.id });
      Object.assign(attempt, { variant: run.variant, enabled });
    }
    search.order.push(attempt);
    const stop = (end, reason) => finish(search, run, end, reason);
    let failure = 'startError';
    try {
      const opened = variant ? await variant.start(scenario, seed, enabled) : await driver.start(scenario, seed, 'base', true);
      let state = opened.state;
      failure = 'invalidStart';
      if (state == null || opened.scenario !== scenario || opened.seed !== seed || opened.build !== (run.build ?? plan.build) ||
          opened.variant !== (run.variant ?? 'base') || (variant ? opened.enabled !== enabled : opened.enabled === false) ||
          (opened.game !== undefined && opened.game !== plan.game)) return stop('error', failure);
      if (typeof state === 'object') {
        if (starts.has(state)) return stop('error', 'sharedState');
        starts.add(state);
      }
      run.conditions = snapshot(opened.conditions);
      controls(run.conditions, seed);
      if (!root.conditions) root.conditions = run.conditions;
      if (!equal(run.conditions, root.conditions)) return stop('error', 'startMismatch');
      const choose = driver.policies[policy];
      let prefix = site?.prefix ?? key([]), reached = false;
      for (let seq = 0; seq < budget.maxDepth; seq++) {
        if (used.ruleSteps >= budget.maxRuleSteps || seq >= stepLimit) {
          exhausted('maxRuleSteps');
          return stop('cutoff', 'maxRuleSteps');
        }
        failure = 'observeError';
        const view = publicView(await driver.observe(state));
        const { checkpoint, visible, offered } = view;
        if (seq && run.steps.at(-1).next !== checkpoint) return stop('error', 'discontinuousCheckpoint');
        if (site && seq <= site.seq) {
          const expected = site.source.steps[seq];
          if (!expected || !equal(view, { phase: expected.phase, checkpoint: expected.checkpoint, visible: expected.visible, offered: expected.offered })) {
            return stop('error', 'prefixMismatch');
          }
        }
        let point;
        // Later decisions that exist only on a probe become eligible after
        // the entire trace agrees with the summary, including its settlement.
        if (options.successors && seq > site.seq && !root.prefixes.has(prefix)) {
          failure = 'candidateError';
          const set = candidateSet(await driver.candidates(state, plan.search.scope), root);
          if (set) options.successors.push({ root, prefix, seq, source: run, set, view, receipts: new Map() });
        }
        if (driver.candidates && (origin === 'normal' || seq === site?.seq)) {
          failure = 'candidateError';
          const set = candidateSet(await driver.candidates(state, plan.search.scope), root);
          if (site) {
            if (!equal(set, site.set)) return stop('error', 'candidateMismatch');
          } else {
            reached ||= !!set;
            point = root.prefixes.get(prefix);
            if (!point) {
              point = { root, prefix, seq, source: run, set, view, receipts: new Map() };
              root.prefixes.set(prefix, point);
            } else if (!equal(view, point.view) || !equal(set, point.set)) {
              root.invalid = true;
              return stop('error', 'prefixMismatch');
            }
          }
        }
        failure = 'policyError';
        let action;
        if (replay) {
          if (seq >= replay.steps.length) return stop('cutoff', variant ? 'inputsExhausted' : 'replayMismatch');
          action = replay.steps[seq].action;
        } else if (site && seq <= site.seq) action = seq === site.seq ? candidate.action : site.source.steps[seq].action;
        else action = offered.length ? await choose(structuredClone({ visible, offered })) : null;
        if ((!site || seq > site.seq) && !(view.offered.length ? view.offered.includes(action) : action === null)) {
          return variant ? stop('cutoff', 'illegalAction') : stop('error', 'unofferedAction');
        }
        failure = 'stepError';
        used.ruleSteps++;
        const result = await driver.step(state, action, detail);
        const { accepted, end, reason } = result;
        check(typeof accepted === 'boolean' && (end === undefined || ends.has(end)), '结算回执无效');
        if (reason !== undefined) text(snapshot(reason), 'reason');
        failure = 'summaryError';
        const { episodes, summary } = settlement(await driver.summarize(state, action, result, detail), end);
        if (result.state === state && typeof state === 'object' && summary.next !== checkpoint) return stop('error', 'sharedState');
        if (accepted && seq === site?.seq && candidate.loadout && !equal(candidate.loadout, summary.loadout)) {
          return stop('error', 'loadoutMismatch');
        }
        const step = { ...summary, ...view, seq, action, accepted };
        if (replay && !variant && !equal(step, replay.steps[seq])) return stop('error', 'replayMismatch');
        if (site && seq < site.seq && !equal(step, site.source.steps[seq])) return stop('error', 'prefixMismatch');
        if (seq === site?.seq && site.receipts.has(action) && !equal(site.receipts.get(action), { step, end, reason })) {
          return stop('error', 'inconsistentResult');
        }
        if (point) {
          const receipt = { step, end, reason };
          if (point.receipts.has(action) && !equal(point.receipts.get(action), receipt)) {
            root.invalid = true;
            return stop('error', 'inconsistentResult');
          }
          point.receipts.set(action, receipt);
        }
        run.steps.push(step);
        if (episodes !== undefined) appendEpisodes(run, seq, episodes, run.build ?? plan.build);
        if (!accepted) return stop('cutoff', 'illegalAction');
        if (end) {
          if (origin === 'normal' && driver.candidates && !reached) search.unreached.push(run.id);
          if (site && seq < site.seq) return stop('error', 'unreachedPrefix');
          if (replay && !variant && (end !== replay.end || reason !== replay.reason || seq + 1 !== replay.steps.length)) {
            return stop('error', 'replayMismatch');
          }
          return stop(end, reason);
        }
        if (result.state == null) return stop('error', 'missingSuccessor');
        state = result.state;
        if (origin === 'normal' && driver.candidates || options.successors && seq >= site.seq) prefix = key([prefix, action]);
      }
      exhausted('maxDepth');
      return stop('cutoff', 'maxDepth');
    } catch {
      // Driver exceptions can contain local paths or private game state.
      return stop('error', failure);
    }
  }
  return { execute, exhausted };
}

/** Only a trusted project calls this entrypoint. A study read by the CLI never
 * dispatches a policy, loads a project, or reconstructs state from a save. */
export async function collectFunStudy(input, driver) {
  const plan = snapshot(input);
  validatePlan(plan, driver);
  const { scenarios, discovery, holdout = [], seed, maxBranches, maxRuleSteps, maxDepth, followUp } = plan.search;
  const variants = registerVariants(plan, driver);
  const search = { budget: { maxBranches, maxRuleSteps, maxDepth }, used: { branches: 0, ruleSteps: 0 }, exhausted: [],
    order: [], coverage: [], failures: [], skipped: [], unreached: [], variants: variants.map(item => item.report) };
  const { execute, exhausted } = executor(plan, driver, search);
  const runs = [], roots = [];
  for (const [split, seeds] of [['discovery', discovery], ['holdout', holdout]]) {
    for (const scenario of scenarios) for (const startSeed of seeds) {
      const root = { id: `root:${roots.length + 1}`, scenario, seed: startSeed, split, prefixes: new Map() };
      roots.push(root);
      for (const policy of policies) {
        const run = await execute(root, policy);
        if (!run) {
          search.skipped.push({ scenario, seed: startSeed, split, policy });
          continue;
        }
        if (policy === 'baseline') root.baseline = run;
        if (run.end === 'error') root.invalid = true;
        runs.push(run);
      }
    }
  }
  await compareVariants(variants, roots, execute, runs);

  const sites = [];
  function schedule(site) {
    if (!site.set) return;
    const { root, prefix, seq, set, source } = site;
    site.coverage = { rootId: root.id, split: root.split, prefix, seq, sourceRunId: source.id, complete: set.complete,
      actions: [...set.actions.keys()], verified: [], uncovered: [] };
    search.coverage.push(site.coverage);
    if (!root.invalid && source.steps[seq]) sites.push(site);
  }
  for (const root of roots) for (const site of root.prefixes.values()) schedule(site);

  // Freeze discovery order before reading any probe outcomes. Holdout only
  // replays requests witnessed in discovery, never fills gaps with a new move.
  const frozen = new Map();
  const { used } = search;
  const share = discovery.length / (discovery.length + holdout.length);
  const discoveryBranches = used.branches + 2 * Math.ceil(Math.floor((maxBranches - used.branches) / 2) * share);
  const discoverySteps = used.ruleSteps + Math.ceil((maxRuleSteps - used.ruleSteps) * share);
  let reservedBranch = false, reservedSteps = false;
  function* wave(split, begin, end) {
    const groups = [];
    for (let i = begin; i < end; i++) {
      const site = sites[i];
      if (site.root.split !== split) continue;
      const request = JSON.stringify([site.root.scenario, site.prefix]);
      let order;
      if (split === 'discovery') order = sampleOrder(site, seed);
      else {
        order = [];
        site.coverage.unavailable = [];
        for (const [identity, action] of frozen.get(request) ?? []) {
          const entry = site.set.actions.get(action);
          if (entry && intervention(entry) === identity) order.push(entry);
          else site.coverage.unavailable.push(action);
        }
      }
      site.coverage.order = order.map(entry => entry.action);
      groups.push(order.map(candidate => ({ site, candidate, request })));
    }
    yield* rotate(groups);
  }
  function* frontier(split) {
    for (let begin = 0; begin < sites.length;) {
      const end = sites.length;
      yield* wave(split, begin, end);
      begin = end;
    }
  }
  for (const split of ['discovery', 'holdout']) {
    for (const { site, candidate, request } of frontier(split)) {
      const branchLimit = split === 'discovery' ? discoveryBranches : maxBranches;
      const stepLimit = Math.floor(((split === 'discovery' ? discoverySteps : maxRuleSteps) - used.ruleSteps) / 2);
      if (used.branches + 2 > branchLimit || stepLimit <= site.seq) {
        if (used.branches + 2 > branchLimit) reservedBranch = true;
        if (stepLimit <= site.seq) reservedSteps = true;
        continue;
      }
      const summary = await execute(site.root, followUp, { site, candidate, stepLimit });
      if (!terminal.has(summary.end)) continue;
      const successors = [];
      const trace = await execute(site.root, followUp, { site, candidate, replay: summary, detail: 'trace', stepLimit, successors });
      if (!terminal.has(trace.end)) continue;
      if (summary.episodes && !equal(summary.episodes.map(episode => ({ ...episode, runId: trace.id })), trace.episodes)) {
        search.failures.push({ runId: trace.id, rootId: trace.rootId, reason: 'episodeMismatch' });
        continue;
      }
      trace.branch = branchRecord(site, candidate, trace, followUp);
      trace.branch.summaryRunId = summary.id;
      runs.push(trace);
      site.coverage.verified.push(candidate.action);
      for (const next of successors) {
        next.root.prefixes.set(next.prefix, next);
        schedule(next);
      }
      if (split === 'discovery') {
        if (!frozen.has(request)) frozen.set(request, new Map());
        frozen.get(request).set(intervention(candidate), candidate.action);
      }
    }
  }
  if (reservedBranch) exhausted('maxBranches');
  if (reservedSteps) exhausted('maxRuleSteps');
  for (const row of search.coverage) {
    const verified = new Set(row.verified);
    row.uncovered = row.actions.filter(action => !verified.has(action));
    row.exhaustive = row.complete && row.actions.length > 0 && row.uncovered.length === 0;
  }
  return { game: plan.game, build: plan.build, plan, planSha256: key(plan), runs, search };
}
