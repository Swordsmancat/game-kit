import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { changedFiles, fingerprint, materialize, root, snapshot, temporary } from '../projects.mjs';
import { referenceFiles, scope, tasks } from './tasks.mjs';

function evidence(task) {
  const parent = join(root, 'test-results', 'authoring-play');
  mkdirSync(parent, { recursive: true });
  return mkdtempSync(join(parent, `${task}-`));
}

function check(mode, project, directory) {
  return temporary(new Map(), scratch => {
    try {
      execFileSync(process.execPath, [join(import.meta.dirname, 'worker.mjs'), mode, project, directory, scratch], {
        cwd: root, windowsHide: true, timeout: mode === 'rules' ? 5000 : 45000, stdio: 'pipe',
      });
      const data = JSON.parse(readFileSync(join(scratch, 'result.json'), 'utf8'));
      const report = join(directory, `${mode}.json`);
      writeFileSync(report, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
      if (Array.isArray(data)) return { ok: true, report, frames: data.map(item => item.path) };
      return { ok: true, report, ...data };
    } catch (error) {
      return { ok: false, error: (error.stderr?.toString() || error.message).slice(0, 1600) };
    }
  });
}

export function prepare(task, base, project) {
  const frames = [];
  if (task === 'occlusion') {
    const before = temporary(base.files, directory => check('prepare', directory, evidence(task)));
    if (!before.ok) throw new Error(before.error);
    frames.push(...before.frames);
  }
  mkdirSync(dirname(resolve(project)), { recursive: true });
  mkdirSync(project);
  materialize(project, base.files);
  return { task, ...tasks[task], baseline: base.id, project: resolve(project), frames };
}

export function grade(task, base, project) {
  const files = project ? snapshot(project) : referenceFiles(task, base);
  const artifacts = evidence(task);
  const delta = scope(task, base, files);
  return temporary(files, trial => {
    const checks = {};
    if (delta.ok) {
      if (task === 'occlusion') {
        checks.before = temporary(base.files, before => check('before', before, artifacts));
        checks.browser = check('after', trial, artifacts);
      } else {
        checks.rules = check('rules', trial, artifacts);
        checks.browser = check(project ? 'combat' : 'standalone', trial, artifacts);
      }
    }
    const writesDuringChecks = changedFiles(files, snapshot(trial));
    const rollback = { method: 'inverse-files', ok: false };
    try {
      materialize(trial, base.files, delta.changed.filter(name => !delta.outside.includes(name)));
      rollback.remaining = changedFiles(base.files, snapshot(trial));
      rollback.ok = !rollback.remaining.length;
    } catch (error) { rollback.error = error.message; }
    const ok = delta.ok && !writesDuringChecks.length && Object.values(checks).every(check => check.ok) && rollback.ok;
    return { ok, artifacts, candidate: fingerprint(files), scope: delta, writesDuringChecks, rollback, checks };
  });
}
