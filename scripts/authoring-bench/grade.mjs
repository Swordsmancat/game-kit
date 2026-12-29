import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { changedFiles, edits, fingerprint, legacyChange, materialize, root, scope, snapshot, temporary } from './projects.mjs';
import { tasks, spec } from './tasks.mjs';
import { appendTrial, metrics, trialIdentity } from './metrics.mjs';

function run(entry, args) {
  const result = spawnSync(process.execPath, [join(root, 'scripts', entry), ...args], {
    cwd: root, timeout: 45000, encoding: 'utf8', windowsHide: true,
  });
  if (result.error) throw result.error;
  return result;
}

function content(task, directory, ...args) {
  const result = run('game-kit.mjs', ['content', '--project', directory, '--game', tasks[task].game, ...args]);
  if (result.status !== 0) throw new Error((result.stdout || result.stderr).slice(0, 1500));
  const response = JSON.parse(result.stdout);
  assert.ok(response.ok, JSON.stringify(response.error));
  return response.data;
}

function applyEdit(task, directory) {
  const args = ['--edit', JSON.stringify(edits[task])];
  const before = snapshot(directory);
  if (task === 'unlock') {
    const draft = structuredClone(edits.unlock);
    draft.rows[0].sfx = 'audio/trade-coin.ogg';
    const rejected = run('game-kit.mjs', ['content', '--project', directory, '--game', tasks[task].game, '--edit', JSON.stringify(draft)]);
    assert.ok(JSON.parse(rejected.stdout).data.issues.some(issue => issue.field === 'sfx'), 'Missing invalid asset diagnostic');
    assert.deepEqual(changedFiles(before, snapshot(directory)), [], 'Rejected preview wrote project files');
  }
  const preview = content(task, directory, ...args);
  assert.ok(preview.valid && preview.approval, 'Missing preview or approval');
  assert.deepEqual(changedFiles(before, snapshot(directory)), [], 'Preview wrote project files');
  const commit = content(task, directory, ...args, '--approve', JSON.stringify(preview.approval));
  assert.ok(commit.applied && commit.undo, 'Missing commit receipt');
  return commit.undo;
}

function solve(task, base, project) {
  if (task === 'blank') materialize(project, snapshot(join(import.meta.dirname, 'solution')));
  else if (base.old) {
    const names = spec(task, true).allowed;
    materialize(project, new Map(names.map(name => [name, legacyChange(name, base.files.get(name))])));
  } else return applyEdit(task, project);
}

function check(mode, task, before, project) {
  return temporary(new Map(), scratch => {
    const result = run('authoring-bench/worker.mjs', [mode, task, before, project, scratch]);
    const path = join(scratch, 'result.json');
    if (!existsSync(path)) throw new Error(result.stderr || `${mode} process failed`);
    const summary = JSON.parse(readFileSync(path, 'utf8'));
    if (result.status !== 0 && summary.ok) throw new Error(result.stderr || `${mode} process crashed`);
    return summary;
  });
}

const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// Receipts are path-bound. Verify the submitted journal in place (read-only), then replay on a new copy.
function verifyReceipt(task, base, files, directory, input) {
  const undo = input?.data?.undo ?? input;
  const { game, document } = tasks[task];
  assert.match(undo.transaction, /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  assert.equal(undo.project, sha(JSON.stringify([join(realpathSync(directory), document), game, document])));
  assert.equal(undo.before, sha(base.files.get(document)));
  assert.equal(undo.after, sha(files.get(document)));
  const journal = join(directory, '.local', 'game-kit-content', `${undo.transaction}.json`);
  const saved = JSON.parse(readFileSync(journal, 'utf8'));
  assert.deepEqual(saved.undo, undo);
  assert.equal(sha(saved.original), undo.before);
}

function rollback(task, base, files, project, receipt, options) {
  const method = receipt ? 'content-undo' : options.undo ? 'verified-receipt-replay' : 'inverse-files';
  try {
    if (options.undo) {
      verifyReceipt(task, base, files, options.project, options.undo);
      materialize(project, base.files, [tasks[task].document]);
      receipt = applyEdit(task, project);
      assert.deepEqual(changedFiles(files, snapshot(project)), [], 'Replay differs from submitted change');
    }
    if (receipt) {
      assert.ok(content(task, project, '--undo', JSON.stringify(receipt)).restored);
    } else {
      const changed = changedFiles(base.files, files);
      // Never make an unrelated modification disappear to count the rollback as successful.
      const allowed = spec(task, base.old).allowed;
      const inverse = changed.filter(name => allowed.includes(name) || (task === 'blank' && name.startsWith('src/')) ||
        (base.old && base.files.has(name) && files.has(name) && base.files.get(name).toString().replaceAll('\r\n', '\n') ===
          files.get(name).toString().replaceAll('\r\n', '\n')));
      materialize(project, base.files, inverse);
    }
    const remaining = changedFiles(base.files, snapshot(project));
    return { method, ok: !remaining.length, remaining };
  } catch (error) {
    return { method, ok: false, error: error.message.slice(0, 1000) };
  }
}

const now = () => Math.round(performance.now());

export function grade(task, base, options = {}) {
  const started = now();
  const gradingMs = { rules: null, browser: null };
  const original = options.project ? snapshot(options.project) : base.files;
  const result = temporary(original, project => {
    const receipt = options.project ? undefined : solve(task, base, project);
    const files = snapshot(project);
    const delta = scope(task, base, files);
    const checks = temporary(base.files, before => {
      const results = {};
      for (const mode of task === 'blank' ? ['browser'] : ['rules', 'browser']) {
        const checkStart = now();
        try { results[mode] = check(mode, task, before, project); }
        catch (error) { results[mode] = { ok: false, error: error.message.slice(0, 1500) }; }
        gradingMs[mode] = now() - checkStart;
      }
      return results;
    });
    const writesDuringChecks = changedFiles(files, snapshot(project));
    const rollbackStart = now();
    const restored = rollback(task, base, files, project, receipt, options);
    gradingMs.rollback = now() - rollbackStart;
    const ok = delta.ok && !writesDuringChecks.length && Object.values(checks).every(check => check.ok) && restored.ok;
    return { ok, candidate: fingerprint(files), scope: delta, checks, writesDuringChecks, rollback: restored };
  });
  gradingMs.total = now() - started;
  return { ...result, gradingMs };
}

// Accept parsed inputs so batch callers and the CLI share the same grading and accounting path.
export function gradeTrial(task, base, options, previous) {
  if (!options.project) throw new Error('Expected --project DIR');
  if (options.undo && (base.old || task === 'blank')) throw new Error('Content receipts require a JSON project');
  const identity = trialIdentity(task, base.id, options);
  const measured = metrics(options.metrics);
  const attempt = grade(task, base, options);
  return appendTrial(identity, previous, { ...attempt, metrics: measured });
}
