import { statSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { readJson, saveJson } from './evidence.mjs';
import { conditionKeys, digest as sha256 } from './persona-evidence.mjs';
import { studyReady } from './persona-protocol.mjs';

export const studyUsage = `node scripts/play-evidence/persona-panel.mjs freeze PANEL_DIR PREDICTIONS.json
node scripts/play-evidence/persona-panel.mjs reveal PANEL_DIR OBSERVATIONS.json --digest SAVED_SHA256
node scripts/play-evidence/persona-panel.mjs repeat REPORT REPORT... [--out FILE]
node scripts/play-evidence/persona-panel.mjs compare --before REPORT --after REPORT [--before REPORT --after REPORT ...] [--out FILE]`;

const verdicts = ['not-recommended', 'mixed', 'recommended'];
const hash = value => sha256(JSON.stringify(value));
const ratio = (value, n) => n ? value / n : null;
const result = kind => ({ kind, calibrationStatus: 'uncalibrated' });

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function record(value, name, keys) {
  check(value && typeof value === 'object' && !Array.isArray(value), `Expected an object for ${name}`);
  if (keys) check(Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k)),
    `${name} requires exactly ${keys.join(', ')}`);
  return value;
}

function text(value, name) {
  check(typeof value === 'string' && value.trim() && value === value.trim(), `Invalid ${name}`);
  return value;
}

function unique(rows, field, name) {
  check(Array.isArray(rows) && rows.length, `Missing ${name}`);
  const indexed = new Map();
  for (const row of rows) {
    const key = text(record(row, name)[field], field);
    check(!indexed.has(key), `Duplicate ${field} in ${name}`);
    indexed.set(key, row);
  }
  return indexed;
}

function snapshot(panel) {
  const { panelId, genreId, roster, conditions } = record(panel, 'panel');
  text(panelId, 'panelId');
  text(genreId, 'genreId');
  record(conditions, 'conditions', conditionKeys);
  for (const k of conditionKeys) text(conditions[k], k);
  unique(roster, 'personaId', 'roster');
  let total = 0;
  for (const { personaId, originalWeight, tier } of roster) {
    check(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(personaId), 'Invalid personaId');
    check(['core', 'crossover', 'baseline-control'].includes(tier), 'Invalid roster tier');
    check(Number.isFinite(originalWeight) && originalWeight > 0 && originalWeight <= 1, 'Invalid originalWeight');
    total += originalWeight;
  }
  for (const { normalizedWeight, originalWeight } of roster) {
    // Some panel snapshots round normalized weights to four decimal places.
    check(Number.isFinite(normalizedWeight) && normalizedWeight > 0 && normalizedWeight <= 1 &&
      Math.abs(normalizedWeight - originalWeight / total) <= 0.000050001, 'Inconsistent normalizedWeight');
  }
  return { panelId, genreId, roster, conditions };
}

function unknownConditions(conditions) {
  return conditionKeys.filter(k => /^unknown$/i.test(conditions[k]));
}

// Freeze the participant-to-persona assignment and the ordinary agent's predictions together.
// Keep the returned digest outside the panel. A local file cannot attest consent or chronology.
function validatePlan(plan, panel) {
  record(plan, 'prediction plan', ['conditions', 'heldOut', 'scope', 'baselinePrompt', 'targets', 'predictions']);
  check(isDeepStrictEqual(plan.conditions, panel.conditions), 'Prediction conditions differ from panel');
  check(typeof plan.heldOut === 'boolean', 'Declare heldOut explicitly');
  text(plan.scope, 'scope');
  check(text(plan.baselinePrompt, 'baselinePrompt') !== plan.conditions.prompt && !/^unknown$/i.test(plan.baselinePrompt),
    'Provide the ordinary agent prompt separately');
  unique(plan.targets, 'id', 'targets');
  for (const target of plan.targets) {
    const { id, kind, criterion, choices, alternateBuild } = target;
    check(/^[a-z][a-z0-9-]{0,63}$/i.test(id), 'Invalid target id');
    text(criterion, 'criterion');
    const keys = ['id', 'kind', 'criterion'];
    if (kind === 'first-choice') {
      keys.push('choices');
      check(Array.isArray(choices) && choices.length >= 2 && new Set(choices).size === choices.length &&
        choices.every(c => !['abstain', 'unknown'].includes(text(c, 'choice'))), 'Invalid first-choice options');
    } else if (kind === 'preference') {
      keys.push('alternateBuild');
      check(text(alternateBuild, 'alternateBuild') !== panel.conditions.build && !/^unknown$/i.test(alternateBuild),
        'Preference requires a distinct alternateBuild');
    } else check(['discovery', 'recovery', 'severe-issue'].includes(kind), 'Unknown target kind');
    record(target, 'target', keys);
  }
  const assigned = unique(plan.predictions, 'participantId', 'predictions');
  for (const row of assigned.values()) {
    record(row, 'prediction', ['participantId', 'personaId', 'persona', 'baseline']);
    check(/^p-[a-f0-9]{8,32}$/.test(row.participantId), 'Use a random participantId like p-ab12cd34');
    check(panel.roster.some(r => r.personaId === row.personaId), 'Prediction outside the frozen roster');
    validateAnswers(row.persona, plan.targets, 'abstain');
    validateAnswers(row.baseline, plan.targets, 'abstain');
  }
  return assigned;
}

