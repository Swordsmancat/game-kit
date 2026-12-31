import { expect, it, onTestFinished } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { analyzeFunStudy } from '../scripts/play-evidence/fun-study.mjs';
import { studyHandoff } from '../scripts/play-evidence/handoff.mjs';
import { studyDecisionPreview } from '../scripts/play-evidence/study-view.mjs';
import { digest } from '../scripts/play-evidence/measurements.mjs';

function step(seq, milestones = []) {
  return { seq, checkpoint: `step${seq}`, next: `step${seq + 1}`, phase: 'work', visible: 'public', offered: ['keep', 'move'],
    action: 'keep', accepted: true, cost: 0, outcome: 'paid', milestones };
}
function opening(id, seed = 1) {
  return { id, rootId: `dock-${seed}`, seed, scenario: 'dock', origin: 'normal', policy: 'baseline', split: 'discovery',
    end: 'won', steps: [step(0, ['offer']), step(1), step(2, ['launch'])] };
}
function branch(id, loadout, end, { action = 'keep', seed = 1, won = true, gold = 3, enemy = 'north', budget = 1 } = {}) {
  const initial = Array.from({ length: end }, (_, i) => ({ id: `crew-${i}`, generation: 0 }));
  const series = { scope: 'crew', unit: 'entityLife', initial, events: [], samples: [{ tick: 0, stock: end }], capacities: [{ tick: 0, capacity: 4 }] };
  return { ...opening(id, seed), origin: 'probe', end: won ? 'won' : 'lost', steps: [{ ...step(0), action }],
    episodes: [{ stepSeq: 0, scope: 'crew', sourceRef: `clip-${id}`, clock: 'simulation', series }],
    branch: { conditions: { start: 'port', seed, enemy, action, budget, loadout }, results: { won, gold, saved: end }, cost: 1, visible: 'dock' } };
}
function input(runs) {
  const checks = [
    { id: 'sail', kind: 'milestone', event: 'launch', from: 'offer' },
    { id: 'body', kind: 'stockFlow', scope: 'crew', unit: 'entityLife' },
    { id: 'twins', kind: 'sameResult', match: ['won', 'gold'], where: { won: true }, contrast: 'body.end' },
    { id: 'read', kind: 'presentation', scope: 'crew', criterion: 'can track the flag', outcomes: ['clear', 'unclear'] },
    { id: 'want', kind: 'playerObservation', scope: 'twins', unprompted: true, criterion: 'which would you keep?', outcomes: ['keep', 'skip'] },
  ];
  const hypotheses = [
    { id: 'effect', scope: 'twins', evidenceKind: 'simulation', predicted: 'sameSurvival', contrary: 'oppositeSurvival',
      claim: 'crew always survives both ways', onSupport: 'try other enemies', onContrary: 'review the two cases' },
    { id: 'cue', scope: 'read', evidenceKind: 'presentation', predicted: 'unclear', contrary: 'clear',
      claim: 'cannot follow the flag', onSupport: 'show the flag', onContrary: 'preserve current cue' },
    { id: 'preference', scope: 'want', evidenceKind: 'human-playtest', predicted: 'skip', contrary: 'keep',
      claim: 'would skip both', onSupport: 'change objective', onContrary: 'keep objective' },
  ];
  const experiment = { id: 'contrast', predictions: { cue: 'miss', preference: 'see' }, requires: ['twins'], cost: 2,
    changes: ['signal'], nextAction: 'watch both', stopIf: 'both clear' };
  return { game: 'dock', build: '1', runs, plan: { question: '<unsafe>', decision: 'what to preserve?', preserve: ['control'],
    alternatives: ['unchanged', 'different goal'], referenceAction: 'keep', objectives: [{ metric: 'saved', direction: 'max' }],
    checks, hypotheses, experiments: [{ ...experiment, id: 'bad', changes: ['control'], cost: 0 },
      { ...experiment, id: 'unknown', predictions: { cue: null, preference: 'see' } },
      { ...experiment, id: 'costly', cost: 9 }, experiment] } };
}
const twins = () => [branch('intact', ['a', 'b', 'c'], 4), branch('gone', ['b', 'a', 'c'], 0)];

