import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual as equal } from 'node:util';
import { capture } from './capture.mjs';
import { compareDelivery } from './delivery.mjs';
import { readJson, saveJson } from './evidence.mjs';
import { digest } from './measurements.mjs';
import { comparePixels, observationDriver } from './observation-capture.mjs';
import { framework } from './project.mjs';
import { indexWebm } from './webm.mjs';
export { recipes } from './observation-recipes.mjs';

const sides = ['before', 'after'];
const toleranceMs = 150;

function deltas(before, after, path = '') {
  if (equal(before, after)) return [];
  if (before && after && typeof before === 'object' && typeof after === 'object') {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    return [...keys].flatMap(key => deltas(before[key], after[key], path ? `${path}.${key}` : key));
  }
  return [{ path, before: before ?? null, after: after ?? null }];
}

function signals(shot) {
  const controls = {}, feedback = {};
  for (const [id, { text, status, enabled, box }] of Object.entries(shot.targets)) {
    controls[id] = { status, enabled, box };
    if (status === 'visible') feedback[id] = text;
  }
  return { state: shot.state, events: shot.events, controls, feedback };
}

// A real receipt is required even when the projected state happens to match.
function checkClick(timeline, sample, shot, check) {
  const { click, clickAt } = sample;
  const { number, target, point } = shot.input ?? {};
  check('input.target', target?.status, 'visible');
  check('input.enabled', target?.enabled, true);
  const events = timeline.inputs.filter(event => event.type === 'click' && event.step === number);
  check('input.count', events.length, 1);
  const event = events[0];
  if (!event) return;
  check('input.click', { target: event.target, x: event.x, y: event.y, button: event.button },
    { target: click, ...point, button: 0 });
  check('input.at', event.ms - shot.origin, clickAt, toleranceMs);
  return { target: event.target, x: event.x, y: event.y, at: event.ms - shot.origin, ms: event.ms };
}

/** Match each side against its own acceptance criteria. A wanted price or damage delta is not a regression. */
export function assessObservation(recipe, timelines, pixels) {
  const issues = [], samples = [];
  const device = ({ channel, version, viewport, devicePixelRatio, touchEmulated }) =>
    ({ channel, version, viewport, devicePixelRatio, touchEmulated });
  if (!equal(device(timelines[0].device), device(timelines[1].device))) {
    issues.push({ name: 'entry', field: 'device', actual: timelines.map(t => device(t.device)) });
  }
  for (const [i, sample] of recipe.samples.entries()) {
    const { name, at, click, region, motionRegion } = sample;
    const { frame, motion, motionDelta } = pixels[i];
    const clicks = [], shots = [], observations = [];
    for (const [s, side] of sides.entries()) {
      const timeline = timelines[s];
      const shot = timeline.shots[i];
      const check = (field, actual, expected, blocked) => {
        if (!equal(actual, expected)) issues.push({ name, side, ms: shot?.ms, field, actual: actual ?? null, expected, blocked });
      };
      check('sample', shot?.name, name);
      if (!shot) continue;
      shots[s] = { ms: shot.ms, endMs: shot.endMs, relativeMs: shot.ms - shot.origin, sha256: shot.sha256 };
      const skew = Math.abs(shot.ms - shot.origin - at);
      if (skew > toleranceMs) issues.push({ name, side, ms: shot.ms, field: 'sample.at', actual: shot.ms - shot.origin, expected: at, toleranceMs });
      const expected = recipe.expect(name, side);
      const seen = signals(shot);
      observations[s] = seen;
      for (const id of Object.keys({ ...expected.feedback, ...expected.enabled })) {
        const target = shot.targets[id];
        check(`controls.${id}.status`, target?.status, 'visible', target?.blocked);
        if (id in expected.enabled) check(`controls.${id}.enabled`, target?.enabled, expected.enabled[id]);
      }
      for (const [key, value] of Object.entries(expected.state)) check(`state.${key}`, seen.state?.[key], value);
      check('events', seen.events, expected.events);
      for (const [id, value] of Object.entries(expected.feedback)) check(`feedback.${id}`, seen.feedback[id], value);
      if (motionRegion) check(`motion.${motionRegion}`, motion[s]?.inRegion > 0, true);
    }
    if (!frame && observations[0] && observations[1]) issues.push({ name, field: 'pixels.missing' });
    if (region && frame && !frame.inRegion) issues.push({ name, field: `pixels.${region}`, actual: frame.inRegion, expected: '>0' });
    if (click) {
      for (const [s, side] of sides.entries()) {
        const timeline = timelines[s], shot = timeline.shots[i];
        if (!shot) continue;
        clicks[s] = checkClick(timeline, sample, shot, (field, actual, expected, tolerance) => {
          if (tolerance ? Math.abs(actual - expected) <= tolerance : equal(actual, expected)) return;
          issues.push({ name, side, ms: shot.origin + sample.clickAt, field, actual: actual ?? null, expected, tolerance });
        });
      }
      const [a, b] = clicks;
      if (a && b && (a.x !== b.x || a.y !== b.y || Math.abs(a.at - b.at) > toleranceMs)) {
        issues.push({ name, field: 'input.alignment', actual: clicks });
      }
    }
    samples.push({ name, at, shots, region, frame, motionRegion, motion, motionDelta, clicks, observations,
      differences: observations[0] && observations[1] ? deltas(...observations) : null });
  }
  for (const [s, side] of sides.entries()) {
    const timeline = timelines[s];
    for (const error of timeline.errors) issues.push({ name: 'capture', side, field: 'error', actual: error });
    const count = timeline.inputs.filter(event => event.type === 'click').length;
    const expected = recipe.samples.filter(sample => sample.click).length;
    if (count !== expected) issues.push({ name: 'capture', side, field: 'clicks', actual: count, expected });
  }
  const firstDifference = samples.find(s => s.frame?.changed || s.differences?.length);
  return { ok: !issues.length, firstDifference: firstDifference?.name ?? null, firstAnomaly: issues[0] ?? null, issues, samples };
}

