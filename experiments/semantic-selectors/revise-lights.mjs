import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import P from '../../tools/asset-pipelines/vendor/codixel/core/pixel.js';
import { composeScenes } from '../../tools/asset-pipelines/scene/compose.mjs';
import tidemill from '../../tools/asset-pipelines/scene/examples/tidemill/scene.mjs';
import contract from '../../tools/asset-pipelines/selection/contract.json' with { type: 'json' };
import expected from './lights.expected.json' with { type: 'json' };
import { bind, consume, Diagnostic } from '../../tools/asset-pipelines/selection/query.mjs';
import { digest, sceneView } from '../../tools/asset-pipelines/selection/scene-view.mjs';

const [base, first, out, recipePath] = process.argv.slice(2);
assert.ok(recipePath && process.argv.length === 6, 'revise-lights.mjs BASE FIRST OUT RECIPE');
const root = join(base, 'tidemill');
const sourcePath = join(root, 'scene.json');
const bytes = readFileSync(sourcePath), revision = digest(bytes);
const source = JSON.parse(bytes);
const frozen = JSON.parse(readFileSync(join(first, 'lights.json')));
const rule = contract.rules.lamp;
assert.deepEqual(frozen.rule, rule);
assert.equal(frozen.view.revision, revision);
assert.equal(frozen.status, 'complete');
assert.equal(frozen.kind, rule.kind);
assert.deepEqual(frozen.unknown, []);
assert.deepEqual(frozen.rows.filter(row => row.selected).map(row => row.index), frozen.yes);

function readRecipe() {
  const { version, lamp } = JSON.parse(readFileSync(recipePath));
  assert.equal(version, 1);
  assert.deepEqual(lamp, { period: 'night', field: 'color', color: lamp.color, protect: [12] });
  assert.ok(Array.isArray(lamp.color) && lamp.color.length === 3 &&
    lamp.color.every(c => Number.isInteger(c) && c >= 0 && c <= 255), 'lamp.color must be RGB bytes');
  return { version, ...lamp };
}

// The example returns module-scoped light records. Each render branch owns its edits.
function freshScene() {
  const scene = tidemill({ P });
  assert.deepEqual(scene.lights, source.lights);
  assert.deepEqual(scene.water, source.water);
  return { ...scene, lights: structuredClone(scene.lights) };
}
const original = freshScene(), recipe = readRecipe();
const request = { scene: original, variant: 'base', recipe, rule };
function viewOf({ scene, variant, recipe }) {
  const frame = source.frames.find(f => f.theme === recipe.period && f.variant === variant);
  return sceneView(revision, frame, scene.lights[recipe.period]);
}
function identity(view, { recipe, rule, unique }) {
  return digest(JSON.stringify([view.id, recipe, rule, unique]));
}
function preview(input) {
  const view = viewOf(input);
  return { id: identity(view, input), selection: bind(input.rule)(view) };
}

// A stale submission ends here. Only a separate preview can evaluate a new query.
function submit(ticket, input) {
  const view = viewOf(input);
  const hits = consume(ticket.selection, view);
  if (ticket.id !== identity(view, input)) throw new Diagnostic('STALE', 'preview', '重新预览并确认当前改稿条件');
  if (!hits.length) throw new Diagnostic('EMPTY', 'selection', '至少一条灯光记录，当前未命中');
  if (input.unique && hits.length !== 1) throw new Diagnostic('AMBIGUOUS', 'selection', `要求唯一目标，实际命中 ${hits.join('、')}`);
  const protectedIndex = hits.find(i => input.recipe.protect.includes(i));
  if (protectedIndex !== undefined) throw new Diagnostic('PROTECTED', `lights.night[${protectedIndex}]`, '保护倒影记录，不能改色');
  const batch = input.variant === 'base' ? { view: frozen.view.id, yes: frozen.yes } : frozen.checks.moon;
  if (batch.view !== view.id || !isDeepStrictEqual(hits, batch.yes) || !isDeepStrictEqual(input.rule, frozen.rule)) {
    throw new Diagnostic('STALE', 'lights.json', '须确认第一批同一视图、规则和选区');
  }
  const { lights } = input.scene;
  const night = lights.night.slice();
  for (const index of hits) night[index] = { ...night[index], color: input.recipe.color };
  return { ...lights, night };
}

