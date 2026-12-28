import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { analyzeFunLab } from '../scripts/play-evidence/fun-lab.mjs';
import { collectFunLab } from '../scripts/play-evidence/fun-runner.mjs';
import { diagnosticHandoff, handoffMarkdown } from '../scripts/play-evidence/handoff.mjs';
import { measurementWriter } from '../scripts/play-evidence/measurements.mjs';

const head = { build: 'lab-v1', target: 'shatter', clock: 'simulation', windowMs: 10, minDefeats: 2 };
const conditions = { start: 'common', enemy: 'wall', seed: 7, action: 'hold', loadout: ['split', 'arc'] };
const event = (id, ms, role, parent, detail) => ({ id, ms, kind: role, role, parent, ...detail });
const defeat = (id, ms, parent) => event(id, ms, 'defeat', parent, { entity: id });
const chance = [event('ready', 0, 'ready'), event('chance', 1, 'chance')];
const fired = [...chance, event('trigger', 2, 'trigger', 'chance')];
const landed = [...fired, event('hit', 5, 'impact', 'trigger')];
const trial = (id, events, fields) => ({ id, events, source: 'normal', cohort: 'A', complete: true, reached: true, durationMs: 40, ...fields });
const probe = (id, events, fields) => trial(id, events, { source: 'probe', conditions: { ...conditions, ...fields } });

it('counts entries, opportunities and distinct realized roots without mixing probes, quits or ambient impacts', () => {
  const rows = [trial('lost', [], { reached: false, reason: 'earlier defeat' }), trial('quit', landed, { complete: false, reason: 'cut' }),
    trial('empty', []), trial('no-window', chance.slice(0, 1)),
    trial('busy', [...fired, event('second', 2, 'trigger', 'chance'), event('missed', 3, 'chance'),
      event('other', 3, 'impact'), event('dry', 4, 'chance'), event('empty-shot', 4, 'trigger', 'dry'),
      event('branch', 6, 'step', 'second'), event('hit', 7, 'impact', 'branch'), defeat('x', 7, 'hit'), defeat('y', 8, 'hit')]),
    probe('setup', landed)];
  const report = analyzeFunLab({ ...head, runs: rows });
  expect(report.cohorts).toMatchObject([
    { source: 'normal', started: 5, completed: 4, interrupted: 1, reached: 3, formed: 2, withChance: 1, withTrigger: 1,
      withPayoff: 1, chances: 3, used: 2, paid: 1, withAttributedBurst: 1,
      examples: { unreached: 'lost', unused: 'busy', noImpact: 'busy', notFormed: 'empty', interrupted: 'quit' } },
    { source: 'probe', started: 1, paid: 1, withBurst: 0 },
  ]);
  expect(report.runs[4].payoff).toMatchObject({ firstPayoff: { id: 'hit', trigger: 'second', delayMs: 6 },
    unused: { ms: 3 }, ineffective: { ms: 4 }, longestGap: { fromMs: 7, toMs: 40 } });
});

it('keeps undeclared opportunities neutral even when legacy data counted every carrier', () => {
  const carriers = Array.from({ length: 50 }, (_, i) => event(`body-${i}`, 0, 'chance'));
  const report = analyzeFunLab({ ...head, runs: [trial('survived', [chance[0], ...carriers], { won: true })] });
  expect(report).toMatchObject({ control: 'unknown', readyPredicate: null, opportunityUnit: null,
    cohorts: [{ chances: 50, actionable: 0, actionableUnused: 0, untriggered: 50, examples: { wonWithoutTrigger: 'survived' } }] });
  expect(report.findings.map(row => row.next).join('')).not.toMatch(/输入|没发现|放弃|错过/);
});

const automatic = { ...head, control: 'automatic', readyPredicate: 'armed', opportunityUnit: 'death' };

it('distinguishes at-risk carriers, actual automatic conditions, refused requests and ineffective triggers', () => {
  const carriers = Array.from({ length: 50 }, (_, i) => event(`body-${i}`, 0, 'risk'));
  const report = analyzeFunLab({ ...automatic, runs: [trial('survived', [chance[0], ...carriers], { won: true }),
    trial('automatic', [...chance, event('full', 2, 'blocked', 'chance', { reason: 'capacity' }),
      event('death', 3, 'chance'), event('fire', 4, 'trigger', 'death'), event('unexplained', 5, 'chance')])] });
  expect(report.runs[0].payoff).toMatchObject({ risk: 50, chances: 0, unused: null });
  expect(report.runs[1].payoff).toMatchObject({ chances: 3, blocked: 1, untriggered: 1, noImpact: 1,
    firstBlocked: { id: 'full', chance: 'chance', reason: 'capacity', ms: 2 }, unused: { id: 'unexplained' }, ineffective: { id: 'death' } });
  expect(report.cohorts[0]).toMatchObject({ risk: 50, chances: 3, actionable: 0, actionableUnused: 0, untriggered: 1,
    blocked: 1, noImpact: 1, examples: { noChance: 'survived', blocked: 'automatic', noImpact: 'automatic' } });
  expect(report.findings.map(row => row.next).join('')).not.toMatch(/输入|没发现|放弃|错过/);
});

