import { isDeepStrictEqual as equal } from 'node:util';

function check(condition, path, message) {
  if (!condition) throw new Error(`${path} ${message}`);
}

function object(value, path) {
  check(value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype,
    path, '须为普通 JSON 对象');
}

function array(value, path) {
  check(Array.isArray(value), path, '须为数组');
  return value;
}

function text(value, path) {
  check(typeof value === 'string' && value.trim(), path, '须为非空字符串');
}

function time(value, path) {
  check(Number.isFinite(value) && value >= 0, path, '须为非负有限毫秒数');
}

function size(value, path) {
  for (const key of ['width', 'height']) {
    check(Number.isFinite(value[key]) && value[key] > 0, `${path}.${key}`, '须为正有限数');
  }
}

function validateJson(value, path, parents = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)) return;
  check(!parents.has(value), path, '不能循环引用');
  parents.add(value);
  if (Array.isArray(value)) {
    for (const [i, item] of value.entries()) validateJson(item, `${path}[${i}]`, parents);
  } else {
    object(value, path);
    for (const key of Object.keys(value)) validateJson(value[key], `${path}.${key}`, parents);
  }
  parents.delete(value);
}

function indexed(items, path, validate) {
  const byId = new Map();
  for (const [i, item] of array(items, path).entries()) {
    const here = `${path}[${i}]`;
    object(item, here);
    text(item.id, `${here}.id`);
    check(!byId.has(item.id), `${here}.id`, `重复 ${item.id}`);
    byId.set(item.id, validate(item, here) ?? item);
  }
  return byId;
}

function point(item, path) {
  for (const key of ['x', 'y']) check(Number.isFinite(item[key]), `${path}.${key}`, '须为有限坐标');
}

function rectangle(item, path) {
  point(item, path);
  size(item, path);
}

function generation(value, path) {
  check(Number.isSafeInteger(value) && value >= 0, path, '须为非负安全整数');
}

function label(item, path, projected) {
  rectangle(item, path);
  if (projected || item.generation !== undefined) generation(item.generation, `${path}.generation`);
  if (item.freezeOnPause !== undefined) check(typeof item.freezeOnPause === 'boolean', `${path}.freezeOnPause`, '须为布尔值');
  if (item.target !== null) text(item.target, `${path}.target`);
  const seen = new Set();
  for (const [i, id] of array(item.events, `${path}.events`).entries()) {
    text(id, `${path}.events[${i}]`);
    check(!seen.has(id), `${path}.events[${i}]`, `重复 ${id}`);
    seen.add(id);
  }
}

function playback({ ms, cursor }, path) {
  object(cursor, path);
  const { event, elapsedMs, paused, speed, reducedMotion, skipped } = cursor;
  if (event !== null) text(event, `${path}.event`);
  time(elapsedMs, `${path}.elapsedMs`);
  check(typeof paused === 'boolean', `${path}.paused`, '须为布尔值');
  check(Number.isFinite(speed) && speed > 0, `${path}.speed`, '须为正有限数');
  const sample = { ms, event, elapsedMs, paused, speed };
  if (reducedMotion !== undefined) {
    check(typeof reducedMotion === 'boolean', `${path}.reducedMotion`, '须为布尔值');
    sample.reducedMotion = reducedMotion;
  }
  if (skipped !== undefined) {
    for (const [i, id] of array(skipped, `${path}.skipped`).entries()) text(id, `${path}.skipped[${i}]`);
    sample.skipped = skipped;
  }
  return sample;
}

function pausedPair(before, after) {
  return before?.paused && after.paused && !after.skipped?.length &&
    before.event === after.event && before.elapsedMs === after.elapsedMs;
}

