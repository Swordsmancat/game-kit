// Real tab captures, no installed SDK, no commercial project or player profile.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import { discoverWorkspaceAliases } from '../scripts/workspaceAliases.mjs';
import { capture } from '../scripts/play-evidence/capture.mjs';
import { projectScope } from '../scripts/play-evidence/project.mjs';
import { runScript } from '../scripts/play-evidence/script.mjs';
import { sampleReadability } from '../scripts/play-evidence/readability-sampler.mjs';
import { readJson, readRun, saveJson, sealRun } from '../scripts/play-evidence/evidence.mjs';

const root = resolve(import.meta.dirname, '..');
const fixture = join(import.meta.dirname, 'playEvidenceFixture/harbor');
const project = mkdtempSync(join(tmpdir(), 'harbor-'));
const local = join(project, '.local');
const tool = 'scripts/play-evidence/index.mjs';
console.log('Temporary game:', project);
function invoke(script, args, code = 0) {
  const res = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', cwd: root, timeout: 35000 });
  assert.equal(res.status, code, [script, ...args, res.error, res.stderr, res.stdout].join(' '));
  return code === 2 ? res.stderr : JSON.parse(res.stdout);
}
const cli = (args, code) => invoke(tool, [...args, '--project', project], code);
const pkg = { type: 'module', gameKit: { id: 'harbor', devAdapter: 'adapter.mjs' } };
saveJson(join(project, 'package.json'), pkg);
for (const name of ['adapter.mjs', 'trial.html']) copyFileSync(join(fixture, name), join(project, name));
await build({ entryPoints: [join(fixture, 'trial.mjs')], format: 'esm', bundle: true,
  alias: discoverWorkspaceAliases(root), outfile: join(project, 'trial.js') });