function reject(ticket, input, code) {
  try {
    submit(ticket, input);
  } catch (error) {
    if (!(error instanceof Diagnostic)) throw error;
    assert.equal(error.code, code, error.message);
    return { code, path: error.path, cause: error.expected, yes: ticket.selection.yes };
  }
  assert.fail(`Expected ${code}`);
}
const checks = {};
for (const [name, code, change] of [
  ['empty', 'EMPTY', { rule: { ...rule, where: { test: ['power', 'gt', 1] } } }],
  ['unique', 'AMBIGUOUS', { unique: true }],
  ['protected', 'PROTECTED', { rule: { ...rule, where: rule.where.all[1] } }],
]) {
  const input = { ...request, ...change };
  checks[name] = { ...reject(preview(input), input, code), ...change };
}
const ticket = preview(request);
const dimmed = freshScene();
dimmed.lights.night[8].power = 0;
const recolored = recipe.color.with(0, 255 - recipe.color[0]);
checks.stale = [
  ['夜间变体从 base 换成 moon，窗件由 window 换成 moon', { variant: 'moon' }],
  [`灯光 #8 功率从 ${original.lights.night[8].power} 改为 0`, { scene: dimmed }],
  [`改稿色从 ${recipe.color} 改为 ${recolored}`, { recipe: { ...recipe, color: recolored } }],
].map(([reason, change]) => {
  const input = { ...request, ...change };
  const failure = reject(ticket, input, 'STALE');
  const next = preview(input);
  const from = ticket.selection.yes, to = consume(next.selection, viewOf(input));
  assert.notEqual(ticket.id, next.id);
  return { ...failure, reason, before: ticket.id, after: next.id, beforeView: ticket.selection.view,
    afterView: next.selection.view, next: to, added: to.filter(i => !from.includes(i)).length,
    removed: from.filter(i => !to.includes(i)).length, requiresConfirmation: true };
});
assert.deepEqual(original.lights, source.lights);
const moon = { ...request, variant: 'moon' };
const moonTicket = preview(moon);
const candidate = { ...original, lights: submit(ticket, request) };
assert.deepEqual(candidate.lights, submit(moonTicket, moon));

// The positive control never reads the selection. Its source and edit list are independent.
const reference = freshScene();
const targets = [];
for (const [i, row] of expected.night.entries()) {
  if (row.at(-1) !== 'select') continue;
  reference.lights.night[i].color = [...recipe.color];
  targets.push(i);
}
assert.deepEqual(candidate.lights, reference.lights);
assert.deepEqual(candidate.water, source.water);
const changed = candidate.lights.night.flatMap((item, i) => {
  const old = source.lights.night[i];
  if (isDeepStrictEqual(old, item)) return [];
  assert.deepEqual(item, { ...old, color: recipe.color });
  return [{ index: i, path: `lights.night[${i}].color`, present: Object.hasOwn(old, 'color'), before: old.color, after: item.color }];
});
assert.deepEqual(changed.map(row => row.index), targets);
checks.fields = changed;
checks.reflections = candidate.lights.night.flatMap(({ reflect }, index) => reflect ? [{ index, reflect }] : []);
checks.nonTargets = source.lights.day.length + source.lights.night.length - changed.length;
const restored = { ...candidate, lights: structuredClone(candidate.lights) };
for (const { index, present, before } of changed) {
  if (present) restored.lights.night[index].color = before;
  else delete restored.lights.night[index].color;
}
assert.deepEqual(restored.lights, source.lights);