it('suggests input review only for confirmed player windows with neither refusal nor trigger', () => {
  const window = id => event(id, 2, 'chance', undefined, { actionable: true });
  const report = analyzeFunLab({ ...head, readyPredicate: 'equipped', opportunityUnit: 'cast', control: 'player', runs: [
    trial('uncertain', chance), trial('confirmed', [chance[0], window('open')]),
    trial('blocked', [chance[0], window('limited'), event('refused', 2, 'blocked', 'limited')]),
    trial('missed', [chance[0], window('aim'), event('cast', 3, 'trigger', 'aim')]),
  ] });
  expect(report.cohorts[0]).toMatchObject({ chances: 4, actionable: 3, actionableUnused: 1, blocked: 1, noImpact: 1, untriggered: 2,
    examples: { unused: 'uncertain', actionableUnused: 'confirmed', noImpact: 'missed', blocked: 'blocked' } });
  expect(report.findings.filter(row => row.next.includes('输入'))).toMatchObject([{ id: 'actionableUnused', run: 'confirmed' }]);
  expect(report.runs[1].payoff.firstActionableUnused).toEqual({ id: 'open', ms: 2 });
  expect(report.runs[2].payoff.unused).toBeNull();
});

it('rejects mixed target semantics and contradictory cause chains', () => {
  const refused = event('blocked', 1, 'blocked', 'chance');
  for (const events of [[...chance, refused, fired[2]], [...fired, event('late', 3, 'blocked', 'chance')],
    [...chance, refused, event('fake', 3, 'impact', 'blocked')], [...chance, event('x', 2, 'chance', undefined, { control: 'player' })],
    [chance[0], { ...chance[1], actionable: true }]]) {
    expect(() => analyzeFunLab({ ...automatic, runs: [trial('mixed', events)] })).toThrow(/events/);
  }
  expect(() => analyzeFunLab({ ...automatic, runs: [trial('mixed', [], { control: 'player' })] })).toThrow(/control/);
  expect(() => analyzeFunLab({ ...automatic, readyPredicate: '', runs: [] })).toThrow(/readyPredicate/);
});

it('does not infer a failed build or missing branch experiment from footage alone', () => {
  const runs = [trial('only', [], { stages: [{ endMs: 1 }, { endMs: 2 }, { endMs: 3 }] })];
  for (const setup of [{ clock: 'presentation' }, { footageOnly: true }]) {
    const report = analyzeFunLab({ ...head, ...setup, runs });
    expect(report.footageOnly).toBe(true);
    expect(report.cohorts[0].examples).toEqual({ visualGap: 'only' });
    expect(report.findings.map(row => row.id)).toEqual(['visualGap', 'framesMissing']);
  }
});

it('retains witnesses for opposing outcomes and distinguishes zero objective change from an unmeasured change', () => {
  const branch = (id, won, value) => ({ ...probe(id, landed, { action: id }), won, value });
  const runs = [branch('base', true, 2), branch('unknown', true, null), branch('zero', true, 2), branch('loss', false, 2)];
  const pairs = runs.slice(1).map(row => ({ kind: 'contribution', before: 'base', after: row.id }));
  const report = analyzeFunLab({ ...head, runs, pairs, objective: { metric: 'gold', direction: 'max' } });
  expect(report.representativeIds.toSorted()).toEqual(['base', 'loss', 'unknown', 'zero']);
  expect(report.cohorts[0].examples.lostWithPayoff).toBe('loss');
  expect(report.findings.filter(row => row.id.startsWith('contribution.')).map(row => row.run)).toEqual(['unknown', 'zero', 'loss']);
  const presentation = analyzeFunLab({ ...head, clock: 'presentation', runs: runs.map(row => ({ ...row, events: [], value: null })), pairs });
  expect(presentation.contribution.pairs.at(-1).outcome).toBe('regression');
});

it('separates unrelated clears, respects exact window endpoints and keeps a genuine simultaneous peak', () => {
  const events = [defeat('previous', 0), ...fired, defeat('first', 4, 'trigger'), defeat('ambient', 5), defeat('second', 14, 'trigger')];
  const report = analyzeFunLab({ ...head, runs: [trial('off-by-one', events),
    trial('cluster', [...events, defeat('third', 14, 'second'), defeat('fourth', 23, 'trigger')])] });
  expect(report.runs[0].domination).toMatchObject({ afterReady: { firstMs: 5, peak: { count: 2, first: 'first' } },
    attributed: { firstMs: null, peak: { count: 1 } } });
  expect(report.runs[1].domination.attributed).toEqual({ firstMs: 14, peak: { count: 3, fromMs: 14, toMs: 23, first: 'second', last: 'fourth' } });
  expect(report.cohorts[0].examples).toMatchObject({ burst: 'cluster', unattributedBurst: 'off-by-one' });
});

