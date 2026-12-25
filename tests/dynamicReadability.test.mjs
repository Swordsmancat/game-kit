import { expect, it } from 'vitest';
import { analyzeReadability } from '../scripts/play-evidence/readability.mjs';

const anchor = { id: 'unit', x: 10, y: 10 };
const damage = { id: 'hit', ms: 10, target: 'unit' };
const tag = { id: 'number', events: ['hit'], target: 'unit', x: 5, y: 5, width: 10, height: 10 };
const blocker = { id: 'menu', x: 5, y: 5, width: 5, height: 10 };
const frame = (ms, labels = [], targets = [anchor], blockers = []) => ({ ms, labels, targets, blockers });
const track = (changes = {}) => ({ id: 'a', scene: 'normal', mode: 'original', complete: true,
  viewport: { width: 100, height: 80 }, outcome: { hp: 5, turns: [1, 2] },
  expected: [damage], frames: [frame(0), frame(15, [tag])], ...changes });
const report = (...tracks) => analyzeReadability({ build: 'test', tracks });
const inspect = changes => report(track(changes)).tracks[0];

it('separates first sampled time, clipped or blocked draws and visible samples after the event', () => {
  const early = { ...tag, x: -12 };
  const hidden = { ...tag, x: -5 };
  const result = inspect({ frames: [frame(5, [early]), frame(10, [hidden], [anchor], [
    { ...blocker, x: -5, width: 7 }, { ...blocker, id: 'hud', x: 2, width: 3 },
  ]), frame(15, [tag], [anchor], [blocker, { ...blocker, id: 'overlay' }])] });
  expect(result.summary).toMatchObject({ frames: 3, labels: 3, sampled: 1, offscreen: 1, clipped: 1, blocked: 2, fullyBlocked: 1, visibleAfterDue: 1 });
  expect(result.events[0]).toMatchObject({ firstMs: 5, delayMs: -5, first: [{ label: 'number', distancePx: 17, visible: false }],
    earlyFrames: 1, frames: 3, visibleFrames: 1, firstVisibleMs: 15, visibleAfterDueFrames: 1, duplicateFrames: 0 });
  expect(result.risks.early).toEqual([{ ms: 5, event: 'hit', labels: ['number'] }]);
  expect(result.risks.clipped).toEqual([{ ms: 10, label: 'number', visible: { left: 0, top: 5, right: 5, bottom: 15 } }]);
  expect(result.risks.blocked).toEqual([{ ms: 10, label: 'number', blockers: ['menu', 'hud'], full: true, coveredRatio: 1 },
    { ms: 15, label: 'number', blockers: ['menu', 'overlay'], full: false, coveredRatio: 0.5 }]);
});

it('keeps all expected IDs in the denominator when drawing less, fully hidden or only before due', () => {
  const result = inspect({ expected: [damage, { ...damage, id: 'heal' }, { ...damage, id: 'lost' }],
    frames: [frame(0, [{ ...tag, events: ['heal'] }]), frame(12, [tag], [anchor], [{ ...blocker, width: 10 }])] });
  expect(result.summary).toMatchObject({ expected: 3, sampled: 2, missed: 1, uncovered: 0, visibleAfterDue: 0 });
  expect(result.events[0]).toMatchObject({ frames: 1, visibleFrames: 0, firstVisibleMs: null });
  expect(result.events[1]).toMatchObject({ visibleFrames: 1, visibleAfterDueFrames: 0 });
  expect(result.events[2]).toMatchObject({ status: 'missed', firstMs: null, first: [], delayMs: null });
});

it('counts a merge once per label and duplicates once per event/frame, preserving both first distances', () => {
  const crowded = inspect({ scene: 'crowded', expected: [damage, { ...damage, id: 'heal' }], frames: [frame(0), frame(15, [
    { ...tag, events: ['hit', 'heal', 'extra'] }, { ...tag, id: 'copy', x: 8, y: 9 },
    { ...tag, id: 'edge', events: [], x: 18 },
  ])] });
  expect(crowded.summary).toMatchObject({ sampled: 2, expected: 2, mergedLabels: 1, duplicateEvents: 1, unexpectedEvents: 1, overlaps: 1 });
  expect(crowded.events[0]).toMatchObject({ frames: 1, samples: 2, firstMs: 15, delayMs: 5,
    first: [{ label: 'number', distancePx: 0 }, { label: 'copy', distancePx: 5 }], mergedFrames: 1, duplicateFrames: 1 });
  expect(crowded.events[1]).toMatchObject({ samples: 1, mergedFrames: 1, duplicateFrames: 0 });
  expect(crowded.risks.overlaps).toMatchObject([{ ms: 15, labels: ['number', 'copy'], overlap: { left: 8, top: 9, right: 15, bottom: 15 } }]);
  expect(crowded.risks.unexpected).toEqual([{ ms: 15, label: 'number', event: 'extra' }]);
  expect(crowded.risks.unmappedLabels).toEqual([{ ms: 15, label: 'edge' }]);
});