// A decision is not a draw. Keep the attempts even if a later retry is sampled.
function layoutEvidence(items, path, decisions) {
  let previousMs = 0;
  return array(items, path).map((item, index) => {
    const here = `${path}[${index}]`;
    object(item, here);
    const { ms, event, kind, reason, label, generation: instance } = item;
    time(ms, `${here}.ms`);
    check(ms >= previousMs, `${here}.ms`, '布局时间须不递减');
    previousMs = ms;
    text(event, `${here}.event`);
    const decision = { ms, event, kind };
    if (kind === 'refused') {
      text(reason, `${here}.reason`);
      decision.reason = reason;
    } else {
      check(kind === 'merged', `${here}.kind`, '须为 refused 或 merged');
      text(label, `${here}.label`);
      generation(instance, `${here}.generation`);
      decision.label = label;
      decision.generation = instance;
    }
    if (!decisions.has(event) || kind === 'merged') decisions.set(event, decision);
    return decision;
  });
}

function intersect(a, b) {
  const left = Math.max(a.left, b.left), right = Math.min(a.right, b.right);
  const top = Math.max(a.top, b.top), bottom = Math.min(a.bottom, b.bottom);
  return left < right && top < bottom ? { left, right, top, bottom } : null;
}

function bounds({ x, y, width, height }) {
  return { left: x, right: x + width, top: y, bottom: y + height };
}

// Subtract blocker intersections from the on-screen box. Overlapping blockers never count twice.
function coverage(box, covers) {
  let open = [box];
  for (const cover of covers) {
    const next = [];
    for (const piece of open) {
      const cut = intersect(piece, cover);
      if (!cut) { next.push(piece); continue; }
      if (piece.left < cut.left) next.push({ ...piece, right: cut.left });
      if (piece.right > cut.right) next.push({ ...piece, left: cut.right });
      if (piece.top < cut.top) next.push({ ...cut, top: piece.top, bottom: cut.top });
      if (piece.bottom > cut.bottom) next.push({ ...cut, top: cut.bottom, bottom: piece.bottom });
    }
    if (!next.length) return { full: true, coveredRatio: 1 };
    open = next;
  }
  const width = box.right - box.left, height = box.bottom - box.top;
  const remaining = open.reduce((sum, piece) => sum +
    (piece.right - piece.left) / width * ((piece.bottom - piece.top) / height), 0);
  return { full: false, coveredRatio: Math.max(0, 1 - remaining) };
}

function visibility(item, screen, blockers, onScreen, ms, risks) {
  const box = bounds(item), visible = intersect(box, screen);
  const label = item.id;
  if (!visible) {
    risks.offscreen.push({ ms, label });
    return false;
  }
  if (box.left < 0 || box.top < 0 || box.right > screen.right || box.bottom > screen.bottom) {
    risks.clipped.push({ ms, label, visible });
  }
  for (const [other, rect] of onScreen) {
    const overlap = intersect(visible, rect);
    if (overlap) risks.overlaps.push({ ms, labels: [other, label], overlap });
  }
  onScreen.set(label, visible);
  const covers = [];
  for (const [id, rect] of blockers) {
    const overlap = intersect(visible, rect);
    if (overlap) covers.push({ id, ...overlap });
  }
  if (!covers.length) return true;
  const obstruction = coverage(visible, covers);
  risks.blocked.push({ ms, label, blockers: covers.map(c => c.id), ...obstruction });
  return !obstruction.full;
}

function motionSummary() {
  return { pairs: 0, relativePairs: 0, maxScreen: null, maxRelative: null };
}

function recordMotion(motion, step) {
  motion.pairs++;
  if (!motion.maxScreen || step.screenPx > motion.maxScreen.screenPx) motion.maxScreen = step;
  if (step.relativePx === null) return;
  motion.relativePairs++;
  if (!motion.maxRelative || step.relativePx > motion.maxRelative.relativePx) motion.maxRelative = step;
}

function movement(previous, current, fromMs, ms) {
  const dx = current.x - previous.x, dy = current.y - previous.y;
  const a = previous.anchor, b = current.anchor;
  const relativePx = a && b && a.id === b.id ? Math.hypot(dx - (b.x - a.x), dy - (b.y - a.y)) : null;
  const step = { label: current.id, target: current.target, fromMs, ms, screenPx: Math.hypot(dx, dy), relativePx };
  if (current.generation !== undefined) step.generation = current.generation;
  return step;
}

