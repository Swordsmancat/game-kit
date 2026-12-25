import { expect, it } from 'vitest';
import { analyzeDecision } from '../scripts/play-evidence/decision.mjs';

const actions = ['sort', 'load', 'reserve', 'wait'];
function situation(id, values, costs = [], visible = id) {
  const start = `shift-${id}/crew-2/seed-7`;
  return { id, visible, start, results: values.map((value, i) => ({ action: actions[i], start, value, cost: costs[i] ?? 1 })) };
}

function input(situations = [situation('early', [5, 3]), situation('late', [3, 5])]) {
  return { build: 'post-1', objective: { metric: 'letters', direction: 'max', threshold: 5 },
    actions: actions.slice(0, situations[0].results.length), budget: 1,
    samples: [{ id: 'day-1', cohort: 'unseen', situations }] };
}

it('keeps a cheap common solution alongside a real reversal and a value-only improvement', () => {
  const trial = input([situation('early', [8, 2, 5, 5], [1, 1, 1, 0]), situation('late', [3, 8, 5, 5], [1, 1, 1, 0])]);
  trial.samples[0].situations[1].results.reverse();
  const { samples: [day], cohorts } = analyzeDecision(trial);
  expect(day.common).toEqual([{ action: 'reserve', maxCost: 1, totalCost: 2 }, { action: 'wait', maxCost: 0, totalCost: 0 }]);
  expect(day.cheapestCost).toBe(0);
  expect(day.reversals).toContainEqual({ actions: ['sort', 'load'], threshold: true, evidence: [
    { situation: 'early', winner: 'sort', threshold: true }, { situation: 'late', winner: 'load', threshold: true },
  ] });
  expect(day.fixed).toMatchObject({ met: 2, totalValue: 10, totalCost: 0, choices: [{ action: 'wait' }, { action: 'wait' }] });
  expect(day.visible.gain).toEqual({ met: 0, value: 6, cost: -2, kind: 'value' });
  expect(cohorts[0].withVisibleCostSaving).toBe(0);
  expect(cohorts[0]).toMatchObject({ withCommon: 1, withReversal: 1, withThresholdReversal: 1,
    visibleComparable: 1, withVisibleGain: 0, withVisibleValueGain: 1 });
});

it('chooses a shared response by hits before total value, even when an extra hit lowers the total', () => {
  const trial = input([situation('one', [100, 5], [], 'dock'), situation('two', [4, 5], [], 'dock'), situation('three', [5, 4])]);
  const { samples: [day], cohorts } = analyzeDecision(trial);
  expect(day.fixed).toMatchObject({ met: 2, totalValue: 109 });
  expect(day.visible).toMatchObject({ met: 3, totalValue: 15, gain: { met: 1, value: -94 }, choices: [
    { situation: 'one', visible: 'dock', action: 'load' }, { situation: 'two', visible: 'dock', action: 'load' },
    { situation: 'three', action: 'sort' },
  ] });
  expect(day.oracle).toMatchObject({ met: 3, totalValue: 110, gain: { met: 1, value: 1 } });
  expect(day.reversals[0].evidence[0].situation).toBe('three');
  expect(cohorts[0]).toMatchObject({ withVisibleGain: 1, withVisibleValueGain: 0 });
});

it('distinguishes visible switching, known identical cues and unknown visibility without losing the oracle', () => {
  const trial = input();
  const hidden = structuredClone(trial.samples[0]);
  hidden.id = 'hidden';
  for (const row of hidden.situations) row.visible = 'same route';
  const unknown = structuredClone(trial.samples[0]);
  unknown.id = 'unknown';
  unknown.situations[1].visible = null;
  trial.samples.push(hidden, unknown);
  const { samples: [known, same, missing], cohorts } = analyzeDecision(trial);
  expect(known.visible.gain).toMatchObject({ met: 1, value: 2, kind: 'met' });
  expect(same.visible.gain).toMatchObject({ met: 0, value: 0, cost: 0, kind: 'none' });
  expect(same.visible.choices.map(row => row.action)).toEqual(['sort', 'sort']);
  expect(missing.visible).toBeNull();
  expect(missing.reasons).toContain('选前可见信息未知');
  for (const sample of [same, missing]) expect(sample.oracle.gain).toMatchObject({ met: 1, value: 2, kind: 'met' });
  expect(cohorts[0]).toMatchObject({ comparable: 3, visibleComparable: 2, withVisibleGain: 1 });
});

