import { mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { audioStatus, checkPair, readRun, saveJson, sealRun } from '../scripts/play-evidence/evidence.mjs';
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
