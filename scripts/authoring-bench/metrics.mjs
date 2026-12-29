import { tasks } from './tasks.mjs';

const original = ['tokens', 'toolCalls', 'elapsedMs', 'humanHints'];
const counters = [...original, 'modelTurns', 'cliCommands', 'returnedBytes', 'modelWaitMs'];
const contentTasks = Object.keys(tasks).filter(task => task !== 'blank');
const perMetric = fn => Object.fromEntries(counters.map(key => [key, fn(key)]));

function sum(rows, key) {
  let total = 0;
  for (const row of rows) {
    if (row?.[key] == null) return null;
    total += row[key];
  }
  if (!Number.isSafeInteger(total)) throw new Error(`Invalid total ${key}`);
  return total;
}

// Responses API usage already includes cached input and reasoning output. Never add those details again.
function withUsage({ responses, ...values }) {
  if (!Array.isArray(responses) || !responses.length || responses.length !== values.modelTurns) {
    throw new Error('Expected one usage record per measured modelTurns');
  }
  const seen = new Set();
  let tokens = 0;
  for (const { id, usage } of responses) {
    if (typeof id !== 'string' || !id.trim() || seen.has(id)) throw new Error('Expected distinct response IDs');
    seen.add(id);
    const { input_tokens, output_tokens, total_tokens } = usage ?? {};
    if (![input_tokens, output_tokens, total_tokens].every(n => Number.isSafeInteger(n) && n >= 0) ||
        input_tokens + output_tokens !== total_tokens) throw new Error('Incomplete or inconsistent response usage');
    tokens += total_tokens;
  }
  if (values.tokens != null && values.tokens !== tokens) throw new Error('Conflicting tokens and response usage');
  return { ...values, tokens };
}

export function metrics(values = {}) {
  if (!values || Array.isArray(values) || typeof values !== 'object') throw new Error('Expected metrics object');
  if (Object.hasOwn(values, 'responses')) values = withUsage(values);
  for (const key of Object.keys(values)) if (!counters.includes(key)) throw new Error(`Unknown metric ${key}`);
  const result = {};
  for (const key of counters) {
    const n = values[key] ?? null;
    if (n !== null && (!Number.isSafeInteger(n) || n < 0)) throw new Error(`Invalid metric ${key}`);
    result[key] = n;
  }
  return result;
}

export function summarize(attempts) {
  if (!Array.isArray(attempts) || attempts.length < 1 || attempts.length > 3 ||
      attempts.some((a, i) => typeof a.ok !== 'boolean' || (a.ok && i !== attempts.length - 1))) {
    throw new Error('Expected 1–3 attempts ending at the first success');
  }
  const totals = {};
  const rows = attempts.map(a => metrics(a.metrics));
  for (const key of counters) {
    // Preserve the four-field totals of archived trials. New grade reports record all eight keys.
    if (original.includes(key) || attempts.some(a => Object.hasOwn(a.metrics ?? {}, key))) totals[key] = sum(rows, key);
  }
  const timings = attempts.map(a => a.gradingMs);
  const gradingMs = Object.fromEntries(['total', 'rules', 'browser', 'rollback'].map(key => [key, sum(timings, key)]));
  const success = attempts.at(-1).ok;
  return {
    first: attempts[0].ok, withinThree: success || (attempts.length === 3 ? false : null),
    attempts: attempts.length, totals, missing: original.filter(key => totals[key] === null), gradingMs,
    outOfScope: attempts.filter(row => row.scope?.outside?.length || row.writesDuringChecks?.length).length,
    rollbackFailures: attempts.filter(row => row.rollback?.ok !== true).length,
  };
}

export function trialIdentity(task, baseline, options) {
  const { model, arm, pair, session, protocol } = options;
  if (![model, arm, pair, session, protocol].some(value => value !== undefined)) return { kind: 'grade', task, baseline };
  if (![model, pair, session].every(value => value?.trim()) || !['before', 'after'].includes(arm)) {
    throw new Error('A trial needs --model ID --arm before|after --pair ID --session UNIQUE');
  }
  return { kind: 'trial', task, baseline, model, arm, pair, session, protocol: protocol?.trim() || null };
}

export function appendTrial(identity, previous, attempt) {
  if (previous) {
    if (identity.kind !== 'trial' || Object.entries(identity).some(([key, value]) => previous[key] !== value)) {
      throw new Error('Refusing to overwrite a different report');
    }
    if (summarize(previous.attempts).withinThree !== null) throw new Error('Trial already complete');
  }
  const attempts = [...(previous?.attempts ?? []), attempt];
  return { ...identity, attempts, summary: summarize(attempts) };
}

function rate(summaries, field) {
  const known = summaries.filter(row => row[field] !== null);
  const passed = known.filter(row => row[field]).length;
  return { passed, measured: known.length, pending: summaries.length - known.length, rate: known.length ? passed / known.length : null };
}

function median(values) {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
}

