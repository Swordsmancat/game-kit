import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { audioStatus, checkIntent, checkPair, readRun, saveJson, sealRun } from '../scripts/play-evidence/evidence.mjs';
import { diagnose } from '../scripts/play-evidence/comparison.mjs';
import { entryPage } from '../scripts/play-evidence/project.mjs';
import { indexWebm } from '../scripts/play-evidence/webm.mjs';
import { recordingOptions } from '../scripts/play-evidence/script.mjs';

function load(data, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'play-script-'));
  const auto = join(dir, 'actions.json');
  try {
    saveJson(auto, data);
    return recordingOptions({ auto, ...options });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

it('restores viewport coordinates and touch capabilities when repeating a saved timeline', () => {
  const device = { viewport: { width: 390, height: 844 }, devicePixelRatio: 2, touchEmulated: true };
  const script = [{ waitMs: 60, move: { x: 310, y: 800 } }, { waitMs: 40, press: 'Escape' }];
  expect(load({ device, script }).pageOptions).toEqual({ viewport: device.viewport, deviceScaleFactor: 2, hasTouch: true });
  expect(() => load({ device, script }, { viewport: '844x390' })).toThrow(/#1.*视口/);
  expect(load({ script }, { viewport: '500x900' }).script).toEqual(script);
});

it.each([
  [[{ waitMs: 1, press: 'x', offsetMs: -2 }], /#1.*offsetMs/],
  [[{ waitMs: 1, press: 'x', when: { testId: 'hud', timeoutMs: 60000 } }], /#1.*60 秒/],
  [[{ waitMs: 0, press: 'x', when: { testId: 'hud' } }], /#1.*timeoutMs/],
  [[{ waitMs: 0, mouseDown: 'left' }, { waitMs: 0, mouseUp: 'right' }], /#2.*mouseUp/],
  [[{ waitMs: 0, blur: true }, { waitMs: 1, press: 'a' }], /#2.*focus/],
  [[{ waitMs: 0, touchStart: [{ id: 1, x: 4, y: 4 }, { id: 1, x: 8, y: 8 }] }], /#1.*触点/],
  [[{ waitMs: 0, touchStart: [{ id: 0, x: 4, y: 4 }] }, { waitMs: 0, touchCancel: true },
    { waitMs: 0, touchMove: [{ id: 0, x: 6, y: 4 }] }], /#3.*触点/],
])('rejects invalid timing or input transitions before capture %j', (steps, reason) => {
  expect(() => load(steps)).toThrow(reason);
});

const start = {
  gameVersion: '1', contentVersion: 'map-1', sceneId: 'opening', seed: 101, origin: 'gameplay', configHash: 'base',
  initialState: { turn: 1 }, steps: [{ input: { kind: 'choose', side: 'left' } }], checkpoints: [],
};
const a = { game: 'outpost', start };
const b = { game: a.game, start: { ...start, origin: 'replay' } };

it.each([
  [{ gameVersion: '2' }, 'VERSION_MISMATCH'], [{ contentVersion: 'map-2' }, 'VERSION_MISMATCH'],
  [{ seed: 102 }, 'START_MISMATCH'], [{ initialState: { turn: 2 } }, 'START_MISMATCH'],
  [{ steps: [{ input: { kind: 'choose', side: 'right' } }] }, 'START_MISMATCH'],
  [{ configHash: 'tuned' }, 'START_MISMATCH'], [{ origin: 'synthetic' }, 'START_MISMATCH'],
])('rejects incomparable starts %j', (changed, code) => {
  checkPair(a, b);
  expect(() => checkPair(a, { ...b, start: { ...b.start, ...changed } })).toThrow(code);
});

it.each(['theme.ts', 'style.css', 'text.woff2', 'atlas.json', 'sprites.png'])(
  'detects a changed browser response for %s without relying on a version bump or source edit', file => {
    const path = `games/outpost/${file}`;
    const withResponse = value => ({ ...a, delivery: { kind: 'vite-dev', unresolved: 0,
      resources: [{ path, sourceSha256: 'a'.repeat(64), responses: [value.repeat(64)] }] } });
    expect(checkPair(withResponse('b'), withResponse('c'))).toMatchObject({ status: 'changed', recorded: 'changed', changed: [path] });
  });

it('keeps missing, partial and differently scoped resource sets unverified and rejects unsafe identities', () => {
  const file = { path: 'games/outpost/a.png', sourceSha256: 'a'.repeat(64), responses: ['b'.repeat(64)] };
  const delivery = { kind: 'vite-dev', unresolved: 0, resources: [file] };
  const run = { ...a, delivery };
  expect(checkPair(a, run).status).toBe('unverified');
  expect(checkPair(run, { ...a, delivery: { ...delivery, resources: [] } }).recorded).toBe('unverified');
  const partial = { ...a, delivery: { ...delivery, unresolved: 1 } };
  expect(checkPair(partial, partial).recorded).toBe('unverified');
  for (const path of ['../external.css', '/external.css', 'games/outpost/.env', 'config.key', 'ui.css?token=test']) {
    expect(() => checkPair(run, { ...a, delivery: { ...delivery, resources: [{ ...file, path }] } })).toThrow(/无效的实机资源/);
  }
  expect(() => checkPair(run, { ...a, delivery: { ...delivery, kind: 'release' } })).toThrow(/无效的实机资源/);
});

it('separates disk changes, transformed bytes, one-sided loads and missing sources', () => {
  const file = (path, disk, body) => ({ path, sourceSha256: disk.repeat(64), responses: [body.repeat(64)] });
  const sample = (...resources) => ({ ...a, delivery: { kind: 'vite-dev', unresolved: 0, resources } });
  const result = checkPair(sample(file('a.css','a','b'), file('b.js','a','a'), file('c.png','b','b')),
    sample(file('a.css','a','c'), file('b.js','b','a'), file('d.png','b','b')));
  expect(result).toMatchObject({ recorded: 'changed', sourceChanged: ['b.js'], responseChanged: ['a.css'], onlyA: ['c.png'], onlyB: ['d.png'] });
  expect(result.current[0].missing).toContain('c.png');
});

it('keeps physical receipts independent of committed actions and arrival cost', () => {
  const script = [{ click: 'preview' }, { click: 'confirm' }];
  const inputs = [{ step: 1, type: 'click', target: 'preview' }, { step: 2, type: 'click', target: 'confirm' }];
  const run = { start, replay: { steps: [...start.steps, { input: { kind: 'pay', item: 'a' } }, { input: { kind: 'arrive' } }],
    checkpoints: [{ stepIndex: 3, value: { coins: 3, stop: 'port' } }] },
    timeline: { script, inputs, expect: { actions: [{ kind: 'pay', item: 'a' }, 'arrive'], final: { coins: 3, stop: 'port' } } } };
  expect(checkIntent(run)).toMatchObject({ missingInputs: [], outcome: 'matched' });
  expect(checkIntent({ ...run, timeline: { ...run.timeline, inputs: inputs.slice(1) } }).missingInputs).toEqual([1]);
  const other = { ...run, replay: { steps: [...start.steps, { input: { kind: 'skip' } }],
    checkpoints: [{ stepIndex: 2, value: { coins: 5, stop: 'port' } }] } };
  expect(checkIntent(other)).toMatchObject({ missingInputs: [], firstWrongAction: 2, wrongFields: ['coins'], outcome: 'mismatch' });
  expect(diagnose(run, other)).toMatchObject({ inputs: { same: true }, actions: { common: 1, first: 2 }, checkpoints: { firstSteps: [3, 2] } });
});

function presentationRun(settings, middle = settings, endSettings = settings) {
  return { ...a, replay: start, timeline: {
    capture: { toolSha256: 'tool', scene: 'opening', settings }, endSettings, device: { channel: 'edge' }, durationMs: 210,
    timing: { settingsSource: 'bridge.snapshot', startSettingsMs: 0, endSettingsMs: 200 },
    script: [{ click: 'speed-4x' }, { mark: 'arrival' }], inputs: [{ type: 'click', target: 'speed-4x' }],
    schedule: [{}, { matchedMs: 100, settings: middle }],
  } };
}

it('treats blank, one-sided and missing snapshots as unknown even with a speed click and declared scene', () => {
  const absent = presentationRun({});
  const recorded = presentationRun({ speed: 1 });
  expect(diagnose(absent, absent).sameSetup).toBe(true);
  const missing = diagnose(absent, absent, ['speed']);
  expect(missing.sameSetup).toBe(false);
  expect(missing.conditions.every(c => c.status === 'unknown')).toBe(true);
  const oneSide = diagnose(recorded, absent, ['speed']);
  expect(oneSide.sameSetup).toBe(false);
  expect(oneSide.conditions).toContainEqual(expect.objectContaining({ field: 'speed', status: 'unknown', scope: ['marked', 'none'] }));
  for (const middle of [{}, { speed: ' ' }, { speed: { value: 1 } }]) {
    const incomplete = presentationRun({ speed: 1 }, middle);
    const report = diagnose(recorded, incomplete, ['speed']);
    expect(report.sameSetup).toBe(false);
    expect(report.conditions.find(c => c.field === 'speed')).toMatchObject({ status: 'unknown', scope: ['marked', 'endpoints'] });
  }
  expect(() => diagnose(recorded, recorded, [''])).toThrow(/--require/);
  expect(() => diagnose(recorded, recorded, ['save'])).toThrow(/--require/);
});

it('compares actual values at named marks on separate clocks and distinguishes temporary speed from a preset', () => {
  const normal = presentationRun({ speed: 1 });
  const temporary = presentationRun({ speed: 1 }, { speed: 4 });
  temporary.timeline.schedule[1].matchedMs = 130;
  const report = diagnose(normal, temporary, ['speed']);
  expect(report.sameSetup).toBe(false);
  expect(report.conditions.find(c => c.field === 'speed')).toMatchObject({ required: true, status: 'different', changed: [false, true],
    observations: [{ point: 'start', ms: [0, 0], values: [1, 1] }, { point: 'mark', name: 'arrival', ms: [100, 130], values: [1, 4] },
      { point: 'end', ms: [200, 200], values: [1, 1] }] });
  expect(diagnose(normal, temporary).sameSetup).toBe(false);
  const preset = presentationRun({ speed: 4 });
  expect(diagnose(preset, temporary, ['speed']).sameSetup).toBe(false);
  const same = diagnose(temporary, temporary, ['speed']);
  expect(same.sameSetup).toBe(true);
  expect(same.conditions.find(c => c.field === 'speed')).toMatchObject({ status: 'same', changed: [true, true] });
  expect(same.conditions.find(c => c.field === 'camera')).toMatchObject({ status: 'unknown', required: false });
});

it('does not upgrade old endpoint values, fallback locales or unaligned nodes to a controlled comparison', () => {
  const current = presentationRun({ speed: 1, language: 'zh' });
  const legacy = presentationRun({ speed: 1, language: 'zh' }, {});
  delete legacy.timeline.timing;
  expect(diagnose(legacy, legacy).sameSetup).toBe(true);
  const old = diagnose(legacy, legacy, ['speed']);
  expect(old.sameSetup).toBe(false);
  expect(old.conditions.find(c => c.field === 'speed')).toMatchObject({ scope: ['endpoints', 'endpoints'], status: 'unknown' });
  expect(old.conditions.find(c => c.field === 'language')).toMatchObject({ scope: ['none', 'none'], status: 'unknown' });
  expect(diagnose(current, current, ['language']).sameSetup).toBe(true);
  const other = presentationRun({ speed: 1, language: 'zh' });
  other.timeline.script[1].mark = 'departure';
  expect(diagnose(current, other, ['speed']).sameSetup).toBe(false);
  other.timeline.script = [];
  expect(diagnose(other, other, ['speed']).sameSetup).toBe(false);
});

it('reports a deliberate reduced-motion difference while enforcing tool, runtime and scene identity', () => {
  const full = presentationRun({ reducedMotion: false });
  const reduced = presentationRun({ reducedMotion: true });
  expect(checkPair(full, reduced).status).toBe('unverified');
  const report = diagnose(full, reduced, ['reducedMotion']);
  expect(report.sameSetup).toBe(false);
  expect(report.conditions.find(c => c.field === 'reducedMotion')).toMatchObject({ status: 'different', scope: ['marked', 'marked'] });
  for (const key of ['toolSha256', 'apiSha256', 'sdkVersion', 'scene', 'bridge']) {
    const changed = presentationRun({ reducedMotion: false });
    changed.timeline.capture[key] = 'other';
    expect(() => checkPair(full, changed)).toThrow(/CAPTURE_MISMATCH/);
  }
});

it.each(['../trial.html', '/trial.html', 'https://example.org/test.html', 'a%2ftrial.html', 'trial.html?token=unsafe'])('rejects non-local trial entry %s', page => {
  expect(() => entryPage(import.meta.dirname, page)).toThrow(/相对 HTML/);
});

// EBML index fixture with a single video track, two irregularly spaced blocks,
// a cluster base of 100 and a negative relative timestamp. No audio packets.
const video = Buffer.from('18538067a3' + '1654ae6b88ae86d78101838101' +
  '1f43b67591e78164a38581fff68000a3858100d48000', 'hex');

it('uses recorded frame times and distinguishes absent audio, silence and failed decoding', () => {
  const { frames, audioPackets } = indexWebm(video);
  expect(frames).toEqual([90, 312]);
  expect(audioStatus(audioPackets, 1)).toBe('missing');
  expect(audioStatus(5, 1e-33)).toBe('near-silent');
  expect(audioStatus(5, null)).toBe('unverified');
  expect(() => indexWebm(video.subarray(0, -1))).toThrow(/截断/);
});

it('aligns named project frames on their own clocks and rejects an altered or missing shot', () => {
  const dir = mkdtempSync(join(tmpdir(), 'evidence-shots-'));
  try {
    const frame = join(dir, 'arrival.png');
    const bytes = Buffer.from('reference-frame');
    writeFileSync(frame, bytes);
    const shot = { name: 'arrival', ms: 135, sha256: createHash('sha256').update(bytes).digest('hex') };
    saveJson(join(dir, 'start.json'), start);
    saveJson(join(dir, 'replay.json'), start);
    writeFileSync(join(dir, 'play.webm'), video);
    saveJson(join(dir, 'timeline.json'), { inputs: [], observations: [], durationMs: 350, shots: [shot] });
    const run = sealRun(dir, { format: 1, game: 'outpost', errors: [], source: 'manual' });
    const other = { ...run, timeline: { ...run.timeline, shots: [{ ...shot, ms: 223 }, { name: 'leave', ms: 280 }] } };
    expect(diagnose(run, other).aligned).toEqual([{ name: 'arrival', ms: [135, 223] }, { name: 'leave', ms: [null, 280] }]);
    writeFileSync(frame, 'different');
    expect(() => readRun(dir)).toThrow(/截图/);
    unlinkSync(frame);
    expect(() => readRun(dir)).toThrow(/arrival.png/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

it('rejects missing action timing, mislabeled automation, edited timelines and lost files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'evidence-'));
  const metadata = { format: 1, game: 'outpost', errors: [], source: 'auto' };
  const timeline = { inputs: [{ ms: 150, type: 'click' }], durationMs: 350, observations: [], script: [{ waitMs: 150, click: 'btn' }] };
  const path = join(dir, 'timeline.json');
  try {
    saveJson(join(dir, 'start.json'), start);
    saveJson(join(dir, 'replay.json'), { ...start, steps: [...start.steps, { input: { kind: 'buy' } }] });
    writeFileSync(join(dir, 'play.webm'), video);
    saveJson(path, timeline);
    expect(() => sealRun(dir, metadata)).toThrow(/未覆盖/);
    expect(() => sealRun(dir, { ...metadata, source: 'manual' })).toThrow(/来源/);
    writeFileSync(path, JSON.stringify({ ...timeline, observations: [{ ms: 165, throughStep: 2 }] }));
    expect(sealRun(dir, metadata).audio).toBe('missing');
    writeFileSync(path, JSON.stringify(timeline));
    expect(() => readRun(dir)).toThrow(/timeline.json/);
    unlinkSync(join(dir, 'start.json'));
    expect(() => readRun(dir)).toThrow(/start.json/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
