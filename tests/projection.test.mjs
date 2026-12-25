import { expect, it } from 'vitest';
import { FloatingTextLayout } from '@game-kit/plugin-pixel-stage/pure';
import { createProjectionSampler } from '../scripts/play-evidence/projection.mjs';
import { analyzeReadability } from '../scripts/play-evidence/readability.mjs';

const viewport = { width: 160, height: 100 };
const anchor = { id: 'relay', x: 80, y: 50 };
const expected = [{ id: 'hit', target: 'relay', ms: 10 }];
const tag = { id: 'pool', generation: 1, events: ['hit'], target: 'relay', freezeOnPause: true,
  x: 70, y: 40, width: 20, height: 10 };
const cursor = { event: 'hit', elapsedMs: 0, speed: 1, paused: false };
const sample = (labels = [], state = cursor) => ({ labels, targets: [anchor], blockers: [], cursor: state });
const sampler = options => createProjectionSampler({ viewport, ...options });
const done = observer => observer.stop({ complete: true });
const report = (track, events = expected) => analyzeReadability({ build: 'relay', tracks: [{
  id: 'flight', scene: 'tower', mode: 'play', outcome: { hp: 4 }, expected: events, ...track,
}] }).tracks[0];

it('separates refused placement, merge without a sampled draw, a sampling miss and a truncated observation for the same event', () => {
  const layout = new FloatingTextLayout(viewport);
  layout.reserve(80, 100, 160, 100);
  const refused = sampler(), merged = sampler(), missed = sampler(), cut = sampler({ maxFrames: 2 });
  const tracks = [refused, merged, missed, cut];
  for (const track of tracks) track.sample(0, () => sample());
  if (!layout.place(anchor.x, anchor.y, 20, 10)) {
    refused.layout(10, { kind: 'refused', event: 'hit', reason: 'no-space' });
  }
  merged.layout(10, { kind: 'merged', event: 'hit', label: tag.id, generation: 1 });
  for (const track of tracks) track.sample(20, () => sample());
  const [a, b, c, d] = tracks.map(track => report(done(track)));
  expect(a.events[0]).toMatchObject({ status: 'refused', reason: 'no-space', firstMs: null });
  expect(a.layout).toEqual([{ ms: 10, event: 'hit', kind: 'refused', reason: 'no-space' }]);
  expect(a.summary).toMatchObject({ expected: 1, refused: 1, missed: 0, sampled: 0 });
  expect(b.events[0]).toMatchObject({ status: 'merged', mergedFrames: 0, firstMs: null });
  expect(b.summary).toMatchObject({ merged: 1, mergedLabels: 0, missed: 0, sampled: 0 });
  expect(c.events[0]).toMatchObject({ status: 'missed', reason: null });
  expect(d.events[0]).toMatchObject({ status: 'uncovered', reason: 'truncated' });
  expect(d).toMatchObject({ complete: false, interruption: 'frame-limit' });
});

it('keeps decisions between samples, a later merged draw and the original event denominator independent', () => {
  const observer = sampler({ originMs: 270, intervalMs: 20, anchorMs: 351 });
  const view = { ...tag, events: ['hit', 'heal'], text: 'not evidence' };
  const state = { ...cursor, speed: 4, skipped: ['pass'] };
  observer.sample(270, () => sample());
  observer.layout(276, { kind: 'refused', event: 'hit', reason: 'no-space' });
  observer.layout(280, { kind: 'merged', event: 'hit', label: tag.id, generation: 1, private: 'not evidence' });
  for (const ms of [280, 280, 289]) observer.sample(ms, () => { throw new Error('needless projection'); });
  observer.sample(290, () => sample([view], state));
  view.events.length = 0;
  view.x = -20;
  state.skipped.length = 0;
  observer.sample(390, () => sample());
  const track = done(observer);
  expect(JSON.stringify(track)).not.toContain('not evidence');
  const result = report(track, [...expected, { id: 'heal', target: 'relay', ms: observer.time(285) }]);
  expect(result).toMatchObject({ complete: true, anchorMs: 351, sampling: { intervalMs: 20, skipped: 3, maxGapMs: 100 },
    summary: { sampled: 2, mergedLabels: 1, refused: 0, merged: 0, expected: 2, offscreen: 0 } });
  expect(result.layout).toMatchObject([{ ms: 6, kind: 'refused' }, { ms: 10, kind: 'merged', generation: 1 }]);
  expect(result.events).toMatchObject([{ status: 'sampled', mergedFrames: 1, firstMs: 20, delayMs: 10 },
    { status: 'sampled', mergedFrames: 1, delayMs: 5 }]);
  expect(result.cursors[1]).toMatchObject({ ms: 20, speed: 4, skipped: ['pass'] });
});