it('cuts an ordinary playthrough before the choice and checks a saved prediction against that cut alone', () => {
  const data = input([opening('normal'), opening('other', 2)]);
  const [prior, current, future] = data.runs[0].steps;
  prior.results = { secret: 'earlier hidden roll' };
  current.next = future.checkpoint = 'later enemy';
  current.cost = 19;
  current.visible = { stock: ['oil'], enemy: [] };
  future.visible = { enemy: ['crabs'] };
  const focus = { runId: 'normal', stepSeq: 1 };
  const preview = studyDecisionPreview(data, focus);
  expect(preview.decision).toEqual({ seq: 1, visible: current.visible, offered: ['keep', 'move'] });
  expect(JSON.stringify(preview)).not.toMatch(/hidden roll|later enemy|crabs|unsafe|baseline|cost|results|outcome/);
  const prediction = { previewSha256: preview.previewSha256, intent: null, action: 'move', expected: null, disconfirm: 'no change', cues: [0, 1] };
  expect(analyzeFunStudy(data, { focus, prediction }).segment).toMatchObject({ actual: { action: 'keep', cost: 19 },
    review: { matchesAction: false }, next: { visible: future.visible } });
  for (const patch of [{ action: 'missing' }, { cues: [2] }, { previewSha256: 'other' }]) {
    expect(() => analyzeFunStudy(data, { focus, prediction: { ...prediction, ...patch } })).toThrow(/预测/);
  }
  expect(() => studyDecisionPreview(data, { ...focus, stepSeq: 9 })).toThrow(/步骤/);
  expect(() => analyzeFunStudy(data, { focus: { ...focus, runId: 'other' }, prediction })).toThrow(/预测/);
});

it('keeps whole-game and off-step opinions out of local decisions and requires a matching experiment prerequisite', () => {
  const data = input([...twins(), opening('first', 3)]);
  data.plan.checks.push({ id: 'overall', kind: 'playerObservation', scope: 'whole_game', criterion: 'whole', outcomes: ['no'] },
    { id: 'local', kind: 'playerObservation', scope: 'play', criterion: 'this turn', outcomes: ['no', 'yes'] });
  data.plan.focus = { runId: 'first', stepSeq: 1 };
  const whole = { check: 'overall', scope: 'whole_game', build: '1', evidenceKind: 'human-playtest', sourceRef: 'note', code: 'no', consented: true };
  data.observations = [whole, { ...whole, check: 'local', scope: 'play', runId: 'first', stepSeq: 0 }];
  for (const e of data.plan.experiments) e.requires = [{ check: 'local', runId: 'first', stepSeq: 1, code: 'yes', evidenceKind: 'human-playtest' }];
  const report = analyzeFunStudy(data);
  expect(report.feedback.map(f => f.scope)).toEqual(['whole_game', 'play']);
  expect(report.segmentFeedback).toEqual([]);
  expect(report.next).toBeNull();
  expect(report.gaps.join()).toContain('this turn');
  data.observations[1].stepSeq = 1;
  expect(analyzeFunStudy(data).next).toBeNull();
  data.observations[1].code = 'yes';
  expect(analyzeFunStudy(data).next.caseIds).toEqual(['local:0']);
  data.observations[0].runId = 'first';
  expect(() => analyzeFunStudy(data)).toThrow(/整作/);
});