function optionsFor(target) {
  if (target.kind === 'preference') return ['panel', 'alternative', 'neither', 'tie'];
  return target.choices ?? [true, false];
}

function validateAnswers(answers, targets, skip) {
  record(answers, 'answers', targets.map(t => t.id));
  for (const target of targets) {
    const answer = answers[target.id];
    check(answer === skip || optionsFor(target).includes(answer), `Invalid answer for ${target.id}`);
  }
}

function timestamp(value, field) {
  const ms = Date.parse(text(value, field));
  check(Number.isFinite(ms) && new Date(ms).toISOString() === value.replace(/(?<=:\d\d)Z$/, '.000Z'),
    `${field} must be an ISO UTC timestamp`);
  return ms;
}

function validateObservations(data, plan, assigned, frozenAt) {
  record(data, 'observations file', ['conditions', 'evidenceSource', 'observations']);
  check(['human-playtest', 'synthetic-fixture'].includes(data.evidenceSource), 'Invalid observation source');
  check(isDeepStrictEqual(data.conditions, plan.conditions), 'Observation conditions differ from frozen conditions');
  const observed = unique(data.observations, 'participantId', 'observations');
  for (const row of observed.values()) {
    record(row, 'observation', ['participantId', 'informedConsent', 'unprompted', 'consentedAt', 'observedAt', 'outcomes']);
    check(assigned.has(row.participantId), 'Participant outside the frozen sample');
    check(row.informedConsent === true && row.unprompted === true, 'Require informed consent and unprompted play');
    const consent = timestamp(row.consentedAt, 'consentedAt');
    const at = timestamp(row.observedAt, 'observedAt');
    check(consent <= at && at > frozenAt && at <= Date.now(), 'Observe after freeze and consent, never in the future');
    validateAnswers(row.outcomes, plan.targets, 'unknown');
  }
  return observed;
}

function scorePredictions(rows, agent, choice) {
  let hit = 0, miss = 0, falsePositive = 0, correctNegative = 0, abstain = 0, unknown = 0;
  for (const row of rows) {
    const prediction = row[agent];
    if (row.actual === 'unknown') unknown++;
    else if (prediction === 'abstain') abstain++;
    else if (choice === undefined || row.actual === choice) {
      if (prediction === row.actual) hit++;
      else miss++;
    } else if (prediction === choice) falsePositive++;
    else correctNegative++;
  }
  const n = hit + miss + falsePositive + correctNegative;
  return { n, hit, miss, falsePositive, correctNegative, abstain, unknown,
    agreement: ratio(hit + correctNegative, n), falsePositiveRate: ratio(falsePositive, falsePositive + correctNegative),
    missRate: ratio(miss, hit + miss) };
}