const css = join(project, 'theme.css');
writeFileSync(css, 'body{color:navy}');
writeFileSync(join(project, 'receipt.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><circle cx="4" cy="4" r="4"/></svg>');
const readonly = ['--bridge', 'readonly', '--scene', 'crossing'];
const click = target => ({ waitMs: 90, click: target });
const mark = { waitMs: 0, mark: 'arrival', when: { testId: 'status', timeoutMs: 1500 } };
function record(action, trial = true) {
  const script = [...(trial ? [] : [click('board')]), click(action), mark];
  const actions = [...(trial ? [] : ['board']), action === 'inspect' ? 'sail' : action];
  const auto = join(project, `${action}-${trial}.json`);
  saveJson(auto, { script, expect: { actions, final: { stop: 'island', coins: action === 'row' ? 5 : 3 } } });
  return cli(['record', '--page', 'trial.html', ...(trial ? readonly : []), '--auto', auto], action === 'inspect' ? 1 : 0);
}

const audit = invoke('scripts/game-kit.mjs', ['--project', project, 'audit', '--game', 'harbor', '--goals', 'choiceConsequences', '--artifact-dir', local]);
const accept = (a, b, code, ...options) => invoke('scripts/play-evidence/acceptance.mjs', ['--project', project, '--audit', audit.artifacts.auditReport,
  '--scenario', 'dock', '--seed', '101', a, b, ...options], code);
let baseline;
for (const trial of [false, true]) {
  const a = record('row', trial), b = record('sail', trial);
  assert.ok(a.verifiedCheckpoints && b.verifiedCheckpoints);
  const required = trial ? ['--require', 'speed', '--require', 'camera'] : [];
  const pair = cli(['compare', a.dir, b.dir, ...required]);
  assert.equal(pair.status, 'verified');
  assert.equal(pair.actions.first, 2);
  if (trial) {
    baseline = a.dir;
    const speed = pair.conditions.find(row => row.field === 'speed');
    assert.deepEqual(pair.conditions.filter(row => row.required).map(row => row.field), ['speed', 'camera']);
    assert.equal(speed.status, 'same');
    assert.deepEqual(speed.scope, ['marked', 'marked']);
    assert.deepEqual(speed.observations[1], { point: 'mark', name: 'arrival', ms: pair.aligned[0].ms, values: [1, 1] });
    const missing = cli(['compare', a.dir, b.dir, '--require', 'language'], 1);
    assert.equal(missing.status, 'unverified');
    assert.equal(missing.sameSetup, false);
    assert.deepEqual(missing.conditions.find(row => row.field === 'language').scope, ['none', 'none']);
    assert.equal(accept(a.dir, b.dir, 1, '--require', 'language').linked, false);
    assert.match(cli(['compare', a.dir, b.dir, '--require', 'save'], 2), /--require/);
  }
  assert.equal(pair.checkpoints.lastCommonStep, 1);
  assert.equal(pair.facts[0].prefix, trial ? 1 : 0);
  assert.deepEqual(pair.facts.map(f => f.final.coins), [5,3]);
  assert.ok(pair.aligned[0].ms.every(Number.isFinite));
  assert.equal(accept(a.dir, b.dir, 0, ...required).linked, true);
  console.log(trial ? 'readonly' : 'controlled', pair.status, 'first rule divergence', pair.actions.first);
}
// Independently record a trusted project route. The driver supplies the
// measurements; the bridge exports replay data but accepts no execution requests.
const measuredDir = mkdtempSync(join(local, 'driver-'));
let measuredPath, funPath;
await capture(root, measuredDir, { scope: projectScope(project), bridge: 'readonly', page: 'trial.html', scene: 'crossing',
  driver: { chromium, expect: { actions: ['row'], final: { stop: 'island', coins: 5 } },
    async play({ page, script, measure }) {
      const generation = await page.evaluate(() => window.__GAME_KIT_DEV__.replayProgress().generation);
      const anchorMs = await page.evaluate(() => window.playEvidence.timestamp());
      script.push(click('row'), { ...mark, when: { ...mark.when, text: 'island 5' } });
      const errors = [];
      await runScript(page, await page.context().newCDPSession(page), script, errors);
      assert.deepEqual(errors, []);
      const durationMs = await page.evaluate(() => window.playEvidence.timestamp()) - anchorMs;
      funPath = measure('fun-lab', { build: 'harbor-example', target: 'arrival', clock: 'presentation', runs: [{
        id: 'row', cohort: 'scripted', source: 'normal', reached: true, complete: true, anchorMs, durationMs,
        events: [{ id: 'a', ms: 0, kind: 'boat', role: 'ready' }, { id: 'b', ms: 0, kind: 'dock', role: 'chance' },
          { id: 'c', ms: durationMs, kind: 'rowConfirmed', role: 'trigger', parent: 'b' },
          { id: 'd', ms: durationMs, kind: 'island', role: 'impact', parent: 'c' }],
      }] }, generation);
      const observed = await sampleReadability(page, {
        targets: [{ id: 'route', selector: 'main' }],
        labels: [{ id: 'destination', selector: 'output', target: 'route', events: ['arrival'] }],
      }, () => page.getByText('island 5').waitFor());
      measuredPath = measure('readability', { build: 'harbor-example', tracks: [{ id: 'depart', scene: 'dock', mode: 'normal',
        expected: [{ id: 'arrival', target: 'route', ms: 0 }], outcome: { stop: 'island' }, ...observed }] }, generation);
    } } });
const withMeasurement = () => invoke('scripts/play-evidence/acceptance.mjs', ['--project', project,
  '--audit', audit.artifacts.auditReport, '--seed', '101', '--scenario', 'dock', '--require', 'speed',
  '--readability', measuredPath, '--fun-lab', funPath, baseline, measuredDir]);
const measured = withMeasurement();
assert.equal(measured.linked, true);
assert.equal(measured.handoff.diagnostics[0].association.side, 'B');
assert.equal(measured.handoff.diagnostics[0].tracks[0].summary.visibleAfterDue, 1);
const fun = measured.handoff.diagnostics[1];
assert.equal(fun.association.side, 'B');
const row = readJson(funPath).runs[0];
assert.equal(fun.examples[0].payoff.firstPayoff.recordingMs, row.anchorMs + row.durationMs);
assert.equal(measured.handoff.coverage[0].status, 'needs-human');
const altered = readJson(measuredPath);
altered.tracks[0].expected[0].target = 'another-route';
writeFileSync(measuredPath, JSON.stringify(altered));
const staleMeasurement = withMeasurement();
assert.equal(staleMeasurement.handoff.diagnostics[0].association.status, 'mismatch');
assert.ok(staleMeasurement.uncovered.some(row => row.id === 'diagnostic.0'));
console.log('Trusted driver receipt, condition and detached modified input passed');
const a = record('express').dir;
assert.ok(baseline.startsWith(local));
const before = readRun(baseline);
assert.ok(!JSON.stringify(before.timeline).includes('private-test-sentinel'));
const split = cli(['compare', baseline, a], 1);
assert.equal(split.status, 'unverified');
assert.deepEqual(split.delivery.onlyB, ['receipt.svg']);
assert.ok(split.facts.every(f => f.verifiedCheckpoints));
assert.equal(accept(baseline, a, 1).linked, false);
const failure = record('inspect');
assert.equal(failure.intent.firstWrongAction, 2);
assert.match(cli(['compare', baseline, failure.dir], 2), /OUTCOME_MISMATCH/);
const reset = join(project, 'reset.json');
saveJson(reset, [click('restart')]);
assert.match(cli(['record', '--page', 'trial.html', ...readonly, '--auto', reset], 2), /RUN_FAILED/);
const wrong = join(project,'other');
mkdirSync(wrong);
saveJson(join(wrong, 'package.json'), pkg);
copyFileSync(join(project, 'adapter.mjs'), join(wrong, 'adapter.mjs'));
assert.match(invoke(tool, ['compare', baseline, a, '--project', wrong], 2), /PROJECT_MISMATCH/);
assert.match(invoke(tool, ['compare', baseline, a], 2), /PROJECT_MISMATCH/);
assert.match(cli(['record', '--page', '../trial.html', ...readonly, '--auto', reset], 2), /相对 HTML/);
assert.match(cli(['record', '--page', 'trial.html', ...readonly, '--seed', '202', '--auto', reset], 2), /START_MISMATCH/);
const stale = join(project, 'stale');
mkdirSync(stale);
for (const file of ['play.webm', 'timeline.json', 'start.json']) copyFileSync(join(baseline, file), join(stale, file));
const replay = readJson(join(baseline, 'replay.json'));
replay.checkpoints.at(-1).value.coins = 99;
saveJson(join(stale, 'replay.json'), replay);
sealRun(stale, { format: 2, source: 'auto', game: 'harbor', errors: [] });
assert.match(cli(['compare', baseline, stale], 2), /OUTCOME_MISMATCH/);
const cleanable = join(project, 'test-results');
mkdirSync(cleanable);
copyFileSync(join(baseline, 'play.webm'), join(cleanable, 'temporary.webm'));
rmSync(cleanable, { recursive: true });
writeFileSync(css, 'body{color:teal}');
const review = cli(['retake', baseline, '--allow', 'theme.css']);
assert.equal(review.status, 'review-only');
assert.deepEqual(review.delivery.changed, ['theme.css']);
assert.deepEqual(review.reasons, []);
assert.equal(review.facts[1].retakeOf, before.checksums['play.webm']);
assert.equal(cli(['compare', ...review.dirs], 1).delivery.status, 'changed');
assert.match(cli(['review', ...review.dirs], 1).reasons.join(' '), /未声明变更/);
const missingMotion = cli(['review', ...review.dirs, '--allow', 'theme.css', '--require', 'reducedMotion'], 1);
assert.equal(missingMotion.status, 'review-only');
assert.equal(missingMotion.sameSetup, false);
assert.equal(missingMotion.conditions.find(row => row.field === 'reducedMotion').status, 'unknown');
assert.deepEqual(readRun(baseline).checksums, before.checksums);
const observe = cli(['record', '--page', 'trial.html', '--scene', 'crossing', '--bridge', 'observe', '--auto', reset]);
assert.equal(observe.status, 'observation-only');
assert.ok(!existsSync(join(observe.dir, 'manifest.json')));
console.log('Scope, history, interruptions, uncommitted click, resource delta, CSS review and baseline isolation passed');

const server = await createServer({ root: project, server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
const channel = process.env.E2E_CHANNEL ?? 'msedge';
const browser = await chromium.launch(channel === 'bundled' ? {} : { channel });
try {
  await server.listen();
  const context = await browser.newContext();
  const [left,right] = await Promise.all([context.newPage(), context.newPage()]);
  const url = server.resolvedUrls.local[0] + 'trial.html?scene=crossing';
  await Promise.all([left.goto(url), right.goto(url)]);
  await left.getByTestId('row').click();
  assert.equal(await left.getByTestId('status').innerText(), 'island 5');
  assert.equal(await right.getByTestId('status').innerText(), 'boat 5');
  await left.reload();
  assert.equal(await left.getByTestId('status').innerText(), 'boat 5');
  await left.getByTestId('sail').click();
  await left.getByTestId('restart').click();
  assert.equal(await left.getByTestId('status').innerText(), 'boat 5');
  assert.equal(await left.evaluate(() => window.__GAME_KIT_DEV__ === undefined && !localStorage.length && !sessionStorage.length), true);
  await left.goto(pathToFileURL(review.file).href);
  await left.locator('#play:enabled').waitFor({ timeout: 5000 });
  await left.getByRole('button', { name: /arrival/ }).click();
  await left.waitForFunction(ms => [...document.querySelectorAll('video')].every((v,i) => Math.abs(v.currentTime*1000-ms[i]) < 5), review.aligned[0].ms);
  await left.locator('#play').click();
  await left.waitForFunction(() => [...document.querySelectorAll('video')].every(v => !v.paused));
  await left.locator('#play').click();
  await left.locator('#next').click();
  assert.match(await left.locator('#verdict').innerText(), /不能用于同版验收/);
  assert.match(await left.locator('#conditions').innerText(), /speed\*? 相同/);
  assert.match(await left.locator('#conditions').innerText(), /reducedMotion\*? 未知/);
  const output = join(root, '.local/play-evidence');
  mkdirSync(output, { recursive: true });
  const proof = join(mkdtempSync(join(output, 'smoke-')), 'review.png');
  await left.screenshot({ path: proof });
  console.log('Isolation, playback and alignment passed:', proof);
} finally {
  await browser.close();
  await server.close();
}
rmSync(project, { recursive: true });
