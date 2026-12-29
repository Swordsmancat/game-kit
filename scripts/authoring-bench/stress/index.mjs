import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { materialize, root } from '../projects.mjs';
import { challenges, fixture } from './challenges.mjs';
import { reference, scenarios } from './scenarios.mjs';
import { transactions } from './transactions.mjs';

const usage = `node scripts/authoring-bench/stress/index.mjs [--out NEWFILE]
  list [--out NEWFILE]
  prepare TASK --project NEW_DIR [--out NEWFILE]
  grade TASK --submission FILE [--out NEWFILE]
TASK: ${Object.keys(challenges).join(', ')}`;

const expected = {
  weapons: [1, 1], asset: [1, 1], enemy: [1, 1], prices: [3, 1], conflict: [2, 1], save: [1, 0],
};

async function grade(task, answer) {
  const report = { task, ok: false, rejected: [], commits: [], rollback: { method: 'content-undo', ok: false, steps: [] } };
  const parent = join(root, '.local');
  mkdirSync(parent, { recursive: true });
  // The real projects inherit their TS configs from two directories above their root.
  const project = mkdtempSync(join(parent, 'stress-'));
  let scratch;
  try {
    const base = fixture(task);
    report.baseline = base.id;
    assert.deepEqual(Object.keys(answer).sort(), Object.keys(challenges[task].submission).sort(), '答卷字段与题面不符');
    scratch = mkdtempSync(join(parent, 'stress-check-'));
    const before = join(scratch, 'before');
    materialize(project, base.files);
    if (task === 'asset') materialize(before, base.files);
    const tx = await transactions(project, base, report);
    try {
      report.evidence = await scenarios[task]({ project, before, scratch, base, tx, report }, answer);
      tx.checkScope();
      tx.unwind(task === 'prices' ? answer.undo : undefined);
    } finally {
      // A bad submitted route or undo order can fail after a real commit. Still restore with the original receipts.
      if (!report.rollback.ok) tx.unwind();
    }
    const [commits, rejected] = expected[task];
    assert.equal(report.commits.length, commits);
    assert.equal(report.rejected.length, rejected);
    assert.equal(report.rollback.steps.length, commits);
    assert.ok(report.rollback.ok && Object.keys(report.evidence).length);
    report.ok = true;
  } catch (error) {
    report.error = error.message.slice(0, 1500);
  } finally {
    rmSync(project, { recursive: true, force: true, maxRetries: 3 });
    if (scratch) rmSync(scratch, { recursive: true, force: true, maxRetries: 3 });
  }
  return report;
}

async function run(action, task, { project, submission }) {
  if (action === 'list') return Object.entries(challenges).map(([task, spec]) => ({ task, ...spec }));
  if (action === 'prepare') {
    const base = fixture(task);
    mkdirSync(dirname(resolve(project)), { recursive: true });
    mkdirSync(project);
    materialize(project, base.files);
    return { task, ...challenges[task], baseline: base.id, project: resolve(project) };
  }
  if (action === 'grade') {
    const answer = JSON.parse(readFileSync(submission, 'utf8'));
    return { kind: 'submission', ...await grade(task, answer) };
  }
  const results = [];
  for (const name of Object.keys(expected)) results.push(await grade(name, reference[name]));
  const ok = results.length === 6 && results.every(result => result.ok);
  return { kind: 'reference', ok, results };
}

async function main() {
  if (['-h', '--help', 'help'].includes(process.argv[2])) return console.log(usage);
  const { positionals, values } = parseArgs({
    allowPositionals: true, options: { project: { type: 'string' }, submission: { type: 'string' }, out: { type: 'string' } },
  });
  const [action = 'reference', task] = positionals;
  const { project, submission, out } = values;
  if (!['list', 'prepare', 'grade', 'reference'].includes(action) || Object.values(values).some(value => !value.trim()) ||
      (action === 'prepare') !== !!project || (action === 'grade') !== !!submission ||
      (project || submission ? positionals.length !== 2 || !Object.hasOwn(challenges, task) : positionals.length > 1)) {
    throw new Error(usage);
  }
  if (out && existsSync(out)) throw new Error(`报告文件已存在 ${out}`);
  if (project && out && (resolve(out) + sep).startsWith(resolve(project) + sep)) throw new Error('报告须放在副本外');
  const result = await run(action, task, values);
  const text = JSON.stringify(result, null, 2);
  if (out) {
    mkdirSync(dirname(resolve(out)), { recursive: true });
    writeFileSync(out, text + '\n', { flag: 'wx' });
  }
  console.log(text);
  if (result.ok === false) process.exitCode = 1;
}

try { await main(); } catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
