import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import contract from '../../tools/asset-pipelines/selection/contract.json' with { type: 'json' };
import probes from './cases.json' with { type: 'json' };
import expected from './lights.expected.json' with { type: 'json' };
import { bind, consume, describe, Diagnostic } from '../../tools/asset-pipelines/selection/query.mjs';
import { digest, sceneView } from '../../tools/asset-pipelines/selection/scene-view.mjs';

const [base, out] = process.argv.slice(2);
assert.ok(base && out && process.argv.length === 4, 'node experiments/semantic-selectors/lights.mjs BASE OUT');
const source = join(base, 'tidemill', 'scene.json');
const bytes = readFileSync(source);
const revision = digest(bytes);
const scene = JSON.parse(bytes, (_, value) => Object.freeze(value));
const { lamp } = contract.rules;
const select = bind(lamp);
const checks = {};

function rejected(run, code, path) {
  try {
    run();
  } catch (error) {
    if (!(error instanceof Diagnostic)) throw error;
    assert.equal(error.code, code, error.message);
    assert.ok(error.path && error.expected, error.message);
    if (path) assert.equal(error.path, path, error.message);
    return { code, path: error.path, expected: error.expected };
  }
  assert.fail(`Expected ${code}`);
}

const probeView = {
  id: digest(JSON.stringify(probes.items)), domain: probes.domain,
  rows: { item: probes.items }, fact: (item, name) => item[name],
};
const diagnostics = {};
const cases = probes.cases.map(({ id, version = probes.version, where, scope, maxNodes, error, yes, unknown = [] }) => {
  const run = () => bind({ version, domain: probes.domain, kind: probes.kind, where }, maxNodes)(probeView, scope);
  if (error) {
    const diagnostic = rejected(run, error);
    diagnostics[id] = diagnostic;
    return { id, error: diagnostic.code };
  }
  const result = run();
  assert.deepEqual(result.yes, yes, id);
  assert.deepEqual(result.unknown, unknown, id);
  return { id, yes: result.yes, unknown: result.unknown };
});

function frame(theme, variant) {
  const matches = scene.frames.filter(f => f.theme === theme && f.variant === variant);
  assert.equal(matches.length, 1, `${theme}/${variant}`);
  return matches[0];
}

function viewOf(frame, light = scene.lights[frame.theme]) {
  return sceneView(revision, frame, light);
}

function explain(view, hits) {
  return view.rows.light.map((item, index) => {
    const { on = null, at, power, reflect = 0, radius } = item;
    const [placement] = view.links.anchoredTo(item);
    const support = placement?.on ?? null;
    const x = at[0] + (placement?.at[0] ?? 0), y = at[1] + (placement?.at[1] ?? 0);
    assert.ok(Number.isInteger(x) && Number.isInteger(y));
    const selected = hits.includes(index);
    const reason = selected ? `台灯在柜台上，照明功率 ${power}`
      : power === 0 && reflect > 0 ? '功率为零，只画倒影'
      : !placement ? '环境灯未绑定摆件'
      : support === 'quay' ? '摆件放在码头上' : '摆件没有柜台承托关系';
    return { index, on, support, x, y, power, reflect, radius, selected, reason };
  });
}

const original = frame('night', 'base');
const night = viewOf(original);
const selection = select(night);
const hits = consume(selection, night);
const rows = explain(night, hits);
const targets = expected.night.flatMap((entry, index) => entry.at(-1) === 'select' ? [index] : []);
assert.deepEqual(hits, targets);
assert.deepEqual(rows.map(({ index, on, support, power, reflect, radius, selected }) => [
  on, support, night.rows.light[index].at, power, reflect, radius,
  selected ? 'select' : power === 0 && reflect > 0 ? 'reflection' : support ?? 'unmounted',
]), expected.night);
const centers = (records, indices) => indices.map(i => [records[i].x, records[i].y]);
const positions = centers(rows, hits);
assert.deepEqual(positions, [[112, 143], [117, 115], [117, 115]]);
checks.night = { yes: hits, centers: positions, compared: rows.length };