function eventReport({ id, target, ms }) {
  return { id, target, ms, status: 'sampled', reason: null, firstMs: null, delayMs: null, first: [],
    frames: 0, visibleFrames: 0, firstVisibleMs: null, visibleAfterDueFrames: 0, earlyFrames: 0,
    mergedFrames: 0, duplicateFrames: 0, samples: 0, wrongTarget: 0, unknownBinding: 0,
    missingAnchor: 0, closerTarget: 0, motion: motionSummary() };
}

function observe(event, item, targets, ms, risks) {
  const location = { ms, event: event.id, label: item.id };
  event.samples++;
  if (event.target === null || item.target === null) {
    event.unknownBinding++;
    risks.unknownBinding.push({ ...location, expected: event.target, actual: item.target });
  } else if (event.target !== item.target) {
    event.wrongTarget++;
    risks.wrongTarget.push({ ...location, expected: event.target, actual: item.target });
  }
  // Geometry always refers to the declared expected target, even when the label is bound elsewhere.
  const anchor = targets.get(event.target);
  if (!anchor) {
    event.missingAnchor++;
    risks.missingAnchor.push({ ...location, target: event.target });
    return null;
  }
  const distancePx = Math.hypot(item.x - anchor.x, item.y - anchor.y);
  let nearest = null, nearestPx = distancePx;
  for (const other of targets.values()) {
    if (other === anchor) continue;
    const distance = Math.hypot(item.x - other.x, item.y - other.y);
    if (distance < nearestPx) { nearestPx = distance; nearest = other.id; }
  }
  if (nearest !== null) {
    event.closerTarget++;
    risks.closerTarget.push({ ...location, target: event.target, distancePx, nearest, nearestPx });
  }
  return distancePx;
}

function observeFrame(event, labels, targets, ms, risks) {
  const first = event.frames === 0;
  if (first) { event.firstMs = ms; event.delayMs = ms - event.ms; }
  event.frames++;
  if (labels.some(item => item.visible)) {
    event.visibleFrames++;
    event.firstVisibleMs ??= ms;
    if (ms >= event.ms) event.visibleAfterDueFrames++;
  }
  if (labels.some(item => item.events.length > 1)) event.mergedFrames++;
  if (labels.length > 1) {
    event.duplicateFrames++;
    risks.duplicates.push({ ms, event: event.id, labels: labels.map(item => item.id) });
  }
  if (ms < event.ms) {
    event.earlyFrames++;
    risks.early.push({ ms, event: event.id, labels: labels.map(item => item.id) });
  }
  for (const item of labels) {
    const distancePx = observe(event, item, targets, ms, risks);
    if (first) {
      const sample = { label: item.id, target: item.target, distancePx, visible: item.visible };
      if (item.generation !== undefined) sample.generation = item.generation;
      event.first.push(sample);
    }
    if (item.step && item.previousEvents.includes(event.id)) recordMotion(event.motion, item.step);
  }
}

function absence(event, summary, complete, lastUnmappedMs) {
  if (!summary.frames) return 'no-frames';
  if (event.ms < summary.firstMs) return 'before-start';
  if (event.ms > summary.lastMs) return 'not-reached';
  if (!complete) return 'truncated';
  if (lastUnmappedMs >= event.ms) return 'unmapped-label';
  return null;
}