it.each(['min', 'max'])('counts fewer moves only for an equal objective (%s), preserving information limits', direction => {
  const trial = input([situation('early', [5, 5], [0, 1]), situation('late', [5, 5], [1, 0])]);
  trial.objective.direction = direction;
  trial.costUnit = 'moves';
  trial.samples[0].situations[0].results[0].costUnit = 'moves';
  for (const visible of ['same', null]) {
    trial.samples.push({ ...trial.samples[0], id: visible ?? 'unknown',
      situations: trial.samples[0].situations.map(row => ({ ...row, visible })) });
  }
  const { samples: [open, same, missing], cohorts } = analyzeDecision(trial);
  expect(open.visible.gain).toEqual({ met: 0, value: 0, cost: 1, kind: 'cost' });
  expect(open.visible.choices.map(row => row.action)).toEqual(['sort', 'load']);
  expect(same.visible.gain.kind).toBe('none');
  expect(missing.visible).toBeNull();
  expect(missing.oracle.gain.cost).toBe(1);
  expect(cohorts[0]).toMatchObject({ visibleComparable: 2, withVisibleGain: 0, withVisibleValueGain: 0, withVisibleCostSaving: 1 });
});

it('does not present extra success at extra cost as savings', () => {
  const trial = input([situation('first', [5, 0], [0, 1]), situation('last', [0, 5], [0, 1])]);
  const result = analyzeDecision(trial);
  expect(result.samples[0].visible.gain).toEqual({ met: 1, value: 5, cost: -1, kind: 'met' });
  expect(result.cohorts[0].withVisibleCostSaving).toBe(0);
});

it('uses inclusive minimum targets and reports a positive saving without reversing raw values', () => {
  const trial = input([situation('one', [2, 5]), situation('two', [8, 1])]);
  trial.objective = { metric: 'delay', direction: 'min', threshold: 2 };
  const [day] = analyzeDecision(trial).samples;
  expect(day.fixed).toMatchObject({ met: 1, totalValue: 6, choices: [{ action: 'load' }, { action: 'load' }] });
  expect(day.visible).toMatchObject({ met: 2, totalValue: 3, gain: { met: 1, value: 3 } });
  expect(day.reversals[0].evidence.map(row => row.winner)).toEqual(['sort', 'load']);
});

it('separates raw reversals from threshold reversals and uses worst per-situation cost for affordability', () => {
  const trial = input([situation('one', [9, 6, 100], [2, 1, 3]), situation('two', [5, 7, 200], [0, 1, 0])]);
  trial.budget = 2;
  trial.samples[0].situations[0].results[2].replay = 'receipt-44';
  const { samples: [day], cohorts } = analyzeDecision(trial);
  expect(day.common).toEqual([{ action: 'sort', maxCost: 2, totalCost: 2 }, { action: 'load', maxCost: 1, totalCost: 2 }]);
  expect(day.cheapestCost).toBe(1);
  expect(day.overBudget).toEqual([{ situation: 'one', action: 'reserve', cost: 3 }]);
  expect(day.situations[0].results[2]).toMatchObject({ value: 100, cost: 3, replay: 'receipt-44' });
  expect(day.fixed.totalValue).toBe(14);
  expect(day.oracle.totalValue).toBe(209);
  expect(day.reversals).toMatchObject([{ actions: ['sort', 'load'], threshold: false }]);
  expect(cohorts[0]).toMatchObject({ withReversal: 1, withThresholdReversal: 0 });
});

it('does not invent a baseline when affordable sets are disjoint or pick an infeasible action for a shared cue', () => {
  const trial = input([situation('one', [5, 2, 99, 100], [1, 0, 2, 3]), situation('two', [99, 99, 6, 3], [2, 2, 1, 0])]);
  const [day] = analyzeDecision(trial).samples;
  expect(day.status).toBe('incomparable');
  expect(day.fixed).toBeNull();
  expect(day.visible).toMatchObject({ met: 2, totalValue: 11, gain: null });
  expect(day.oracle.gain).toBeNull();
  trial.samples[0].situations[1].visible = 'one';
  const [hidden] = analyzeDecision(trial).samples;
  expect(hidden.visible).toBeNull();
  expect(hidden.oracle.totalValue).toBe(11);
});

it('keeps local reversal evidence when a third situation rules out both fixed actions', () => {
  const trial = input([
    situation('one', [5, 3, 3, 3], [1, 1, 2, 2]), situation('two', [3, 5, 3, 3], [1, 1, 2, 2]),
    situation('three', [3, 3, 5, 3], [2, 2, 1, 1]),
  ]);
  const { samples: [day], cohorts } = analyzeDecision(trial);
  expect(day.reversals).toMatchObject([{ actions: ['sort', 'load'], threshold: true }]);
  expect(day.fixed).toBeNull();
  expect(day.visible.gain).toBeNull();
  expect(cohorts[0]).toMatchObject({ comparable: 0, incomparable: 1, withReversal: 0 });
});