it('keeps binding errors separate from geometry, including a tie, a missing point and a missing binding', () => {
  const other = { id: 'other', x: 20, y: 10 };
  const targets = [anchor, other];
  const result = inspect({ frames: [frame(10, [{ ...tag, target: 'other' }], targets),
    frame(15, [{ ...tag, x: 15 }], targets), frame(20, [{ ...tag, x: 10 }], targets),
    frame(25, [tag], [other]), frame(30, [{ ...tag, target: null }], targets)] });
  expect(result.risks.wrongTarget).toEqual([{ event: 'hit', label: 'number', ms: 10, expected: 'unit', actual: 'other' }]);
  expect(result.risks.closerTarget).toEqual([{ event: 'hit', label: 'number', ms: 15, target: 'unit', distancePx: 10,
    nearest: 'other', nearestPx: 0 }]);
  expect(result.risks.missingAnchor).toEqual([{ event: 'hit', label: 'number', ms: 25, target: 'unit' }]);
  expect(result.risks.unknownBinding).toMatchObject([{ ms: 30, actual: null }]);
  expect(result.events[0]).toMatchObject({ samples: 5, wrongTarget: 1, unknownBinding: 1, missingAnchor: 1, closerTarget: 1 });
  const unknown = inspect({ expected: [{ ...damage, target: null }] });
  expect(unknown.events[0]).toMatchObject({ first: [{ distancePx: null }], wrongTarget: 0, unknownBinding: 1, closerTarget: 0 });
  const late = inspect({ frames: [frame(10, [tag], []), frame(15, [tag])] });
  expect(late.events[0]).toMatchObject({ firstMs: 10, first: [{ distancePx: null }], missingAnchor: 1 });
});

it('measures camera-coincident motion and relative drift without bridging missing labels or target samples', () => {
  const panned = { ...tag, x: 35, y: 45 };
  const moved = { ...anchor, x: 40, y: 50 };
  const result = inspect({ frames: [frame(10, [tag]), frame(20, [panned], [moved]),
    frame(35, [panned], [{ ...moved, y: 58 }]), frame(45), frame(55, [tag]),
    frame(65, [tag], []), frame(70, [tag]), frame(80, [{ ...tag, target: 'new' }], [{ ...anchor, id: 'new', x: 90 }])] });
  expect(result.motion).toMatchObject({ pairs: 5, relativePairs: 2,
    maxScreen: { label: 'number', fromMs: 10, ms: 20, screenPx: 50, relativePx: 0 },
    maxRelative: { fromMs: 20, ms: 35, screenPx: 0, relativePx: 8 } });
  expect(result.events[0].motion).toEqual(result.motion);
  expect(inspect({ frames: [frame(10, [tag])] }).motion).toEqual({ pairs: 0, relativePairs: 0, maxScreen: null, maxRelative: null });
});

it.each([
  [{ frames: [] }, 'no-frames'],
  [{ frames: [frame(11), frame(25)] }, 'before-start'],
  [{ frames: [frame(0), frame(9)] }, 'not-reached'],
  [{ frames: [frame(5), frame(10)], complete: false }, 'truncated'],
  [{ frames: [frame(5), frame(12, [{ ...tag, events: [] }])] }, 'unmapped-label'],
])('keeps an unsampled event unknown for %j', (changes, reason) => {
  const result = inspect(changes);
  expect(result.events[0]).toMatchObject({ status: 'uncovered', reason, firstMs: null, visibleFrames: 0 });
  expect(result.summary).toMatchObject({ expected: 1, uncovered: 1, missed: 0, sampled: 0 });
});

it('preserves contradictory IDs in a truncated track but never infers loss from an omitted suffix', () => {
  const complete = track();
  const cut = track({ id: 'cut', complete: false, expected: [] });
  expect(report(cut, complete).scenes[0]).toMatchObject({ outcome: 'unknown', expected: 'unknown' });
  const extra = { ...cut, expected: [{ ...damage, id: 'other' }] };
  expect(report(extra, complete).scenes[0]).toMatchObject({ outcome: 'unknown', expected: 'different' });
  expect(report(extra, { ...cut, id: 'cut2', outcome: { hp: 0 } }).scenes[0]).toMatchObject({ outcome: 'different', expected: 'unknown' });
});