it('tracks only explicitly frozen instances during a stationary pause, including exit and reuse, not the menu', () => {
  const observer = sampler();
  const pause = { ...cursor, paused: true, elapsedMs: 12 };
  const menu = { ...tag, id: 'menu', freezeOnPause: false, events: ['menu'] };
  for (const [ms, labels, state] of [
    [10, [tag], cursor], [20, [tag], pause], [30, [{ ...tag, x: 73 }], pause],
    [40, [{ ...tag, generation: 2, x: 105 }], pause], [50, [], pause],
    [60, [tag], pause], [70, [], { ...pause, elapsedMs: 17 }],
    [80, [tag], pause], [90, [], { ...pause, skipped: ['hit'] }],
    [100, [tag], pause], [110, [], cursor],
  ]) {
    observer.sample(ms, () => sample([...labels, { ...menu, x: ms }], state));
  }
  const result = report(done(observer));
  expect(result.risks.pausedMotion).toMatchObject([{ fromMs: 20, ms: 30, label: 'pool', generation: 1, screenPx: 3 }]);
  expect(result.risks.pausedExit).toMatchObject([{ fromMs: 30, ms: 40, label: 'pool', generation: 1 },
    { fromMs: 40, ms: 50, label: 'pool', generation: 2 }]);
  expect(result.events[0].motion).toMatchObject({ pairs: 2, maxScreen: { screenPx: 3, generation: 1 } });
  expect(result.motion.maxScreen).toMatchObject({ label: 'menu', screenPx: 10 });
  expect(result).not.toHaveProperty('anchorMs');
});

it('stops collecting on interruption, never upgrading an incomplete segment even with known decisions', () => {
  const observer = sampler({ maxDecisions: 1 });
  observer.sample(0, () => sample());
  observer.sample(10, () => sample());
  observer.layout(10, { kind: 'refused', event: 'hit', reason: 'no-space' });
  observer.sample(15, () => { throw new Error('read after cutoff'); });
  observer.layout(20, { kind: 'merged', event: 'hit', label: 'pool', generation: 2 });
  const result = report(done(observer));
  expect(result).toMatchObject({ interruption: 'decision-limit', complete: false,
    summary: { frames: 2, uncovered: 1, refused: 0 }, layout: [{ ms: 10, kind: 'refused' }] });
  const interrupted = sampler();
  interrupted.sample(5, () => sample());
  interrupted.stop();
  expect(done(interrupted)).toMatchObject({ complete: false, interruption: 'stopped' });
  expect(done(sampler())).toMatchObject({ complete: false, interruption: 'no-frames' });
});

it('does not silently invent timestamps, hide a failed reader or leave it active', () => {
  expect(() => sampler({ anchorMs: null })).toThrow('anchorMs');
  expect(() => sampler({ intervalMs: -1 })).toThrow('intervalMs');
  expect(() => sampler({ maxFrames: 0 })).toThrow('maxFrames');
  expect(() => sampler({ maxDecisions: Infinity })).toThrow('maxDecisions');
  const observer = sampler();
  observer.sample(20, () => sample());
  observer.layout(10, { kind: 'refused', event: 'hit', reason: 'no-space' });
  expect(done(observer)).toMatchObject({ complete: false, interruption: 'invalid-clock', layout: [] });
  const failure = sampler();
  expect(() => failure.sample(0, () => { throw new Error('missing source'); })).toThrow('missing source');
  failure.sample(10, () => sample([tag]));
  expect(done(failure)).toMatchObject({ complete: false, interruption: 'projection-error', frames: [] });
});

it.each([
  [{ anchorMs: -1 }, /anchorMs/],
  [{ complete: true, interruption: 'visibility-changed' }, /complete/],
  [{ sampling: { intervalMs: 1, skipped: -1 } }, /sampling.skipped/],
  [{ frames: [{ ms: 0, ...sample([{ ...tag, generation: undefined }]) }] }, /labels\[0\].generation/],
  [{ frames: [{ ms: 0, ...sample([], { ...cursor, speed: 0 }) }] }, /cursor.speed/],
  [{ frames: [{ ms: 0, ...sample([], { ...cursor, skipped: 'hit' }) }] }, /cursor.skipped/],
  [{ layout: [{ event: 'hit', ms: 10, kind: 'refused' }] }, /layout\[0\].reason/],
  [{ layout: [{ event: 'hit', ms: 10, kind: 'merged', label: 'pool', generation: -1 }] }, /layout\[0\].generation/],
])('rejects malformed projection facts with a field path %#', (changes, reason) => {
  const observer = sampler();
  observer.sample(0, () => sample());
  expect(() => report({ ...done(observer), ...changes })).toThrow(reason);
});
