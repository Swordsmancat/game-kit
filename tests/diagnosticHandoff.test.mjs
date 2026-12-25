import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { diagnosticHandoff, handoffMarkdown } from '../scripts/play-evidence/handoff.mjs';
import { measurementWriter } from '../scripts/play-evidence/measurements.mjs';

function folder() {
  const dir = mkdtempSync(join(tmpdir(), 'diagnostics-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function trace() {
  const expected = [{ id: 'alarm', target: 'pump', ms: 10 }];
  const label = { id: 'icon', target: 'pump', events: ['alarm'], x: 5, y: 5, width: 10, height: 10 };
  const frame = (ms, labels) => ({ ms, targets: [{ id: 'pump', x: 10, y: 10 }], labels, blockers: [] });
  const track = { id: 'fast', mode: '4x', complete: true, scene: 'well', anchorMs: 100,
    viewport: { width: 40, height: 80 }, outcome: { save: 'do-not-copy' }, expected, frames: [frame(0, []), frame(15, [])] };
  return { build: 'well-2', tracks: [track, { ...track, id: 'slow', mode: 'normal', frames: [frame(0, []), frame(15, [label])] }] };
}

it('locates a missed event and a sampled control on separate clocks without exporting opaque game state', () => {
  const file = join(folder(), 'trace.json');
  const input = trace();
  writeFileSync(file, JSON.stringify(input));
  const report = diagnosticHandoff({ readability: [file], intent: 'comprehension', action: 'stop',
    expect: 'alarm visible', counterexample: '<img src="bad">' });
  const item = report.diagnostics[0];
  expect(item.association.status).toBe('unbound');
  expect(item.tracks[0].examples).toContainEqual(expect.objectContaining({ type: 'missed', ms: 10, event: 'alarm',
    recordingMs: null, timeSource: 'due', visibleIn: 'slow' }));
  expect(JSON.stringify(report)).not.toContain('do-not-copy');
  const markdown = handoffMarkdown(report);
  expect(markdown).toContain('对照 slow');
  expect(markdown).not.toContain('<img');
  input.tracks[1].outcome = { save: 'different' };
  writeFileSync(file, JSON.stringify(input));
  const changed = diagnosticHandoff({ readability: [file] }).diagnostics[0];
  expect(changed.sha256).not.toBe(item.sha256);
  expect(changed.tracks[0].examples[0].visibleIn).toBeUndefined();
});

it('only places a measurement on the matching sealed driver clock, never on another run with the same name', () => {
  const dir = folder();
  const ledger = measurementWriter(dir, 'well', 'local-a', 3);
  const file = ledger.measure('readability', trace(), 3);
  const original = readFileSync(file, 'utf8');
  expect(() => ledger.measure('readability', trace(), 2)).toThrow(/代次/);
  expect(() => ledger.measure('readability', { ...trace(), game: 'other' }, 3)).toThrow(/项目/);
  expect(() => ledger.measure('readability', JSON.parse(original), 3)).toThrow(/封存/);
  const capture = { durationMs: 500, measurements: ledger.receipts, checksums: { 'timeline.json': 'timeline' } };
  const context = { game: 'well', project: 'local-a', pair: { captures: [{}, capture] } };
  const result = (options = context) => diagnosticHandoff({ readability: [file] }, options).diagnostics[0];
  const bound = result();
  expect(bound.association).toMatchObject({ status: 'recorded-input', side: 'B', generation: 3, timelineSha256: 'timeline' });
  expect(bound.tracks[0].examples[0].recordingMs).toBe(110);
  expect(result({ ...context, project: 'other' }).association.status).toBe('mismatch');
  expect(result({ ...context, pair: { captures: [capture, capture] } }).association.status).toBe('mismatch');
  expect(result({ ...context, pair: { captures: [{}, {}] } }).association.status).toBe('mismatch');
  const other = JSON.parse(original);
  other.measurement.generation++;
  writeFileSync(file, JSON.stringify(other));
  expect(result().association.status).toBe('mismatch');
  writeFileSync(file, original + ' ');
  expect(result().tracks[0].examples[0].recordingMs).toBeNull();
  expect(result().association.status).toBe('mismatch');
});

it('keeps per-cohort witnesses, switches, recovery controls and gaps without copying saves or custom metadata', () => {
  const file = join(folder(), 'trial.json');
  const start = 'sensitive-snapshot';
  const situations = ['north', 'south'].map((id, index) => ({ id, start, visible: id,
    results: ['sort', 'load'].map((action, i) => ({ action, value: 5, cost: Number(i !== index), start })) }));
  const keep = { failure: start, loss: start, aid: start, usage: start, cost: 0, action: 'sort', won: false, advanced: false };
  const recovery = { keep, switch: { ...keep, action: 'load', won: true, advanced: true },
    bypass: { ...keep, action: 'skip', won: null, advanced: true } };
  const input = { build: 'post', actions: ['sort', 'load'], budget: 1, costUnit: 'moves', feedback: start,
    objective: { metric: 'letters', direction: 'max', threshold: 5, note: start }, samples: [
      { id: 'choose', cohort: 'selected', situations, recovery },
      { id: 'lost', cohort: 'normal', situations: [], reason: 'not reached' },
      { id: 'unknown', cohort: 'normal', situations: situations.map(row => ({ ...row, visible: null })) },
    ] };
  writeFileSync(file, JSON.stringify(input));
  const report = diagnosticHandoff({ 'decision-samples': [file] });
  expect(report.diagnostics[0].cohorts).toMatchObject([
    { counts: { withVisibleCostSaving: 1 }, examples: [{ id: 'choose', commonCount: 2,
      firstSwitch: { situation: 'south', fixed: 'sort', visible: 'load' },
      recovery: { recovered: true, bypass: { won: null, advanced: true } } }] },
    { counts: { started: 2, comparable: 1, unreached: 1, visibleComparable: 0 },
      examples: [{ id: 'lost', gap: 'not reached' }, { id: 'unknown', visible: null }] },
  ]);
  expect(JSON.stringify(report)).not.toContain(start);
  expect(handoffMarkdown(report)).toContain('节省 1');
  expect(() => diagnosticHandoff({})).toThrow(/原始测量/);
  writeFileSync(file, JSON.stringify({ ...input, cohorts: [] }));
  expect(() => diagnosticHandoff({ 'decision-samples': [file] })).toThrow(/原始测量/);
});