const query = (kind, where) => bind({ ...lamp, kind, where });
const placementIds = (view, indices) => indices.map(i => view.rows.placement[i].id);
const lampPlacement = query('placement', { test: ['id', 'eq', 'lamp'] });
const lampIndex = consume(lampPlacement(night), night);
assert.deepEqual(placementIds(night, lampIndex), ['lamp']);
const powered = { test: ['power', 'gt', 0] }, reflecting = { test: ['reflect', 'gt', 0] };
const someLight = condition => ({ some: ['lights', condition] });
const same = query('placement', someLight({ all: [powered, reflecting] }));
const separate = query('placement', { all: [someLight(powered), someLight(reflecting)] });
const sameIds = placementIds(night, consume(same(night), night));
const separateIds = placementIds(night, consume(separate(night), night));
assert.deepEqual(sameIds, ['gate', 'streetlamp']);
assert.deepEqual(separateIds, ['gate', 'greenhouse', 'lamp', 'streetlamp']);
checks.witness = { same: sameIds, separate: separateIds, reason: '台灯的照明与倒影来自不同记录，只有分开查询才同时成立。' };

const day = viewOf(frame('day', 'base'));
const dayHits = consume(select(day), day);
assert.deepEqual(dayHits, [4, 5]);
const anchored = { some: ['anchoredTo', { not: { test: ['id', 'eq', ''] } }] };
const unbound = query('light', { not: anchored });
const environment = consume(unbound(day), day);
assert.deepEqual(environment, [0, 2]);
assert.deepEqual(consume(unbound(day, [2, 2, 4]), day), [2]);
checks.day = { yes: dayHits, environment, reason: '环境灯没有绑定，关系为空，取反成立。' };

const moon = viewOf(frame('night', 'moon'));
const windowPart = view => view.rows.placement.find(layer => layer.id === 'window').part;
const moonHits = consume(select(moon), moon);
assert.deepEqual([windowPart(night), windowPart(moon)], ['window', 'moon']);
assert.deepEqual(explain(moon, moonHits), rows);
checks.moon = { part: windowPart(moon), yes: moonHits, view: moon.id };

function withLamp(changes) {
  return { ...original, layers: original.layers.map(row => row.id === 'lamp' ? { ...row, ...changes } : row) };
}
function relocate(at, on) {
  const { anchor } = original.layers[lampIndex[0]];
  return viewOf(withLamp({ on, at, x: at[0] - anchor[0], y: at[1] - anchor[1] }));
}
const moved = relocate([121, 120], 'countertop');
const movedHits = consume(select(moved), moved);
const movedCenters = centers(explain(moved, movedHits), movedHits);
assert.deepEqual(movedHits, targets);
assert.deepEqual(movedCenters, positions.map(([x, y]) => [x + 4, y]));
checks.moved = { yes: movedHits, centers: movedCenters, view: moved.id };
const quay = relocate([142, 173], 'quay');
const quayHits = consume(select(quay), quay);
const stableIds = placementIds(quay, consume(lampPlacement(quay), quay));
assert.deepEqual(quayHits, []);
assert.deepEqual(stableIds, ['lamp']);
checks.quay = { yes: quayHits, placements: stableIds, reason: '摆件身份保留，承托物变成码头。' };

const reversed = viewOf(original, night.rows.light.toReversed());
const reversedHits = consume(select(reversed), reversed);
const sourceIndices = reversedHits.map(index => reversed.rows.light.length - 1 - index);
assert.deepEqual(sourceIndices, targets.toReversed());
assert.deepEqual(reversedHits.map(i => reversed.rows.light[i]), sourceIndices.map(i => night.rows.light[i]));
checks.reordered = { yes: reversedHits, sourceIndices };
checks.stale = {};
for (const [name, view] of Object.entries({ moved, quay, reversed, moon, day })) {
  checks.stale[name] = rejected(() => consume(selection, view), 'STALE', 'selection.view');
}