it('retains missing columns, off-prefix over-budget controls, too few options and non-arrivals in their cohort', () => {
  const trial = input();
  trial.samples.push(
    { id: 'missed', cohort: 'unseen', situations: [], reason: 'lost before dock' },
    { id: 'gap', cohort: 'unseen', situations: [situation('early', [5, 3]), situation('late', [3])] },
    { id: 'wrong', cohort: 'unseen', situations: [situation('early', [5, 3], [1, 2]), situation('late', [3, 5])] },
    { id: 'short', cohort: 'unseen', situations: [situation('early', [5, 3])] },
    { id: 'limited', cohort: 'unseen', situations: [situation('early', [5, 3], [1, 2]), situation('late', [3, 5])] },
    { id: 'selected', cohort: 'curated', situations: [situation('early', [5, 7]), situation('late', [5, 7])] },
  );
  trial.samples[3].situations[0].results[1].start = 'other random seed';
  const { samples, cohorts } = analyzeDecision(trial);
  expect(cohorts).toMatchObject([
    { cohort: 'unseen', started: 6, unreached: 1, reached: 5, incomparable: 4, comparable: 1, withCommon: 0, withReversal: 1 },
    { cohort: 'curated', started: 1, reached: 1, comparable: 1, withCommon: 1, withReversal: 0 },
  ]);
  expect(samples[1]).toMatchObject({ status: 'unreached', reasons: ['lost before dock'] });
  expect(samples[2].reasons).toContain('late 缺少操作 load');
  expect(samples[3].reasons).toContain('early / load 起点不符');
  for (const sample of samples.slice(1, 5)) expect(sample).toMatchObject({ common: null, reversals: null, visible: null, oracle: null });
  expect(samples[5].visible.gain).toBeNull();
  expect(samples[0].fixed.choices[0].action).toBe('sort');
  expect(samples[6].fixed.choices[0].action).toBe('load');
});

function withRecovery() {
  const trial = input();
  const controls = { failure: 'lost-4', loss: 'one ticket', aid: 'transfer', usage: 'unused' };
  trial.samples[0].recovery = {
    keep: { ...controls, action: 'sort', cost: 0, won: false, advanced: false },
    switch: { ...controls, action: 'load', cost: 1, won: true, advanced: true },
    bypass: { ...controls, action: 'ferry', cost: 3, won: null, advanced: true },
  };
  return trial;
}

it('separates a rescued retry from bypass, advancement alone, victory alone and two successful retries', () => {
  const trial = withRecovery();
  const { keep, switch: change } = trial.samples[0].recovery;
  const result = () => analyzeDecision(trial).samples[0].recovery;
  expect(result()).toMatchObject({ comparable: true, recovered: true, changedOutcome: true,
    bypass: { won: null, advanced: true, cost: 3 }, switch: { won: true, advanced: true, cost: 1 } });
  change.won = false;
  expect(result()).toMatchObject({ recovered: false, changedOutcome: false });
  change.won = true;
  change.advanced = false;
  expect(result().recovered).toBe(false);
  keep.won = keep.advanced = change.advanced = true;
  expect(result()).toMatchObject({ recovered: false, changedOutcome: false });
  keep.advanced = false;
  expect(result()).toMatchObject({ recovered: false, changedOutcome: true });
});

it.each(['failure', 'loss', 'aid', 'usage', 'action', 'won', 'advanced'])('withholds recovery on inconsistent or unknown %s', field => {
  const trial = withRecovery();
  const pair = trial.samples[0].recovery;
  pair.switch[field] = field === 'action' ? pair.keep.action : ['won', 'advanced'].includes(field) ? null : 'different';
  const { recovery } = analyzeDecision(trial).samples[0];
  expect(recovery).toMatchObject({ comparable: false, recovered: null, changedOutcome: null });
  expect(recovery.reasons.join(' ')).toContain(field);
});

it.each([
  ['build', data => { data.build = ' '; }],
  ['objective.direction', data => { data.objective.direction = 'up'; }],
  ['objective.threshold', data => { data.objective.threshold = Infinity; }],
  ['budget', data => { data.budget = -1; }],
  ['costUnit', data => { data.costUnit = ''; }],
  ['results[0].costUnit', (data, rows) => { data.costUnit = 'moves'; rows[0].results[0].costUnit = 'gold'; }],
  ['actions[2]', data => { data.actions.push('load'); }],
  ['samples[1].id', data => { data.samples.push(data.samples[0]); }],
  ['samples[0].reason', data => { data.samples[0].situations = []; }],
  ['situations[1].id', (_, rows) => { rows[1].id = rows[0].id; }],
  ['situations[0].visible', (_, rows) => { delete rows[0].visible; }],
  ['results[1].action', (_, rows) => { rows[0].results[1].action = 'sort'; }],
  ['results[0].action', (_, rows) => { rows[0].results[0].action = 'other'; }],
  ['results[1].start', (_, rows) => { rows[0].results[1].start = null; }],
  ['results[1].value', (_, rows) => { rows[0].results[1].value = NaN; }],
  ['results[0].cost', (_, rows) => { rows[0].results[0].cost = -1; }],
  ['recovery.switch.won', data => { data.samples[0].recovery.switch.won = 1; }],
  ['recovery.bypass.won', data => { data.samples[0].recovery.bypass.won = true; }],
])('rejects malformed evidence at %s', (path, mutate) => {
  const data = withRecovery();
  mutate(data, data.samples[0].situations);
  expect(() => analyzeDecision(data)).toThrow(path);
});