function evaluateTarget(target, predictions, observed) {
  const rows = predictions.map(({ participantId, personaId, persona, baseline }) => ({
    participantId, personaId, persona: persona[target.id], baseline: baseline[target.id],
    actual: observed.get(participantId)?.outcomes[target.id] ?? 'unknown',
  }));
  // Compare on exactly the same judged cases. A more selective predictor gets no free lift.
  let n = 0, both = 0, personaOnly = 0, baselineOnly = 0;
  for (const { persona, baseline, actual } of rows) {
    if (actual === 'unknown' || persona === 'abstain' || baseline === 'abstain') continue;
    n++;
    if (persona === actual && baseline === actual) both++;
    else if (persona === actual) personaOnly++;
    else if (baseline === actual) baselineOnly++;
  }
  const paired = { n, personaOnly, baselineOnly, both, neither: n - both - personaOnly - baselineOnly,
    personaAgreement: ratio(both + personaOnly, n), baselineAgreement: ratio(both + baselineOnly, n),
    lift: ratio(personaOnly - baselineOnly, n) };
  // Categorical totals use exact matches. Each choice also gets a one-vs-rest confusion matrix.
  const scores = choice => ({ persona: scorePredictions(rows, 'persona', choice), baseline: scorePredictions(rows, 'baseline', choice) });
  const choices = optionsFor(target);
  return { ...target, rows, paired, ...scores(choices[0] === true ? true : undefined),
    byChoice: choices[0] === true ? [] : choices.map(choice => ({ choice, ...scores(choice) })) };
}

function studyPrediction(command, dir, file, digest) {
  const { panelSha256, ...metadata } = record(readJson(join(dir, 'panel.json')), 'panel');
  check(metadata.formatVersion === 2 && hash(metadata) === panelSha256, 'Panel changed after initialization');
  const panel = { ...snapshot(metadata), panelSha256 };
  check(!unknownConditions(panel.conditions).length, 'Cannot study unknown conditions');
  const path = join(dir, 'predictions.lock.json');
  if (command === 'freeze') {
    const plan = readJson(file);
    validatePlan(plan, panel);
    const frozenAt = new Date().toISOString();
    const lock = { formatVersion: 1, frozenAt, panel, plan };
    saveJson(path, lock);
    return { ...result(command), panelId: panel.panelId, frozenAt, digest: hash(lock) };
  }
  const lock = readJson(path);
  check(hash(lock) === digest && lock?.formatVersion === 1, 'Freeze digest mismatch');
  check(isDeepStrictEqual(lock.panel, panel), 'Panel changed after freeze');
  const { plan, frozenAt } = lock;
  const assigned = validatePlan(plan, panel);
  const data = readJson(file);
  const observed = validateObservations(data, plan, assigned, timestamp(frozenAt, 'frozenAt'));
  const report = { ...result(command), ...panel, digest, frozenAt, evidenceSource: data.evidenceSource,
    scope: plan.scope, heldOut: plan.heldOut, baselinePrompt: plan.baselinePrompt,
    expected: assigned.size, observed: observed.size, missing: [...assigned.keys()].filter(id => !observed.has(id)),
    observationsDigest: hash(data), targets: plan.targets.map(t => evaluateTarget(t, plan.predictions, observed)) };
  saveJson(join(dir, 'human-comparison.json'), report);
  return report;
}