it('measures the union within the clipped label, including partial overlap in both axes', () => {
  const result = inspect({ frames: [frame(10, [{ ...tag, x: -5 }], [anchor], [
    { ...blocker, x: -5, width: 7 }, { ...blocker, id: 'stripe', x: 1, width: 3, height: 5 },
  ]), frame(15, [tag], [anchor], [{ ...blocker, width: 1 }])] });
  // 5×10 visible, 2×10 plus 3×5 covered, with a shared 1×5 strip.
  expect(result.risks.blocked[0].coveredRatio).toBeCloseTo(0.6);
  expect(result.risks.blocked[1].coveredRatio).toBeCloseTo(0.1);
  expect(result.events[0].visibleFrames).toBe(2);
});

it('does not count overlap beyond the viewport or touching edges as an obstruction', () => {
  const edge = { ...tag, x: -5 };
  const result = inspect({ frames: [frame(10, [edge, { ...tag, id: 'hidden', x: -10, events: [] }], [anchor], [
    { ...blocker, x: -5 }, { ...blocker, id: 'touch', x: 5 },
  ])] });
  expect(result.summary).toMatchObject({ offscreen: 1, clipped: 1, blocked: 0, overlaps: 0, visibleAfterDue: 1 });
});

it('compares modes by scene, independent of display time, event order and object key order', () => {
  const heal = { ...damage, id: 'heal', ms: 1 };
  const a = track({ expected: [damage, heal] });
  const modes = ['speed-2', 'pause', 'replay', 'reduced-motion'].map(mode => track({
    mode, id: mode, outcome: { turns: [1, 2], hp: 5 }, expected: [heal, { ...damage, ms: 7 }],
  }));
  expect(report(a, ...modes, track({ id: 'b', scene: 'crowded' })).scenes).toMatchObject([
    { scene: 'normal', outcome: 'same', expected: 'same' }, { scene: 'crowded', outcome: 'unknown', expected: 'unknown' },
  ]);
  const truncated = track({ id: 'cut', complete: false, outcome: null });
  expect(report(a, truncated).scenes[0]).toMatchObject({ outcome: 'unknown', expected: 'unknown' });
  const drift = track({ id: 'changed', outcome: { hp: 4 }, expected: [heal, { ...damage, target: 'other' }] });
  expect(report(a, truncated, drift).scenes[0]).toMatchObject({ outcome: 'different', expected: 'different' });
  expect(report(a, track({ id: 'less' })).scenes[0]).toMatchObject({ outcome: 'same', expected: 'different' });
  expect(report(track(), track({ id: 'b', expected: [{ ...damage, target: null }] })).scenes[0]).toMatchObject({ outcome: 'same', expected: 'unknown' });
  expect(report(track(), track({ id: 'b', outcome: null })).scenes[0]).toMatchObject({ outcome: 'unknown', expected: 'same' });
  expect(report(track({ outcome: {} }), track({ id: 'b', outcome: {} })).scenes[0].outcome).toBe('unknown');
  expect(report(track(), track({ id: 'b', outcome: {} })).scenes[0].outcome).toBe('unknown');
});

it.each([
  [[track(), track()], /tracks\[1\].id/],
  [[track({ expected: [damage, damage] })], /expected\[1\].id/],
  [[track({ frames: [frame(0, [], [anchor, anchor])] })], /targets\[1\].id/],
  [[track({ frames: [frame(0, [tag, tag])] })], /labels\[1\].id/],
  [[track({ frames: [frame(0, [], [], [blocker, blocker])] })], /blockers\[1\].id/],
  [[track({ frames: [frame(0, [{ ...tag, events: ['hit', 'hit'] }])] })], /events\[1\]/],
  [[track({ frames: [frame(2), frame(2)] })], /frames\[1\].ms/],
  [[track({ expected: [{ ...damage, ms: -1 }] })], /expected\[0\].ms/],
  [[track({ frames: [frame(NaN)] })], /frames\[0\].ms/],
  [[track({ frames: [frame(0, [], [{ ...anchor, x: Infinity }])] })], /targets\[0\].x/],
  [[track({ frames: [frame(0, [{ ...tag, width: 0 }])] })], /labels\[0\].width/],
  [[track({ frames: [frame(0, [], [], [{ ...blocker, height: -1 }])] })], /blockers\[0\].height/],
  [[track({ viewport: { width: 5, height: '9' } })], /viewport.height/],
  [[track({ outcome: [] })], /outcome/],
  [[track({ outcome: { hp: [NaN] } })], /outcome.hp\[0\]/],
  [[track({ complete: 1 })], /complete/],
  [[track({ mode: ' ' })], /mode/],
])('rejects malformed tracks with a field path %#', (tracks, reason) => {
  expect(() => report(...tracks)).toThrow(reason);
});