function compareLit(before, after) {
  const { w, px } = before.lit;
  const areas = before.theme === recipe.period ? targets.map(i => {
    const { at, on, radius, power } = original.lights.night[i];
    const [x, y] = before.nodes.get(on).at;
    assert.ok(power > 0);
    return { x: x + at[0], y: y + at[1], radius };
  }) : [];
  // Resolve the visible layer, including occlusion by the countertop and lamp.
  const layers = before.layers.toReversed();
  let changed = 0, outside = 0, alpha = 0, wall = 0;
  for (let i = 0; i < px.length; i++) {
    const value = after.lit.px[i];
    if (px[i] === value) continue;
    changed++;
    if (px[i] >>> 24 !== value >>> 24) alpha++;
    const x = i % w, y = Math.floor(i / w);
    if (!areas.some(a => ((x - a.x) / a.radius[0]) ** 2 + ((y - a.y) / a.radius[1]) ** 2 < 1)) outside++;
    const visible = layers.find(layer => {
      const u = x - layer.x, v = y - layer.y, { image } = layer;
      return u >= 0 && v >= 0 && u < image.w && v < image.h && image.px[v * image.w + u];
    });
    if (visible?.name === 'atelier') wall++;
  }
  assert.equal(outside, 0, 'spill outside powered light radii');
  assert.equal(alpha, 0);
  if (areas.length) assert.ok(wall > 0, 'expected visible atelier spill');
  else assert.equal(changed, 0, 'day lighting');
  return { changed, outside, alpha, wall, areas };
}

const files = new Map(), frames = [];
const streams = [original, candidate, reference, restored].map(composeScenes);
function baseline(path, image) {
  const png = P.png(image);
  assert.ok(png.equals(readFileSync(join(root, path))), `S0 mismatch: ${path}`);
  return png;
}
for (const frame of source.frames) {
  const { theme: period, variant } = frame;
  const key = `${period}-${variant}`;
  const [before, after, control, rollback] = streams.map(stream => {
    const { value } = stream.next();
    assert.equal(value.theme, period);
    assert.equal(value.variant, variant);
    return value;
  });
  const layers = Array.from(before.nodes.values(), node => ({ ...node, png: `parts/${period}/${node.part}.png` }));
  assert.deepEqual(JSON.parse(JSON.stringify(layers)), frame.layers);
  for (const layer of layers) baseline(layer.png, before.images.get(layer.part));
  const raw = baseline(frame.base, before.base);
  assert.deepEqual(Object.keys(before.masks), Object.keys(frame.masks));
  for (const [name, path] of Object.entries(frame.masks)) baseline(path, before.masks[name]);
  for (const render of [after, rollback]) {
    assert.deepEqual(render.base.px, before.base.px, `${key} base`);
    assert.deepEqual(render.masks, before.masks, `${key} masks`);
    assert.deepEqual(render.layers, before.layers, `${key} source layers`);
    assert.deepEqual(render.nodes, before.nodes, `${key} placements`);
  }
  assert.deepEqual(after.lit.px, control.lit.px, `${key} independent composition`);
  assert.deepEqual(rollback.lit.px, before.lit.px, `${key} rollback`);
  const paths = { before: `${key}-before.png`, after: `${key}-after.png`, restored: `${key}-restored.png` };
  files.set(paths.before, baseline(frame.lit, before.lit));
  files.set(paths.after, P.png(after.lit));
  files.set(paths.restored, P.png(rollback.lit));
  frames.push({ step: 'lamp', period, variant, density: 0, ...paths,
    view: sceneView(revision, frame, original.lights[period]).id, ...compareLit(before, after),
    base: digest(raw), reflection: digest(before.masks.reflection.px), layers: layers.length,
    independent: digest(control.lit.px), candidate: digest(after.lit.px) });
}
for (const stream of streams) assert.ok(stream.next().done);
assert.deepEqual(original.lights, source.lights);
assert.deepEqual(tidemill({ P }).lights, source.lights);
if (revision !== digest(readFileSync(sourcePath)) || !isDeepStrictEqual(recipe, readRecipe())) {
  throw new Diagnostic('STALE', 'source', '原稿或灯光配方已更改，请重新预览并确认');
}
assert.deepEqual(frames.map(f => `${f.period}/${f.variant}`).sort(), ['day/base', 'day/moon', 'night/base', 'night/moon']);
const report = { frames, checks, recipe, rule, revision, selected: ticket.selection.yes };
for (const [name, data] of Object.entries({ recipe, candidate: { lights: candidate.lights }, report })) {
  files.set(`${name}.json`, JSON.stringify(data, null, 2) + '\n');
}
for (const [name, data] of files) writeFileSync(join(out, name), data, { flag: 'wx' });