// Normalize individual measurements, never trusting a display score or a claimed calibration.
function sampleOf(report, run, review, domainIds) {
  const { personaId, sessionId, trajectoryId, durationMs, stopReason, stages, actions, decisions = [] } = run;
  text(sessionId, 'sessionId');
  text(trajectoryId, 'trajectoryId');
  check(run.phase === report.phase && run.round === report.round && review.personaId === personaId &&
    review.sessionId === sessionId && review.evidenceSource === report.evidenceSource, 'Inconsistent trial identity or source');
  check(Number.isFinite(durationMs) && durationMs > 0 && Number.isSafeInteger(actions) && actions > 0,
    'Invalid trial duration or action count');
  check(['voluntary', 'satisfied', 'budget', 'unknown', 'interrupted', 'prompted'].includes(stopReason), 'Invalid stopReason');
  check(Array.isArray(stages) && stages.length && stages.every(s => text(s, 'stage')), 'Invalid trial stages');
  if (run.budget != null) check(Number.isSafeInteger(run.budget) && run.budget >= actions, 'Invalid action budget');
  if (run.guideDigest != null) text(run.guideDigest, 'guideDigest');
  check(verdicts.includes(review.verdict), 'Invalid verdict');
  record(review.domains, 'review domains', domainIds);
  record(report.heatmap[personaId], 'heatmap row', domainIds);
  const scores = {}, reach = {};
  for (const id of domainIds) {
    const entry = record(review.domains[id], 'domain');
    const { score } = entry;
    check(score === report.heatmap[personaId][id] && [1, 2, 3, 4, 5, 'uncovered', 'not-applicable'].includes(score),
      `Invalid or conflicting score for ${id}`);
    const allowedReach = typeof score === 'number' ? ['observed', 'operated', 'verified'] : [undefined, 'unreached', 'observed', 'operated', 'verified'];
    check(allowedReach.includes(entry.reach), `Invalid reach for ${id}`);
    scores[id] = score;
    reach[id] = entry.reach ?? 'unknown';
  }
  check(Array.isArray(decisions) && decisions.length === actions, 'Invalid decisions');
  const expectations = decisions.map(decision => {
    const { stage, target, expectation, observation, matchedExpectation } = record(decision, 'decision');
    check(stages.includes(stage) && [true, false, null, undefined].includes(matchedExpectation), 'Invalid decision stage or outcome');
    check(typeof target === 'string' && target.trim() && typeof expectation === 'string' && expectation.trim(), 'Invalid decision intent');
    check(observation == null ? matchedExpectation == null : typeof observation === 'string' && observation.trim(),
      'A measured response requires an observation');
    return { stage, target: target.trim(), expectation: expectation.trim(), observation: observation ?? null,
      matchedExpectation: matchedExpectation ?? null };
  });
  return { panelId: report.panelId, seed: report.conditions.seed, round: run.round, personaId, sessionId,
    trajectoryId, durationMs, stopReason, stages, actions, budget: run.budget ?? null, guideDigest: run.guideDigest ?? null,
    controllerDigest: run.controllerDigest, profileDigest: run.profileDigest, channel: run.channel, browserVersion: run.browserVersion,
    concurrency: run.concurrency, viewport: run.viewport, runtime: run.runtime, reviewRuntime: run.reviewRuntime, workbench: run.workbench,
    reviewControllerDigest: run.reviewControllerDigest, analysisControllerDigest: report.analysisControllerDigest,
    expectations, verdict: review.verdict, scores, reach };
}

function loadTrial(file, side, excluded) {
  const report = readJson(statSync(file).isDirectory() ? join(file, 'report.json') : file);
  const { panelId, genreId, roster, conditions } = snapshot(report);
  const { phase, round, evidenceSource, reviewsByPersona, heatmap, priorities = [] } = report;
  const reasons = unknownConditions(conditions).map(k => `unknown ${k}`);
  if (report.valid !== true) reasons.push('invalid report');
  if (evidenceSource !== 'synthetic-persona') reasons.push('unsupported source; human observations require reveal');
  if (!['guided', 'blind'].includes(phase)) reasons.push('not independent play');
  check(Number.isSafeInteger(round) && round > 0, 'Invalid trial round');
  const ids = roster.map(r => r.personaId).sort();
  if (!isDeepStrictEqual(Object.keys(record(reviewsByPersona, 'reviewsByPersona')).sort(), ids) ||
      !isDeepStrictEqual(Object.keys(record(heatmap, 'heatmap')).sort(), ids)) reasons.push('incomplete or unexpected reviews');
  if (!Array.isArray(report.runs) || report.runs.length !== roster.length ||
      report.runs.some(r => r?.independent !== true || r.stopReason === 'interrupted' || r.captureError)) {
    reasons.push('incomplete or shared trajectories');
  }
  const sortedRoster = roster.map(({ personaId, tier, originalWeight, normalizedWeight }) => ({ personaId, tier, originalWeight, normalizedWeight }));
  sortedRoster.sort((a, b) => a.personaId < b.personaId ? -1 : 1);
  if (!reasons.length && !studyReady(report)) reasons.push('unconfirmed role runtime or protocol mismatch');
  if (report.adjudications?.some(row => row.kind !== 'correct')) reasons.push('disputed evidence; use targeted retest');
  const trial = { panelId, genreId, phase, round, conditions, evidenceSource, roster: sortedRoster, side, protocol: report.protocol };
  if (reasons.length) {
    excluded.push({ ...trial, reasons });
    return null;
  }
  const runs = unique(report.runs, 'personaId', 'runs');
  const domainIds = Object.keys(record(heatmap[ids[0]], 'heatmap')).sort();
  check(domainIds.length === 8 && domainIds.every(id => /^[a-z][a-z0-9-]*$/.test(id)), 'Invalid domain IDs');
  const samples = ids.map(id => {
    check(runs.has(id), 'Missing run for reviewed persona');
    return sampleOf(report, runs.get(id), record(reviewsByPersona[id], 'review'), domainIds);
  });
  check(Array.isArray(priorities) && priorities.every(p => p && ['blocker', 'risk', 'strength', 'preference', 'gap'].includes(p.kind) &&
    Array.isArray(p.personaIds) && p.personaIds.every(id => ids.includes(id)) && typeof p.summary === 'string'), 'Invalid priorities');
  return { ...trial, samples, priorities, domainIds };
}