it('does not count same-moment chances as post-payoff opportunities', () => {
  const events = [event('ready', 0, 'ready'), event('first', 1, 'chance'), event('trigger', 2, 'trigger', 'first'),
    event('pay', 3, 'impact', 'trigger'), event('same-moment', 3, 'chance', undefined, { actionable: true }),
    event('later', 4, 'chance', undefined, { actionable: true }), event('later-trigger', 5, 'trigger', 'later'),
    event('later-pay', 6, 'impact', 'later-trigger')];
  const report = analyzeFunLab({ ...head, control: 'player', readyPredicate: 'armed', opportunityUnit: 'cast', runs: [trial('after-payoff', events)] });
  expect(report.runs[0].payoff).toMatchObject({
    firstPayoff: { id: 'pay', ms: 3 },
    postPayoff: { opportunities: 1, used: 1, paid: 1, actionable: 1, actionableUnused: 0, first: { id: 'later', ms: 4 } },
  });
  expect(report.cohorts[0]).toMatchObject({ withPostPayoffOpportunity: 1, postPayoffOpportunities: 1 });
});

it('does not promote damage, IDs, jitter or frequency to new behavior, but tracks a changed carrier earlier in the chain', () => {
  const altered = [...fired, event('new', 6, 'impact', 'trigger', { damage: 999 }), event('again', 9, 'impact', 'trigger')];
  const other = altered.map(e => e.role === 'trigger' ? { ...e, carrier: 'bounce' } : e);
  const report = analyzeFunLab({ ...head, runs: [probe('old', landed, { loadout: [] }), probe('new', altered),
    probe('swapped', other, { loadout: ['arc', 'split'] })], pairs: [
      { kind: 'growth', before: 'old', after: 'new' }, { kind: 'combo', before: 'new', after: 'swapped' },
    ] });
  expect(report.growth.pairs[0]).toMatchObject({ behavior: 'same', delta: { impacts: 1 }, outcome: 'unknown', gain: null });
  expect(report.combo.pairs[0]).toMatchObject({ control: 'reorder', behavior: 'changed', gained: { count: 1 }, lost: { count: 1 } });
  expect(report.combo.pairs[0].gained.example.chain).toContain('trigger (carrier=bounce)');
});

it('rejects a second changing variable, unknown references and self-comparisons rather than claiming a reversal', () => {
  const before = { ...probe('A', fired), won: false };
  const pair = { kind: 'contribution', before: 'A', after: 'B' };
  for (const fields of [{ enemy: 'other' }, { seed: 99 }, { start: 'other' }, { loadout: ['arc'] }, { budget: 2 }, { action: 'hold' }]) {
    const after = { ...probe('B', landed, { action: 'send', ...fields }), won: true };
    const rows = analyzeFunLab({ ...head, runs: [before, after], pairs: [pair] }).contribution;
    expect(rows).toMatchObject({ comparable: 0, incomparable: 1 });
    expect(rows.pairs[0].outcome).toBeUndefined();
  }
  for (const after of ['A', 'missing']) {
    expect(() => analyzeFunLab({ ...head, runs: [before], pairs: [{ ...pair, after }] })).toThrow(/引用/);
  }
  expect(() => analyzeFunLab({ ...head, runs: [{ ...before, build: 'other' }] })).toThrow(/版本/);
});

it('keeps regressions and real directed costs even when the changed action creates an effect', () => {
  const runs = [{ ...probe('hold', fired), value: 2, won: true }, { ...probe('launch', landed, { action: 'launch' }), value: 5, won: false }];
  const report = analyzeFunLab({ ...head, objective: { metric: 'lost', direction: 'min' }, runs,
    pairs: [{ kind: 'contribution', before: 'hold', after: 'launch' }] });
  expect(report.contribution.pairs[0]).toMatchObject({ outcome: 'regression', gain: -3, delta: { paid: 1 } });
  expect(report.findings.some(row => row.id === 'normalMissing')).toBe(true);
});