function recording(dir) {
  const raw = readFileSync(join(dir, 'timeline.json'));
  const video = readFileSync(join(dir, 'play.webm'));
  const { frames } = indexWebm(video);
  return { timeline: JSON.parse(raw), evidence: { timelineSha256: digest(raw), videoSha256: digest(video),
    videoFrames: frames.length, firstFrameMs: frames[0], lastFrameMs: frames.at(-1) } };
}

export async function observeProjects(dir, recipe, before, after) {
  if (before.root === after.root || [before, after].some(scope => scope.game !== recipe.game)) {
    throw new Error('需要与路线对应的两个独立项目目录');
  }
  const dirs = sides.map(side => join(dir, side));
  const records = [];
  let pixels;
  for (const [i, scope] of [before, after].entries()) {
    mkdirSync(dirs[i]);
    const baseline = records[0]?.timeline;
    const driver = observationDriver(recipe, sides[i], baseline);
    if (baseline) driver.analyze = async browser => {
      pixels = await comparePixels(browser, recipe, dirs, [baseline, readJson(join(dirs[i], 'timeline.json'))]);
    };
    try {
      await capture(framework, dirs[i], { scope, bridge: 'observe', driver });
      records.push(recording(dirs[i]));
    } catch (error) {
      saveJson(join(dir, 'failure.json'), { ok: false, recipe: recipe.id, firstAnomaly: { side: sides[i], field: 'capture' } });
      throw new Error(`${sides[i]} 录制失败，已保留 ${dir} ${error.message}`, { cause: error });
    }
  }
  const timelines = records.map(record => record.timeline);
  const delivery = compareDelivery(timelines[0].delivery, timelines[1].delivery, before.root, after.root);
  const report = { recipe: recipe.id, game: recipe.game, entry: 'index.html', toleranceMs, delivery,
    evidence: records.map(({ timeline, evidence }) => ({ ...evidence, capture: timeline.capture, device: timeline.device })),
    ...assessObservation(recipe, timelines, pixels) };
  const file = join(dir, 'report.json');
  saveJson(file, report);
  const template = readFileSync(join(import.meta.dirname, 'observation.html'), 'utf8');
  const review = join(dir, 'index.html');
  writeFileSync(review, template.replace('/*REPORT*/', () => JSON.stringify(report).replaceAll('<', '\\u003c')), { flag: 'wx' });
  return { ok: report.ok, recipe: recipe.id, dir, file, review, firstAnomaly: report.firstAnomaly };
}