// Repeats share a protocol, model and one fixed starting revision and rollback method per task.
function rounds(pairs, names) {
  const byPair = new Map();
  for (const row of pairs) {
    if (!names.includes(row.task)) continue;
    if (!byPair.has(row.pair)) byPair.set(row.pair, new Map());
    byPair.get(row.pair).set(row.task, row);
  }
  const groups = new Map();
  for (const [pair, entries] of byPair) {
    if (entries.size !== names.length) continue;
    const rows = names.map(name => entries.get(name));
    const { model, before: { protocol } } = rows[0];
    if (rows.some(row => row.model !== model || row.before.protocol !== protocol)) continue;
    const conditions = rows.map(({ task, before }) => ({ task, baseline: before.baseline, rollback: before.rollback }));
    const id = JSON.stringify([model, protocol, conditions]);
    if (!groups.has(id)) groups.set(id, { model, protocol, conditions, totals: [] });
    const before = rows.map(row => row.before.totals);
    const after = rows.map(row => row.after.totals);
    groups.get(id).totals.push({ pair, metrics: perMetric(key => {
      if (rows.some(row => row.metricDelta[key] === null)) return null;
      const a = sum(before, key);
      const b = sum(after, key);
      return { before: a, after: b, delta: b - a };
    }) });
  }
  for (const group of groups.values()) {
    group.median = perMetric(key => {
      const measured = group.totals.map(row => row.metrics[key]).filter(Boolean);
      return { rounds: measured.length, before: median(measured.map(row => row.before)),
        after: median(measured.map(row => row.after)), delta: median(measured.map(row => row.delta)) };
    });
  }
  return [...groups.values()];
}

export function compare(reports, sets = { content: contentTasks, blank: ['blank'] }) {
  const groups = new Map();
  const sessions = new Set();
  for (const report of reports) {
    if (report.kind !== 'trial') throw new Error('Comparison accepts recorded agent trials only');
    const { task, pair, arm, session, model, baseline } = report;
    trialIdentity(task, baseline, report);
    if (!task || !baseline || !pair || !session || sessions.has(session)) throw new Error('Expected distinct independent trial sessions');
    sessions.add(session);
    const key = JSON.stringify([task, pair]);
    const group = groups.get(key) ?? { task, pair, model };
    if (group.model !== model) throw new Error(`Different model in pair ${pair}`);
    if (group[arm]) throw new Error(`Duplicate ${arm} in pair ${pair}`);
    group[arm] = report;
    groups.set(key, group);
  }
  const pairs = [];
  for (const { task, pair, model, before, after } of groups.values()) {
    const arm = report => report && { session: report.session, baseline: report.baseline, protocol: report.protocol,
      ...summarize(report.attempts), rollback: report.attempts[0].rollback?.method };
    const a = arm(before);
    const b = arm(after);
    const reasons = [];
    if (!a || !b) reasons.push('missing-arm');
    else {
      if (!before.protocol?.trim() || before.protocol !== after.protocol) reasons.push('unmatched-protocol');
      if (before.baseline !== after.baseline) reasons.push('different-baselines');
      if (a.outOfScope || b.outOfScope || a.rollbackFailures || b.rollbackFailures) reasons.push('protection-failed');
      if (!a.rollback || [before, after].some(report => report.attempts.some(row => row.rollback?.method !== a.rollback))) {
        reasons.push('different-rollback');
      }
    }
    const matched = !reasons.length;
    if (a && b) {
      if (a.withinThree === null || b.withinThree === null) reasons.push('unfinished');
      if (a.withinThree === false || b.withinThree === false) reasons.push('failed');
    }
    const comparable = !reasons.length;
    const metricDelta = perMetric(key => comparable && a.totals[key] != null && b.totals[key] != null
      ? b.totals[key] - a.totals[key] : null);
    if (a && b && (a.missing.length || b.missing.length)) reasons.push('incomplete-metrics');
    const costDelta = reasons.length ? null : Object.fromEntries(original.map(key => [key, metricDelta[key]]));
    pairs.push({ task, pair, model, before: a ?? null, after: b ?? null, matched, reasons, costDelta, metricDelta });
  }
  const matched = pairs.filter(row => row.matched);
  const complete = matched.filter(row => !row.reasons.includes('unfinished'));
  const rates = arm => {
    const first = rate(matched.map(row => row[arm]), 'first');
    const withinThree = rate(complete.map(row => row[arm]), 'withinThree');
    withinThree.pending = matched.length - complete.length;
    return { first, withinThree };
  };
  return {
    pairs, matched: matched.length, costPairs: pairs.filter(row => row.costDelta).length,
    metricPairs: perMetric(key => matched.filter(row => row.metricDelta[key] !== null).length),
    before: rates('before'), after: rates('after'),
    rounds: Object.fromEntries(Object.entries(sets).map(([key, names]) => [key, rounds(matched, names)])),
  };
}