function analyzeTrack(track, path) {
  const { id, scene, mode, viewport, complete, outcome, expected, frames } = track;
  text(scene, `${path}.scene`);
  text(mode, `${path}.mode`);
  object(viewport, `${path}.viewport`);
  size(viewport, `${path}.viewport`);
  check(typeof complete === 'boolean', `${path}.complete`, '须为布尔值');
  const details = {};
  if (track.anchorMs !== undefined) {
    time(track.anchorMs, `${path}.anchorMs`);
    details.anchorMs = track.anchorMs;
  }
  if (track.interruption !== undefined) {
    text(track.interruption, `${path}.interruption`);
    check(!complete, `${path}.complete`, '中断后不能声明完整');
    details.interruption = track.interruption;
  }
  const projected = track.sampling !== undefined;
  if (projected) {
    object(track.sampling, `${path}.sampling`);
    const { intervalMs, skipped } = track.sampling;
    time(intervalMs, `${path}.sampling.intervalMs`);
    check(Number.isSafeInteger(skipped) && skipped >= 0, `${path}.sampling.skipped`, '须为非负安全整数');
    details.sampling = { intervalMs, skipped, maxGapMs: null };
    details.cursors = [];
  }
  const decisions = track.layout === undefined ? undefined : new Map();
  if (decisions) details.layout = layoutEvidence(track.layout, `${path}.layout`, decisions);
  if (outcome !== null) {
    object(outcome, `${path}.outcome`);
    validateJson(outcome, `${path}.outcome`);
  }
  const events = indexed(expected, `${path}.expected`, (item, here) => {
    if (item.target !== null) text(item.target, `${here}.target`);
    time(item.ms, `${here}.ms`);
    return eventReport(item);
  });
  const screen = { left: 0, top: 0, right: viewport.width, bottom: viewport.height };
  const risks = { offscreen: [], clipped: [], blocked: [], overlaps: [], merged: [], duplicates: [],
    early: [], unexpected: [], unmappedLabels: [], wrongTarget: [], unknownBinding: [], missingAnchor: [], closerTarget: [] };
  if (projected) {
    risks.pausedMotion = [];
    risks.pausedExit = [];
  }
  const motion = motionSummary(), unexpected = new Set();
  let previous = new Map(), previousMs = null, labelCount = 0, lastUnmappedMs = -1;
  for (const [i, frame] of array(frames, `${path}.frames`).entries()) {
    const here = `${path}.frames[${i}]`;
    object(frame, here);
    const { ms } = frame;
    time(ms, `${here}.ms`);
    check(previousMs === null || ms > previousMs, `${here}.ms`, '展示时间须严格递增');
    let frozen = false;
    if (projected) {
      const cursor = playback(frame, `${here}.cursor`);
      frozen = pausedPair(details.cursors.at(-1), cursor);
      details.cursors.push(cursor);
      if (previousMs !== null) {
        const gap = ms - previousMs;
        check(gap >= details.sampling.intervalMs, `${here}.ms`, '小于声明的采样间隔');
        details.sampling.maxGapMs = Math.max(details.sampling.maxGapMs ?? 0, gap);
      }
    }
    const targets = indexed(frame.targets, `${here}.targets`, point);
    const blockers = indexed(frame.blockers, `${here}.blockers`, (item, key) => {
      rectangle(item, key);
      return bounds(item);
    });
    const onScreen = new Map(), byEvent = new Map();
    const current = indexed(frame.labels, `${here}.labels`, (item, key) => {
      label(item, key, projected);
      labelCount++;
      const before = previous.get(item.id);
      const sample = { id: item.id, target: item.target, anchor: targets.get(item.target), events: item.events,
        generation: item.generation, freezeOnPause: item.freezeOnPause,
        x: item.x + item.width / 2, y: item.y + item.height / 2,
        visible: visibility(item, screen, blockers, onScreen, ms, risks) };
      if (before && before.generation === item.generation) {
        sample.step = movement(before, sample, previousMs, ms);
        sample.previousEvents = before.events;
        recordMotion(motion, sample.step);
        if (frozen && before.freezeOnPause && item.freezeOnPause && sample.step.screenPx > 0) {
          risks.pausedMotion.push(sample.step);
        }
      }
      if (!item.events.length) {
        risks.unmappedLabels.push({ ms, label: item.id });
        lastUnmappedMs = ms;
      }
      if (item.events.length > 1) risks.merged.push({ ms, label: item.id, events: item.events });
      for (const event of item.events) {
        if (!events.has(event)) {
          unexpected.add(event);
          risks.unexpected.push({ ms, label: item.id, event });
          continue;
        }
        if (!byEvent.has(event)) byEvent.set(event, []);
        byEvent.get(event).push(sample);
      }
      return sample;
    });
    if (frozen) {
      for (const item of previous.values()) {
        if (item.freezeOnPause && current.get(item.id)?.generation !== item.generation) {
          risks.pausedExit.push({ fromMs: previousMs, ms, label: item.id, generation: item.generation, target: item.target });
        }
      }
    }
    for (const [event, labels] of byEvent) observeFrame(events.get(event), labels, targets, ms, risks);
    previous = current;
    previousMs = ms;
  }
  const summary = { frames: frames.length, firstMs: frames[0]?.ms ?? null, lastMs: previousMs, labels: labelCount,
    expected: events.size, sampled: 0, missed: 0, uncovered: 0, visibleAfterDue: 0,
    mergedLabels: risks.merged.length, duplicateEvents: 0, unexpectedEvents: unexpected.size,
    offscreen: risks.offscreen.length, clipped: risks.clipped.length, blocked: risks.blocked.length,
    fullyBlocked: risks.blocked.reduce((total, risk) => total + Number(risk.full), 0), overlaps: risks.overlaps.length,
    samples: 0, wrongTarget: risks.wrongTarget.length, unknownBinding: risks.unknownBinding.length,
    missingAnchor: risks.missingAnchor.length, closerTarget: risks.closerTarget.length };
  if (details.layout) {
    summary.refused = 0;
    summary.merged = 0;
  }
  for (const event of events.values()) {
    summary.samples += event.samples;
    if (!event.frames) {
      const decision = decisions?.get(event.id);
      if (decision && complete) {
        event.status = decision.kind;
        event.reason = decision.reason ?? null;
      } else {
        event.reason = absence(event, summary, complete, lastUnmappedMs);
        event.status = event.reason ? 'uncovered' : 'missed';
      }
    }
    summary[event.status]++;
    if (event.duplicateFrames) summary.duplicateEvents++;
    if (event.visibleAfterDueFrames) summary.visibleAfterDue++;
  }
  return { id, scene, mode, viewport: { width: viewport.width, height: viewport.height }, complete, outcome,
    summary, events: [...events.values()], risks, motion, ...details };
}

