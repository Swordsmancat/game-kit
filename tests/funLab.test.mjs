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

it('separates unrelated clears, respects exact window endpoints and keeps a genuine simultaneous peak', () => {
  const events = [defeat('previous', 0), ...fired, defeat('first', 4, 'trigger'), defeat('ambient', 5), defeat('second', 14, 'trigger')];
  const report = analyzeFunLab({ ...head, runs: [trial('off-by-one', events),
    trial('cluster', [...events, defeat('third', 14, 'second'), defeat('fourth', 23, 'trigger')])] });
  expect(report.runs[0].domination).toMatchObject({ afterReady: { firstMs: 5, peak: { count: 2, first: 'first' } },
    attributed: { firstMs: null, peak: { count: 1 } } });
  expect(report.runs[1].domination.attributed).toEqual({ firstMs: 14, peak: { count: 3, fromMs: 14, toMs: 23, first: 'second', last: 'fourth' } });
  expect(report.cohorts[0].examples).toMatchObject({ burst: 'cluster', unattributedBurst: 'off-by-one' });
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