it('separates an expired target, late access and late settlement on the first ordinary route', () => {
  const route = (seed, ...events) => ({ ...opening(`run-${seed}`, seed), steps: events.map((e, i) => step(i, e.split(' '))) });
  const data = input([
    route(1, 'close', 'invest open', 'pay', 'close'), route(1, 'invest open', 'pay', 'close'),
    route(2, 'invest', 'close', 'open pay'), route(3, 'invest open', 'close', 'pay'),
    route(4, 'open pay', 'invest', 'close'), route(5, 'invest open', 'close'), route(6, 'close'),
    route(7, 'invest open', 'pay', 'close'), { ...route(8, 'invest open pay', 'close'), origin: 'probe' },
    { ...route(9, 'invest open pay', 'close'), split: 'holdout' },
  ]);
  data.runs[1].id = 'retry';
  data.plan.checks.push({ id: 'time', kind: 'payoffWindow', invest: 'invest', opportunity: 'open', payoff: 'pay', deadline: 'close' });
  data.plan.hypotheses.push({ ...data.plan.hypotheses[0], id: 'ready', scope: 'time', predicted: 'onTime', contrary: 'closedBeforeInvestment' });
  const report = analyzeFunStudy(data);
  expect(report.checks.at(-1).cases.map(c => c.code)).toEqual(['closedBeforeInvestment', 'lateOpportunity', 'latePayoff',
    'noOpportunity', 'unusedOpportunity', 'noInvestment', 'onTime']);
  expect(report.hypotheses.at(-1)).toMatchObject({ status: 'mixed', contraryCaseIds: ['time:0'], caseIds: ['time:6'] });
});

it('keeps an ambiguous or incomplete deadline out of the measured returns', () => {
  const data = input([opening('tie'), opening('missing', 2), opening('refused', 3), opening('short', 4), opening('wrong', 5)]);
  data.runs[0].steps = [step(0, ['offer', 'access']), step(1, ['launch', 'deadline'])];
  data.runs[2].steps = [step(0, ['offer']), { ...step(1, ['access']), accepted: false }, step(2, ['launch']), step(3, ['deadline'])];
  Object.assign(data.runs[3], { end: 'cutoff', reason: 'max-level' });
  data.runs[4].steps = [step(0, ['offer']), step(1, ['launch']), step(2, ['access']), step(3, ['deadline'])];
  const spec = { id: 'due', kind: 'payoffWindow', invest: 'offer', opportunity: 'access', payoff: 'launch', deadline: 'deadline' };
  data.plan.checks.push(spec);
  const report = analyzeFunStudy(data);
  expect(report.checks.at(-1).cases.map(c => c.status)).toEqual(Array(5).fill('uncovered'));
  expect(report.gaps.join()).toContain('due:0');
  spec.deadline = 'offer';
  expect(() => analyzeFunStudy(data)).toThrow(/不同里程碑/);
});

it('counts independent first openings, keeps unknowns and separates an achieved build from a granted one', () => {
  const data = input([opening('one'), opening('retry'), { ...opening('interrupted', 2), end: 'cutoff', reason: 'budget', steps: [] },
    { ...opening('prebuilt', 3), origin: 'probe' }, opening('granted', 4), opening('notYet', 5)]);
  data.runs[0].steps = [step(0, ['offer']), step(1, ['formed', 'launch']), step(2, ['launch'])];
  data.runs[4].steps = [step(0, ['formed', 'launch'])];
  data.runs[5].steps = [step(0, ['offer'])];
  data.plan.checks.push({ id: 'route', kind: 'buildJourney', invest: 'offer', formed: 'formed', payoff: 'launch' });
  data.plan.checks[0].policy = 'baseline';
  delete data.plan.checks[0].from;
  data.plan.hypotheses.push({ ...data.plan.hypotheses[0], id: 'rate', scope: 'sail', predicted: 'reached', contrary: 'missed', minRate: 0.75 });
  const result = analyzeFunStudy(data);
  expect(result.checks.at(-1).cases.map(c => c.code)).toEqual(['paidAgain', null, 'probe', 'noRecordedInvestment', 'notFormed']);
  expect(result.checks.at(-1).cases[0].detail).toMatchObject({ investments: [{ seq: 0, forgone: ['move'] }], formed: 1, payoff: 1, reuse: 2 });
  expect(result.hypotheses.at(-1)).toMatchObject({ status: 'unresolved', coverage: { total: 4, observed: 2, unknown: 1 } });
  data.plan.hypotheses.at(-1).minRate = 0.5;
  expect(analyzeFunStudy(data).hypotheses.at(-1).status).toBe('supported');
});

