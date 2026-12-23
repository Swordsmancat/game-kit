// Opt-in because this needs a Chromium build with tab recording. Run from the repo root.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';
import { capture } from '../scripts/play-evidence/capture.mjs';
import { checkPair, readRun, saveJson } from '../scripts/play-evidence/evidence.mjs';
import { render } from '../scripts/play-evidence/review.mjs';
import { adapter } from './playEvidenceFixture/games/gesture-track/adapter.mjs';

const root = join(import.meta.dirname, 'playEvidenceFixture');
const parent = resolve('test-results/play-evidence');
mkdirSync(parent, { recursive: true });
const out = mkdtempSync(join(parent, 'gestures-'));
console.log(out);
const game = adapter.id;
const server = await createServer({ root: join(root, 'games', game), server: { middlewareMode: true, hmr: false } });
const manager = await server.ssrLoadModule('@game-kit/plugin-dev-console/pure').then(module => module.createSessionManager())
  .finally(() => server.close());
manager.registerAdapter(adapter);
const dir = name => join(out, name);
const runs = {};
async function record(name, script, failure = false) {
  const folder = dir(name);
  mkdirSync(folder);
  const auto = join(folder, 'actions.json');
  saveJson(auto, script);
  const start = runs.early && join(dir('early'), 'start.json');
  await capture(root, folder, { game, auto, viewport: '800x450', start });
  const run = readRun(folder);
  assert.equal(run.delivery.kind, 'vite-dev');
  assert.ok(run.delivery.resources.some(file => file.path.endsWith('/track.css') && file.responses.includes(file.sourceSha256)));
  assert.ok(!JSON.stringify(run.delivery).includes('private-test-sentinel'));
  if (failure) assert.throws(() => checkPair(runs.early, run), /RUN_FAILED/);
  else {
    assert.deepEqual(run.errors, []);
    if (start) {
      const delivery = checkPair(runs.early, run);
      assert.equal(delivery.status, 'same', JSON.stringify(delivery));
      assert.equal(delivery.release, 'unverified');
    }
  }
  assert.deepEqual(run.timeline.device.viewport, { width: 800, height: 450 });
  const result = manager.replayRecord({ game, record: run.replay });
  assert.ok(result.ok, JSON.stringify(result.error));
  assert.ok(result.data.verifiedCheckpoints && run.replay.checkpoints.length > 0);
  run.reconstructed = result.data.finalState;
  runs[name] = run;
  saveJson(join(folder, 'verified.json'), result.data);
  console.log(name, run.frames.length, 'frames', run.replay.checkpoints.length, 'checkpoints', run.reconstructed.landing);
  return run.reconstructed;
}
function compare(a, b) {
  const folder = dir(`${a}-${b}`);
  mkdirSync(folder);
  render(folder, [dir(a), dir(b)], [runs[a], runs[b]]);
}
const move = (x, y = 220) => ({ waitMs: 55, move: { x, y } });
const status = text => ({ testId: 'status', text, timeoutMs: 500 });
const grab = [{ ...move(80), when: status('ready') }, { waitMs: 50, mouseDown: 'left' }];
const release = { waitMs: 50, mouseUp: 'left' };
const shoot = offsetMs => [...grab, move(160), { ...release, when: status('dragging'), waitMs: 400, offsetMs }];
const early = await record('early', shoot(-350));
const late = await record('late', shoot(350));
assert.deepEqual(early.path.slice(0, 2), late.path.slice(0, 2));
assert.equal(early.collision, false);
assert.ok(early.landing.x > 160 && early.landing.x < 300);
assert.equal(late.collision, true);
assert.deepEqual(late.landing, { x: 300, y: 220 });
for (const [name, wait] of [['early', 50], ['late', 750]]) {
  const { inputs, schedule } = runs[name].timeline;
  const last = schedule.at(-1);
  assert.equal(last.plannedMs - last.matchedMs, wait);
  const received = inputs.find(e => e.type === 'pointerup');
  assert.equal(received.step, last.step);
  assert.ok(received.ms >= last.armedMs && received.ms <= last.finishedMs);
  assert.ok(inputs.some(e => e.type === 'pointermove' && e.x === 160 && e.buttons === 1));
}
compare('early', 'late');

const trace = y => [...grab, move(190, y), move(300, y), move(410, y), move(460), release];
const straight = await record('straight', trace(220));
const curve = await record('curve', trace(90));
assert.ok(straight.collision && !curve.collision);
assert.deepEqual(straight.landing, { x: 300, y: 220 });
assert.ok(curve.landing.x > 460 && curve.path.some(p => p.x === 300 && p.y === 90));
compare('straight', 'curve');

const again = [{ ...move(80), when: status('cancelled') }, { waitMs: 30, mouseDown: 'left' }, move(150), release];
const refocus = await record('refocus', [...grab, { waitMs: 0, down: 'a' }, { waitMs: 20, down: 'a' }, move(160),
  { waitMs: 0, blur: true }, { waitMs: 50, focus: true }, move(420), ...again,
  { waitMs: 0, down: 'a' }, { waitMs: 0, reset: true }]);
assert.deepEqual([refocus.cancelled, refocus.releases, refocus.active], [1, 1, false]);
const desktop = runs.refocus.timeline.inputs;
assert.deepEqual(desktop.filter(e => e.window).map(e => e.type), ['blur', 'focus']);
assert.deepEqual(desktop.filter(e => e.type === 'keydown').map(e => e.repeat), [false, true, false]);
assert.equal(desktop.at(-1).type, 'keyup');
assert.deepEqual(desktop.find(e => e.x === 160).heldKeys, ['KeyA']);
assert.equal(desktop.find(e => e.x === 420).buttons, 0);
assert.equal(desktop.find(e => e.x === 420).heldKeys, undefined);

const fingers = x => [{ id: 1, x, y: 210 }, { id: 2, x: x + 50, y: 220 }];
const cancel = await record('cancel', [{ waitMs: 60, touchStart: fingers(80) }, { waitMs: 50, touchMove: fingers(160) },
  { waitMs: 50, touchCancel: true }, { waitMs: 50, when: status('cancelled'), touchStart: fingers(80) },
  { waitMs: 50, touchMove: fingers(150) }, { waitMs: 50, touchEnd: true }]);
assert.deepEqual([cancel.cancelled, cancel.releases, cancel.active], [1, 1, false]);
assert.equal(runs.cancel.timeline.device.touchEmulated, true);
const cancelled = runs.cancel.timeline.inputs.filter(e => e.type === 'pointercancel' && e.pointerType === 'touch');
assert.equal(new Set(cancelled.map(e => e.pointerId)).size, 2);
for (const name of ['refocus', 'cancel']) {
  const actions = runs[name].replay.steps.map(step => step.input.kind);
  assert.equal(actions[actions.indexOf('cancel') + 1], 'start');
}
compare('refocus', 'cancel');

const timeout = await record('timeout', [...grab, { ...release, when: { ...status('landed'), timeoutMs: 80 } }, move(600)], true);
assert.equal(timeout.releases, 0);
assert.match(runs.timeout.errors[0], /#3 mouseUp.*when 超时/);
assert.equal(runs.timeout.timeline.schedule.at(-1).step, 3);
assert.equal(runs.timeout.timeline.schedule.at(-1).error, runs.timeout.errors[0]);
assert.ok(!runs.timeout.timeline.inputs.some(e => e.type === 'pointerup' || e.x === 600));