function distinctTrials(trials, excluded) {
  const seen = new Map();
  const conflicts = new Map();
  for (const trial of trials) {
    for (const sample of trial.samples) {
      for (const key of ['sessionId', 'trajectoryId']) {
        const id = `${key}:${sample[key]}`;
        if (seen.has(id)) {
          conflicts.set(seen.get(id), `reused ${key}`);
          conflicts.set(trial, `reused ${key}`);
        }
        seen.set(id, trial);
      }
    }
  }
  return trials.filter(trial => {
    if (!conflicts.has(trial)) return true;
    const { panelId, phase, round, conditions, side } = trial;
    excluded.push({ panelId, phase, round, conditions, side, reasons: [conflicts.get(trial)] });
    return false;
  });
}

function cohort(trial, comparing) {
  const { genreId, phase, round, evidenceSource, roster, conditions, samples } = trial;
  const { build, seed, platform, scenario, prompt, model } = conditions;
  const coverage = samples.map(({ personaId, stages, scores, reach, budget, guideDigest, controllerDigest, profileDigest, channel, browserVersion,
    concurrency, viewport, runtime, reviewRuntime, reviewControllerDigest, analysisControllerDigest, workbench }) => ({
    personaId, stages, reach, budget, guideDigest, controllerDigest, profileDigest, channel, browserVersion,
    concurrency, viewport, runtime, reviewRuntime, reviewControllerDigest, analysisControllerDigest, workbench,
    cells: Object.fromEntries(Object.entries(scores).map(([id, s]) => [id, typeof s === 'number' ? 'measured' : s])) }));
  return { genreId, phase, evidenceSource, roster, coverage, platform, scenario, prompt, model, protocol: trial.protocol,
    ...(comparing ? { seed, round } : { build }) };
}

function groupsOf(items, key) {
  const groups = new Map();
  for (const item of items) {
    const id = key(item);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(item);
  }
  return groups.values();
}

function distribution(values) {
  const bars = [0, 0, 0, 0, 0];
  let uncovered = 0, notApplicable = 0, min = null, max = null, n = 0, sum = 0;
  for (const value of values) {
    if (value === 'uncovered') uncovered++;
    else if (value === 'not-applicable') notApplicable++;
    else {
      bars[value - 1]++;
      min = Math.min(min ?? value, value);
      max = Math.max(max ?? value, value);
      n++;
      sum += value;
    }
  }
  return { bars, uncovered, notApplicable, n, mean: ratio(sum, n), min, max, spread: n ? max - min : null };
}

// Use one mean per persona. Repeating a trial never increases that persona's audience weight.
function sensitivity(roster, values, change = false) {
  let sum = 0, weightedSum = 0, totalWeight = 0, count = 0;
  for (const { personaId, normalizedWeight } of roster) {
    const value = values[personaId];
    if (value === null) continue;
    weightedSum += value * normalizedWeight;
    sum += value;
    totalWeight += normalizedWeight;
    count++;
  }
  const equal = ratio(sum, count);
  const weighted = ratio(weightedSum, totalWeight);
  const leaveOneOut = roster.filter(r => values[r.personaId] !== null).map(({ personaId, normalizedWeight }) => ({
    personaId, value: count < 2 ? null : (weightedSum - values[personaId] * normalizedWeight) / (totalWeight - normalizedWeight),
  }));
  // Compare direction for deltas and the BARS 4 threshold for levels.
  const verdict = v => change ? Math.sign(Math.round(v * 1e9)) : v >= 4 - 1e-9;
  const flips = weighted !== null && [equal, ...leaveOneOut.map(x => x.value)].some(v => v !== null && verdict(v) !== verdict(weighted));
  return { equal, weighted, leaveOneOut, flips };
}