it('links a first offer to its own payoff window, never a retry, other objective or pre-choice encounter', () => {
  const spec = { id: 'hook', kind: 'choicePayoff', action: 'keep', scope: 'until-upgrade', target: 'win contested food',
    control: 'automatic', opportunityUnit: 'one contested piece', readyPredicate: 'hook equipped' };
  const take = (id, seed, roles) => {
    const events = [{ id: 'ready', kind: 'equip', role: 'ready', ms: 0 }];
    for (const role of roles) {
      const seq = events.length;
      events.push({ id: String(seq), kind: role === 'impact' ? 'swallow' : role, role, ms: seq,
        ...(role !== 'chance' && { parent: String(seq - 1) }) });
    }
    return { ...opening(id, seed), episodes: [{ scope: spec.scope, stepSeq: 0, clock: 'simulation', sourceRef: `receipt/${id}`,
      lab: { build: '1', clock: 'simulation', target: spec.target, readyPredicate: spec.readyPredicate,
        control: spec.control, opportunityUnit: spec.opportunityUnit, objective: { metric: 'food', direction: 'max' },
        runs: [{ id, durationMs: 10, reached: true, complete: true, source: 'normal', cohort: 'river', events,
          value: roles.filter(role => role === 'impact').length }] } }] };
  };
  const paid = ['chance', 'trigger', 'impact'];
  const skipped = opening('skip', 6), notOffered = opening('none', 7), wrong = take('wrong', 8, paid);
  skipped.steps[0].action = 'move';
  for (const s of notOffered.steps) { s.offered = ['move']; s.action = 'move'; }
  wrong.episodes[0].lab.target = 'any food';
  const offStep = take('elsewhere', 9, paid);
  offStep.episodes[0].stepSeq = 1;
  const partial = take('partial', 10, paid);
  Object.assign(partial.episodes[0].lab.runs[0], { complete: false, reason: 'cut short' });
  const data = input([take('gone', 1, []), take('retry', 1, paid), take('eaten', 2, [...paid, ...paid]),
    take('miss', 3, ['chance', 'trigger']), take('passed', 4, ['chance']), take('denied', 5, ['chance', 'blocked']),
    skipped, notOffered, wrong, offStep, partial, { ...take('probe', 11, paid), origin: 'probe' },
    { ...take('later', 12, paid), split: 'holdout' }, { ...opening('incomplete', 13), end: 'cutoff', reason: 'budget' }]);
  data.plan.checks.push(spec);
  data.plan.hypotheses.push({ ...data.plan.hypotheses[0], id: 'again', scope: 'hook', claim: 'take more food',
    predicted: 'paidAgain', contrary: 'noChance' });
  const focus = { runId: 'eaten', stepSeq: 0 };
  const { previewSha256 } = studyDecisionPreview(data, focus);
  const dir = mkdtempSync(join(tmpdir(), 'choice-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'study.json'), prediction = join(dir, 'prediction.json');
  writeFileSync(path, JSON.stringify(data));
  writeFileSync(prediction, JSON.stringify({ previewSha256, intent: 'eat', action: 'keep', expected: 'twice', disconfirm: 'empty', cues: [0] }));
  const { report, markdown } = studyHandoff(path, { focus, prediction });
  const check = report.checks.at(-1);
  expect(report.segment.payoffs).toEqual([{ check: 'hook', caseId: 'hook:1', action: 'keep', code: 'paidAgain',
    status: 'observed', contraryCaseIds: ['hook:0'] }]);
  expect(check.groups[0]).toMatchObject({ started: 11, counts: { paidAgain: 1, noChance: 1, notChosen: 1,
    notOffered: 1, unused: 1, blocked: 1, noImpact: 1, incomparable: 1, uncovered: 3 } });
  expect(report.hypotheses.at(-1)).toMatchObject({ status: 'mixed', caseIds: ['hook:1'], contraryCaseIds: ['hook:0'] });
  expect(check.cases[1].detail).toMatchObject({ stepSeq: 0, value: 2, paid: 2, postPayoff: { paid: 1 } });
  expect(markdown).toContain('选前期待 twice');
  expect(markdown).toContain('food 实收 2');
  expect(markdown).toContain('反例 hook:0 / gone，无机会');
  expect(markdown).not.toContain('receipt/elsewhere');
  delete spec.opportunityUnit;
  expect(() => analyzeFunStudy(data)).toThrow(/opportunityUnit/);
});

it('retains four cell evidence, old contributions, nonstandard solutions and missing controls by split', () => {
  const data = input([branch('low', ['a'], 3), branch('try', ['a'], 1, { action: 'move' }),
    branch('new', ['a','b'], 1), branch('now', ['a','b'], 4, { action: 'move' })]);
  data.plan.objectives[0] = { metric: 'saved', direction: 'max', threshold: 4, knownActions: ['keep'] };
  data.runs.forEach((r, i) => { r.branch.results.crew = [1, 1, 1, 3][i]; r.branch.cost = i % 2; });
  data.plan.checks.push({ id: 'build', kind: 'buildTransformation', before: ['a'], after: ['a','b'], action: 'move', reference: 'keep',
    metric: 'saved', direction: 'max', costWeight: 1, contributions: ['crew', 'unknown'] });
  const result = analyzeFunStudy(data);
  expect(result.branches.alternatives.map(a => a.id)).toEqual(['now']);
  expect(result.checks.at(-1).cases[0]).toMatchObject({ code: 'old_action_value_reversed', ids: ['low', 'try', 'new', 'now'],
    detail: { beforeValue: -3, afterValue: 2, old: [{ delta: 2 }, { delta: null }] } });
  const last = data.runs.at(-1);
  last.branch.conditions.enemy = 'other';
  expect(analyzeFunStudy(data).checks.at(-1).transformation.status).toBe('uncovered');
  data.runs.pop();
  expect(analyzeFunStudy(data).checks.at(-1).cases[0]).toMatchObject({ code: null, status: 'uncovered', evidenceRef: ['runs[0]', 'runs[1]', 'runs[2]'] });
});

it('keeps first arrivals, interrupted starts and independent holdouts apart from retries', () => {
  const retry = opening('retry');
  const runs = [{ ...opening('first'), end: 'lost', steps: [step(0, ['offer'])] }, retry, opening('ok', 2),
    { ...opening('cut', 3), end: 'cutoff', reason: 'depth', steps: [] }, { ...opening('held', 4), split: 'holdout' }];
  const result = analyzeFunStudy(input(runs));
  expect(result.checks[0].groups).toMatchObject([{ started: 3, reached: 1, waits: [{ id: 'ok', steps: 2 }], missed: ['first'], unknown: ['cut'] }]);
  expect(result.journey.cohorts[0]).toMatchObject({ roots: 3, attempts: 4, interruptions: [{ id: 'cut', reason: 'depth' }] });
  expect(result.next).toBeNull();
  expect(result.skipped.some(s => s.missing.includes('twins'))).toBe(true);
  expect(() => analyzeFunStudy(input([...runs, { ...opening('leak'), split: 'holdout' }]))).toThrow(/留出/);
  retry.steps[2].checkpoint = 'unrelated';
  expect(() => analyzeFunStudy(input(runs))).toThrow(/不连续/);
});

it('selects a controlled swap without a recipe, rejects missing controls and links divergent evidence', () => {
  const data = input([...twins(), branch('unrelated', ['c', 'b', 'a'], 1, { budget: 2 }),
    branch('richer', ['a', 'c', 'b'], 2, { gold: 9 }), branch('different', ['a', 'c', 'b'], 1, { enemy: 'other' })]);
  const report = analyzeFunStudy(data);
  expect(report.hypotheses.map(h => h.status)).toEqual(['contradicted', 'unresolved', 'unresolved']);
  expect(report.checks[2].cases).toMatchObject([{ ids: ['intact', 'gone'], detail: { values: [4, 0], result: { won: true, gold: 3 } } }]);
  expect(report.next).toMatchObject({ decisionId: 'contrast', separates: [['cue', 'preference']], caseIds: ['twins:0'] });
  expect(report.skipped[0].conflicts).toEqual(['control']);
  expect(report.branches.extrema[0]).toMatchObject({ best: { id: 'intact' }, worst: { id: 'gone' } });
  data.runs.push(branch('repeat', ['a', 'b', 'c'], 4));
  expect(analyzeFunStudy(data).branches.excluded).toHaveLength(1);
  data.runs.push(branch('conflict', ['a', 'b', 'c'], 2));
  expect(analyzeFunStudy(data).hypotheses[0].status).toBe('unresolved');
});

it('preserves distinct neighboring swaps even if one is more extreme and reports invalid ledgers separately', () => {
  const data = input([branch('base', ['b', 'a', 'c'], 0), branch('early', ['a', 'b', 'c'], 3),
    branch('late', ['b', 'c', 'a'], 4), branch('broken', ['b', 'c'], 2)]);
  data.runs[3].episodes[0].series.initial = [];
  const report = analyzeFunStudy(data);
  expect(report.checks[2].cases.map(row => row.detail.parts)).toEqual([['a', 'c'], ['a', 'b']]);
  expect(report.checks[2].missing).toBe(1);
  expect(report.gaps.some(g => g.includes('存量'))).toBe(true);
});

it('releases only the recipient or a single removal while keeping the remaining controls fixed', () => {
  const rows = [branch('lead', ['a', 'b'], 1), branch('wing', ['a', 'b'], 0), branch('cheap', ['a'], 0)];
  rows.forEach((run, i) => { run.branch.conditions.recipient = i === 1 ? 'wing' : 'lead'; });
  const data = input(rows);
  for (const [variable, ids] of [['recipient', ['wing', 'lead']], ['remove-one', ['lead', 'cheap']]]) {
    data.plan.checks[2].variable = variable;
    expect(analyzeFunStudy(data).checks[2].cases).toMatchObject([{ code: 'oppositeSurvival', ids }]);
  }
});

it('groups rescues by controlled action, retains contrary outcomes and the denominator by initial condition', () => {
  const runs = [];
  for (const [i, parts] of [['a', 'b', 'c'], ['b', 'a', 'c'], ['a', 'c', 'b']].entries()) {
    runs.push(branch(`fail${i}`, parts, 0, { won: false }), branch(`save${i}`, parts, 2, { action: 'move' }));
  }
  runs.push(branch('base', [], 2, { seed: 2 }), branch('loss', [], 0, { seed: 2, action: 'move', won: false }));
  const { branches } = analyzeFunStudy(input(runs));
  expect(branches.reversals.map(g => [g.direction, g.pairs.length])).toEqual([['rescue', 3], ['regression', 1]]);
  expect(branches.opposite).toMatchObject([{ action: 'move', regression: { before: 'base', after: 'loss' } }]);
  expect(branches.orders.find(o => o.pair.join() === 'a,b')).toMatchObject({ starts: 1, forward: { won: 2, total: 4 }, reverse: { won: 1, total: 2 } });
});

it('keeps a common solution apart from switching with hindsight and declines an incomplete matrix', () => {
  const data = input([branch('a', [], 4), branch('b', [], 1, { action: 'move' }),
    branch('c', [], 1, { seed: 2 }), branch('d', [], 4, { seed: 2, action: 'move' })]);
  const fixed = { id: 'common', kind: 'fixed', actions: ['keep', 'move'], objective: { metric: 'saved', direction: 'max', threshold: 3 }, budget: 1 };
  data.plan.checks.push(fixed);
  const calc = () => analyzeFunStudy(data).checks.find(c => c.id === 'common').cases[0];
  expect(calc()).toMatchObject({ code: 'noCommon', detail: { fixed: { met: 1 }, visible: { met: 1 }, oracle: { met: 2 } } });
  fixed.objective.threshold = 1;
  expect(calc().code).toBe('common');
  data.runs.pop();
  expect(calc()).toMatchObject({ code: null, status: 'incomparable' });
});

it('requires a matched observation, consent, scope, unprompted context and original clock before making a claim', () => {
  const data = input(twins());
  const observation = { check: 'want', scope: 'twins', evidenceKind: 'human-playtest', runId: 'gone', caseId: 'twins:0',
    sourceRef: 'anonymous', build: '1', code: 'keep', consented: true, prompted: false };
  for (const patch of [{ consented: false }, { prompted: true }, { build: '2' }, { scope: 'wrong' }, { caseId: 'twins:9' }]) {
    data.observations = [{ ...observation, ...patch }];
    expect(analyzeFunStudy(data).hypotheses[2].status).toBe('unresolved');
  }
  data.observations = [observation, { ...observation, sourceRef: 'second', code: 'skip' }];
  expect(analyzeFunStudy(data).hypotheses[2].status).toBe('mixed');
  data.observations = [{ ...observation, check: 'read', code: 'clear', evidenceKind: 'presentation', scope: 'crew' }];
  expect(analyzeFunStudy(data).hypotheses[1].status).toBe('unresolved');
  data.runs[1].episodes.push({ stepSeq: 0, scope: 'crew', clock: 'presentation', sourceRef: 'anonymous' });
  expect(analyzeFunStudy(data).hypotheses[1].status).toBe('contradicted');
  data.plan.hypotheses[2].evidenceKind = 'synthetic-persona';
  expect(() => analyzeFunStudy(data)).toThrow(/类型/);
});

it('separates agency evidence and identifies a genuinely new capability', () => {
  const data = input([opening('choice')]);
  data.runs[0].steps = [
    { ...step(0, ['target']), offered: ['{"kind":"take"}', '{"kind":"skip"}'], action: '{"kind":"take"}',
      actor: 'script', prompted: true, reward: { sample: 'oil' } },
    { ...step(1, ['later']), offered: ['{"kind":"keep"}', '{"kind":"leave"}'], action: '{"kind":"keep"}' },
    { ...step(2), offered: ['{"kind":"done"}'], action: '{"kind":"done"}' },
  ];
  data.plan.checks.push({ id: 'agency', kind: 'agency', event: 'target', minOptions: 2 },
    { id: 'capability', kind: 'capability', before: ['a'], after: ['a', 'b'], action: 'keep', metric: 'saved', direction: 'max', threshold: 4 });
  data.runs.push(branch('before-capability', ['a'], 3), branch('after-capability', ['a', 'b'], 4));
  const report = analyzeFunStudy(data);
  expect(report.checks.find(check => check.id === 'agency').cases[0]).toMatchObject({ code: 'automaticChoice', detail: {
    actorKind: 'automatic', offered: 2, laterChoiceCount: 1, prompted: true, reward: { sample: 'oil' },
  } });
  expect(report.checks.find(check => check.id === 'capability').cases[0]).toMatchObject({ code: 'newCapability', detail: {
    beforeValue: 3, afterValue: 4, beforePass: false, afterPass: true,
  } });
});

it('requires explicit sidecars, preserves the original question and escapes Markdown text', () => {
  const dir = mkdtempSync(join(tmpdir(), 'study-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const data = input(twins()), episode = data.runs[0].episodes[0];
  const series = join(dir, 'external.json'), path = join(dir, 'raw.json'), plan = join(dir, 'plan.json');
  writeFileSync(series, JSON.stringify(episode.series));
  delete episode.series;
  episode.seriesSha256 = digest(readFileSync(series));
  episode.sourceRef = series;
  writeFileSync(path, JSON.stringify(data));
  writeFileSync(plan, JSON.stringify(data.plan));
  const unbound = studyHandoff(path);
  expect(unbound.report.hypotheses[0].status).toBe('unresolved');
  const actual = studyHandoff(path, { plan, trace: [series] });
  expect(actual.report.hypotheses[0].status).toBe('contradicted');
  expect(actual.report.association.status).toBe('unbound');
  expect(actual.markdown).toContain('4 ↔ 0');
  expect(actual.markdown).not.toContain('<unsafe>');
  writeFileSync(series, '{}');
  expect(() => studyHandoff(path, { trace: [series] })).toThrow(/摘要/);
  data.plan.question = 'moved goal';
  writeFileSync(path, JSON.stringify(data));
  expect(() => studyHandoff(path, { plan })).toThrow(/计划/);
});