function compareScene(scene, tracks) {
  let outcome = tracks.length > 1 ? 'same' : 'unknown', expected = outcome;
  let knownOutcome = null;
  const reference = tracks.find(track => track.complete);
  const completeIds = reference && new Set(reference.events.map(event => event.id));
  const targets = new Map();
  for (const track of tracks) {
    const result = track.outcome && Object.keys(track.outcome).length ? track.outcome : null;
    if (knownOutcome && result && !equal(knownOutcome, result)) outcome = 'different';
    knownOutcome ??= result;
    if (outcome === 'same' && (!track.complete || !result)) outcome = 'unknown';
    if (expected === 'same' && (!track.complete || !track.events.length)) expected = 'unknown';
    if (track.complete && completeIds.size !== track.events.length) expected = 'different';
    for (const { id, target } of track.events) {
      // A truncated list can omit events, but any recorded extra ID contradicts a complete list.
      if (completeIds && !completeIds.has(id)) expected = 'different';
      if (target === null) {
        if (expected === 'same') expected = 'unknown';
      } else {
        if (targets.has(id) && targets.get(id) !== target) expected = 'different';
        targets.set(id, target);
      }
    }
  }
  return { scene, tracks: tracks.map(track => track.id), outcome, expected };
}

/**
 * Presentation ms and screen pixels. summary counts expected IDs, label observations and overlap pairs.
 * events.frames counts distinct sampled frames, samples counts label references (including duplicates).
 * first[] covers every matching label at firstMs, even early, blocked or offscreen. visibleFrames only
 * requires some on-screen area outside blockers. coveredRatio is the blocker union over the clipped box.
 * Label overlap has no inferred draw order or legibility.
 * Motion peaks retain both displacements on the same adjacent sample pair, relative to the bound target.
 * Scene comparisons use declared outcomes and unordered expected ID → target mappings, never display time.
 */
export function analyzeReadability(input) {
  object(input, 'readability');
  text(input.build, 'build');
  const tracks = [...indexed(input.tracks, 'tracks', analyzeTrack).values()];
  const groups = new Map();
  for (const report of tracks) {
    if (!groups.has(report.scene)) groups.set(report.scene, []);
    groups.get(report.scene).push(report);
  }
  check(tracks.length, 'tracks', '须至少有一条轨迹');
  return { build: input.build, tracks, scenes: Array.from(groups, ([scene, group]) => compareScene(scene, group)) };
}