const decisionKey = d => JSON.stringify([d.stage, d.target, d.expectation]);

function summarize(trials) {
  const { genreId, phase, roster, evidenceSource, domainIds, conditions: { seed, ...conditions } } = trials[0];
  const personas = roster.map(({ personaId }, index) => {
    const samples = trials.map(t => t.samples[index]);
    const domains = Object.fromEntries(domainIds.map(id => [id, distribution(samples.map(s => s.scores[id]))]));
    const outcomes = Array.from(groupsOf(samples.flatMap(s => s.expectations), decisionKey), group => ({
      stage: group[0].stage, target: group[0].target, expectation: group[0].expectation, ...expectationRate(group),
    }));
    return { personaId, samples, domains, outcomes };
  });
  const domains = domainIds.map(domain => {
    const means = Object.fromEntries(personas.map(p => [p.personaId, p.domains[domain].mean]));
    const divergence = [];
    const values = [];
    for (const trial of trials) {
      const scores = trial.samples.map(s => s.scores[domain]);
      values.push(...scores);
      const { spread } = distribution(scores);
      if (spread >= 2) divergence.push({ panelId: trial.panelId, seed: trial.conditions.seed, round: trial.round, spread });
    }
    return { domain, ...distribution(values), divergence, sensitivity: sensitivity(roster, means) };
  });
  const rounds = [...new Set(trials.map(t => t.round))].sort((a, b) => a - b);
  return { genreId, conditions, phase, round: rounds.length === 1 ? rounds[0] : null, rounds, evidenceSource, roster,
    panelIds: trials.map(t => t.panelId), personas, domains };
}

function expectationRate(decisions) {
  let matched = 0, n = 0;
  for (const decision of decisions) {
    if (decision.matchedExpectation === null) continue;
    n++;
    if (decision.matchedExpectation) matched++;
  }
  return { n, matched, unknown: decisions.length - n, rate: ratio(matched, n) };
}

function pairedExpectations(before, after) {
  const decisions = [...before.map(d => ({ ...d, side: 'before' })), ...after.map(d => ({ ...d, side: 'after' }))];
  return Array.from(groupsOf(decisions, decisionKey), group => {
    const { stage, target, expectation } = group[0];
    const a = expectationRate(group.filter(d => d.side === 'before'));
    const b = expectationRate(group.filter(d => d.side === 'after'));
    return { stage, target, expectation, before: a, after: b, delta: a.n && b.n ? b.rate - a.rate : null };
  });
}

function comparePair(before, after) {
  const { genreId, phase, round, evidenceSource, roster, domainIds } = before;
  const regressions = [], retainedStrengths = [];
  const changes = before.samples.map((a, index) => {
    const b = after.samples[index];
    const { personaId } = a;
    const deltas = {};
    for (const domain of domainIds) {
      const from = a.scores[domain], to = b.scores[domain];
      deltas[domain] = typeof from === 'number' ? to - from : null;
      const item = { personaId, domain, from, to, reach: b.reach[domain] };
      if (deltas[domain] < 0) regressions.push(item);
      if (from >= 4 && to >= 4) retainedStrengths.push(item);
    }
    if (verdicts.indexOf(b.verdict) < verdicts.indexOf(a.verdict)) {
      regressions.push({ personaId, metric: 'verdict', from: a.verdict, to: b.verdict });
    }
    return { personaId, before: a, after: b, deltas, durationDeltaMs: b.durationMs - a.durationMs,
      actionsDelta: b.actions - a.actions, stopChanged: a.stopReason !== b.stopReason,
      expectations: pairedExpectations(a.expectations, b.expectations) };
  });
  const domains = domainIds.map(domain => {
    const values = Object.fromEntries(changes.map(c => [c.personaId, c.deltas[domain]]));
    return { domain, before: distribution(before.samples.map(s => s.scores[domain])),
      after: distribution(after.samples.map(s => s.scores[domain])), sensitivity: sensitivity(roster, values, true) };
  });
  const priorities = after.priorities.filter(p => p.kind !== 'strength');
  return { genreId, phase, round, evidenceSource, roster, seed: before.conditions.seed,
    beforePanelId: before.panelId, afterPanelId: after.panelId, beforeConditions: before.conditions, afterConditions: after.conditions,
    changes, regressions, retainedStrengths, priorities, domains };
}