// Deliberately wrong selectors must demonstrably disagree with the independent manifest.
function counterexample(indices, missing, extra) {
  const missed = targets.filter(i => !indices.includes(i));
  const added = indices.filter(i => !targets.includes(i));
  assert.deepEqual(missed, missing);
  assert.deepEqual(added, extra);
  return { yes: indices, missed, extra: added };
}
const coLocated = rows.filter(r => r.on === 'lamp' && r.x === 117 && r.y === 115).map(r => r.index);
const noPower = query('light', lamp.where.all[1]);
checks.onlyPair = counterexample(coLocated, [8], []);
checks.omitPower = counterexample(consume(noPower(night), night), [], [12]);

const replaceLight = item => viewOf(original, night.rows.light.with(8, item));
const { power, ...withoutPower } = night.rows.light[8];
const missing = replaceLight(withoutPower);
const incomplete = select(missing);
const negated = query('light', { not: lamp.where })(missing, [8]);
assert.deepEqual(incomplete.yes, [14, 15]);
assert.deepEqual(incomplete.unknown, [8]);
assert.deepEqual(negated.yes, []);
assert.deepEqual(negated.unknown, [8]);
assert.deepEqual(same(missing, lampIndex).unknown, []); // reflect = 0 makes the conjunction false
checks.missingPower = { ...incomplete, negated, error: rejected(() => consume(incomplete, missing), 'INCOMPLETE') };
checks.invalidPower = rejected(() => replaceLight({ ...withoutPower, power: String(power) }), 'DATA', 'lights.night[8].power');
checks.invalidAnchor = rejected(() => replaceLight({ ...night.rows.light[8], on: 3 }), 'DATA', 'lights.night[8].on');
checks.danglingAnchor = rejected(() => unbound(replaceLight({ ...night.rows.light[8], on: 'missing' })), 'DATA', 'lights.night[8].on');
checks.danglingSupport = rejected(() => viewOf(withLamp({ on: 'missing' })), 'DATA', `frames[night/base].layers[${lampIndex[0]}].on`);
checks.wrongDirection = rejected(() => query('light', { not: { some: ['supportedBy', powered] } }), 'UNSUPPORTED', '$.where.not.some[0]');
checks.wrongTarget = rejected(() => query('light', { some: ['anchoredTo', powered] }), 'UNSUPPORTED', '$.where.some[1].test[0]');
checks.wrongDomain = rejected(() => bind(contract.rules.roof), 'UNSUPPORTED', '$.domain');
checks.extraKey = rejected(() => bind({ ...lamp, extra: true }), 'INVALID', '$');
checks.inherited = rejected(() => query('light', { test: ['constructor', 'eq', true] }), 'UNSUPPORTED', '$.where.test[0]');
checks.invalidComparison = rejected(() => query('placement', { test: ['id', 'gt', 'lamp'] }), 'UNSUPPORTED', '$.where.test[1]');
checks.nonFinite = rejected(() => query('light', { test: ['power', 'gt', Infinity] }), 'INVALID', '$.where.test[2]');
let deep = powered;
for (let n = 1; n < contract.limits.depth; n++) deep = { not: deep };
assert.deepEqual(consume(query('light', deep)(night), night), [12, 13]);
checks.depth = rejected(() => query('light', { not: deep }), 'BUDGET');
checks.nodes = rejected(() => query('light', { all: Array(contract.limits.nodes).fill(powered) }), 'BUDGET');
checks.source = { before: revision, after: digest(readFileSync(source)) };
assert.equal(checks.source.before, checks.source.after);

const report = {
  view: { source: 'tidemill/scene.json', revision, theme: night.theme, variant: night.variant, id: night.id },
  kind: selection.kind, status: selection.status, yes: hits, unknown: selection.unknown,
  capabilities: { [lamp.domain]: describe(lamp.domain), [probes.domain]: describe(probes.domain) },
  rule: lamp, cases, diagnostics, rows, checks,
};
writeFileSync(join(out, 'lights.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