it('tries adjacent swaps and single deletions of repeated parts exactly once, and checks actual observed setup', async () => {
  const plan = { ...head, probes: [{ id: 'burst', cohort: 'A', start: 'east', enemy: 'wall', seed: 7,
    opening: ['a', 'b'], built: ['a', 'a', 'b'], actions: ['steady', 'late'] }] };
  const calls = [];
  const input = await collectFunLab(plan, actual => {
    calls.push(`${actual.loadout.join('')}:${actual.action}`);
    return { conditions: actual, events: [], complete: true, reached: true, durationMs: 1 };
  });
  expect(calls.sort()).toEqual(['aa:steady', 'aab:late', 'aab:steady', 'ab:steady', 'aba:steady']);
  expect(analyzeFunLab(input).combo.pairs.map(row => row.control).sort()).toEqual(['remove-one', 'remove-one', 'reorder']);
  await expect(collectFunLab(plan, actual => ({ conditions: { ...actual, seed: 8 } }))).rejects.toThrow(/seed/);
});

it('replays the second action on the opening too and distinguishes a cost-adjusted reversal from a missing cell', async () => {
  const input = await collectFunLab({ ...head, objective: { metric: 'loss', direction: 'min' }, probes: [{ id: 't', cohort: 'lab',
    start: 'gate', enemy: 'same', seed: 4, opening: [], built: ['pump'], actions: ['keep', 'shift'], transformation: { costWeight: 2 } }] }, actual => {
    const shift = actual.action === 'shift';
    return { conditions: { ...actual, budget: 1 }, cost: Number(shift), value: !shift ? 6 : actual.loadout.length ? 2 : 5,
      events: [], complete: true, reached: true, durationMs: 3 };
  });
  const report = analyzeFunLab(input);
  expect(report.transformations[0].cases[0]).toMatchObject({ code: 'old_action_value_reversed', detail: { beforeValue: -1, afterValue: 2 } });
  input.runs[0].cost = 3;
  expect(analyzeFunLab(input).transformations[0].cases[0].status).toBe('uncovered');
});
it('separates changed pixels from changed actions, and drops the visual comparison for a changed camera', () => {
  const shot = (name, view, digit) => ({ name, view, sha256: digit.repeat(64), rgb: digit.repeat(864) });
  const stages = [{ endMs: 10, shot: shot('a', 'fixed', '0') }, { endMs: 20, shot: shot('b', 'fixed', 'f') },
    { endMs: 40, shot: shot('c', 'zoom', '0') }];
  const events = [event('a', 10, 'impact'), event('b', 11, 'impact'), event('c', 25, 'impact', undefined, { zone: 'flank' })];
  const report = analyzeFunLab({ ...head, runs: [trial('map', events, { stages })] });
  const [ab, bc] = report.runs[0].evolution.transitions;
  expect(ab).toMatchObject({ gained: { count: 0 }, lost: { count: 0 }, visual: { meanRgbDelta: 255 } });
  expect(bc).toMatchObject({ gained: { example: { zone: 'flank' } }, visual: { status: 'incomparable' } });
  expect(report.cohorts[0]).toMatchObject({ visual: 0, staged: 1 });
});

it('rejects doubled kills, missing causes, malformed windows, reversed clocks and fake video anchors', () => {
  for (const events of [[...fired, defeat('u', 5), { ...defeat('v', 6), entity: 'u' }], [...chance, ...chance],
    [event('x', 1, 'trigger', 'missing')], [...chance, event('late', 0, 'step')], [event('x', 41, 'impact')]]) {
    expect(() => analyzeFunLab({ ...head, runs: [trial('bad', events)] })).toThrow(/events/);
  }
  expect(() => analyzeFunLab({ ...head, windowMs: 0, runs: [] })).toThrow(/windowMs/);
  expect(() => analyzeFunLab({ ...head, runs: [trial('bad', landed, { anchorMs: 100 })] })).toThrow(/anchorMs/);
});

it('anchors only sealed presentation observations and does not leak opaque inputs into the brief', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fun-lab-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const writer = measurementWriter(dir, 'reef', 'local', 2);
  const file = writer.measure('fun-lab', { ...head, clock: 'presentation', target: '<b>unsafe</b>',
    runs: [trial('shot', landed, { anchorMs: 20, save: 'private sentinel' })] }, 2);
  const capture = { durationMs: 60, checksums: { 'timeline.json': 'timeline' }, measurements: writer.receipts };
  const brief = () => diagnosticHandoff({ 'fun-lab': [file] }, { pair: { captures: [capture, {}] }, project: 'local', game: 'reef' });
  const original = brief();
  expect(original.diagnostics[0].examples[0].payoff.firstPayoff.recordingMs).toBe(25);
  expect(JSON.stringify(original)).not.toContain('private sentinel');
  expect(handoffMarkdown(original)).not.toContain('<b>');
  capture.durationMs--;
  expect(brief().diagnostics[0].examples[0].payoff.firstPayoff.recordingMs).toBeNull();
  writeFileSync(file, readFileSync(file, 'utf8') + ' ');
  expect(brief().diagnostics[0].association.status).toBe('mismatch');
});