function compareTrials(trials, excluded) {
  const pairs = [];
  const cohorts = new Map();
  for (const side of ['before', 'after']) {
    const builds = new Set(trials.filter(t => t.side === side).map(t => t.conditions.build));
    check(builds.size <= 1, `Multiple builds on --${side}`);
  }
  for (const group of groupsOf(trials, t => hash(cohort(t, true)))) {
    const before = group.filter(t => t.side === 'before');
    const after = group.filter(t => t.side === 'after');
    if (before.length === 1 && after.length === 1 && before[0].conditions.build !== after[0].conditions.build) {
      const pair = comparePair(before[0], after[0]);
      pairs.push(pair);
      const { seed, ...matched } = cohort(before[0], true);
      const id = hash(matched);
      if (!cohorts.has(id)) cohorts.set(id, []);
      cohorts.get(id).push(pair);
      continue;
    }
    for (const trial of group) {
      const { panelId, side, conditions } = trial;
      const key = cohort(trial, true);
      const reasons = [];
      if (before.length > 1 || after.length > 1) reasons.push('ambiguous seed pair');
      else if (before.length && after.length) reasons.push('same build');
      else {
        const opposite = trials.filter(t => t.side !== side && t.conditions.seed === conditions.seed);
        if (!opposite.length) reasons.push('unmatched seed');
        for (const other of opposite) {
          const candidate = cohort(other, true);
          const mismatches = Object.keys(key).filter(k => !isDeepStrictEqual(key[k], candidate[k]));
          reasons.push(`${other.panelId} differs in ${mismatches.join(', ')}`);
        }
      }
      excluded.push({ panelId, side, conditions, ...key, reasons });
    }
  }
  const groups = Array.from(cohorts.values(), group => {
    const first = group[0];
    const domains = first.domains.map(({ domain }) => {
      const personas = first.roster.map(({ personaId }, index) => {
        const deltas = group.map(pair => pair.changes[index].deltas[domain]).filter(value => value !== null);
        return { personaId, n: deltas.length, improved: deltas.filter(d => d > 0).length,
          regressed: deltas.filter(d => d < 0).length, unchanged: deltas.filter(d => d === 0).length,
          meanDelta: ratio(deltas.reduce((sum, d) => sum + d, 0), deltas.length) };
      });
      const means = Object.fromEntries(personas.map(p => [p.personaId, p.meanDelta]));
      return { domain, personas, sensitivity: sensitivity(first.roster, means, true) };
    });
    return { phase: first.phase, round: first.round, evidenceSource: first.evidenceSource, roster: first.roster,
      matches: group.map(({ seed, beforePanelId, afterPanelId }) => ({ seed, beforePanelId, afterPanelId })), domains };
  });
  return { ...result('compare'), comparable: pairs.length > 0, pairs, groups, excluded };
}

export function runStudyCommand(command, args) {
  const string = { type: 'string' }, many = { ...string, multiple: true };
  const options = { freeze: {}, reveal: { digest: string }, repeat: { out: string }, compare: { before: many, after: many, out: string } };
  check(Object.hasOwn(options, command), studyUsage);
  const { values, positionals } = parseArgs({ args, options: options[command], allowPositionals: true });
  if (command === 'freeze' || command === 'reveal') {
    check(positionals.length === 2 && (command === 'freeze' || values.digest), studyUsage);
    return studyPrediction(command, positionals[0], positionals[1], values.digest);
  }
  const excluded = [];
  let trials;
  if (command === 'repeat') {
    check(positionals.length >= 2, studyUsage);
    trials = positionals.map(file => loadTrial(file, 'repeat', excluded));
  } else {
    check(!positionals.length && values.before?.length && values.after?.length, studyUsage);
    trials = ['before', 'after'].flatMap(side => values[side].map(file => loadTrial(file, side, excluded)));
  }
  const eligible = distinctTrials(trials.filter(Boolean), excluded);
  const output = command === 'compare' ? compareTrials(eligible, excluded) : {
    ...result(command), groups: Array.from(groupsOf(eligible, t => hash(cohort(t, false))), summarize), excluded,
  };
  if (values.out !== undefined) saveJson(values.out, output);
  return output;
}
