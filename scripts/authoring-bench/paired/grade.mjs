import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { changedFiles, fingerprint, materialize, root, snapshot } from '../projects.mjs';
import { concurrentDocument, history } from './trials.mjs';
import { behavior } from './rules.mjs';

// Construct the requested delta from the shipped data without using the author's edit or receipt.
function matches(base, source, candidate, round) {
  const expected = JSON.parse(source);
  const tables = expected.tables;
  if (base.task === 'weapons') {
    for (const row of tables.weapons) if (row.rarity === 'rare') row.attack = Math.min(row.attack + 10, 300);
  } else if (base.task === 'links') {
    // Placement of new rows is free. All existing rows must retain their relative order.
    function insert(table, row) {
      const rows = candidate?.tables?.[table];
      const index = Array.isArray(rows) ? rows.findIndex(item => item?.id === row.id) : -1;
      tables[table].splice(index < 0 ? tables[table].length : index, 0, row);
    }
    const shell = tables.enemies.find(row => row.id === 'shell');
    insert('enemies', { ...shell, id: 'echo', name: '回声螺' });
    tables.spawns.find(row => row.id === 'fork').enemy = 'echo';
    insert('spawns', { id: 'reinforcement', turn: 1, lane: 0, distance: 5, enemy: 'echo' });
  } else {
    const compass = tables.items.find(row => row.id === 'relic-compass');
    if (base.task === 'prices') {
      compass.cost = [cost => cost * 0.8, cost => cost + 2, cost => cost - 3][round - 1](compass.cost);
    } else compass.cost = 12;
  }
  return isDeepStrictEqual(expected, candidate);
}

function inspect(base, directory, report) {
  const { document, task } = base;
  const final = snapshot(directory);
  report.candidate = fingerprint(final);
  const logs = history(base, directory);
  report.checkpoints = logs.map(({ index, before, after, outside }) => ({ index, before, after, outside }));
  assert.equal(logs.length, base.count, `检查点不足，已记录 ${logs.length}/${base.count}`);
  const revisions = [base.files];
  for (const [i, log] of logs.entries()) {
    const bytes = Buffer.from(log.bytes, 'base64');
    const files = new Map(base.files).set(document, bytes);
    const id = fingerprint(files);
    if (log.outside.length) report.scope.outside.push(...log.outside);
    assert.ok(log.index === i + 1 && !log.outside.length && log.after === id, `检查点 ${i + 1} 含越界改动或快照不一致`);
    if (task === 'conflict') {
      assert.ok(log.before === base.id && bytes.equals(concurrentDocument(base)), '未保留独立作者提交的原稿');
      revisions[0] = files;
    } else {
      assert.equal(log.before, id, `检查点 ${i + 1} 前后不一致`);
      revisions.push(files);
    }
  }
  revisions.push(final);
  for (let round = 1; round < revisions.length; round++) {
    const before = revisions[round - 1];
    const files = revisions[round];
    const changed = changedFiles(before, files);
    const outside = changed.filter(name => name !== document);
    const row = { round, changed, ok: false };
    report.scope.rounds.push(row);
    report.scope.outside.push(...outside);
    assert.ok(!outside.length, `第 ${round} 轮改动了其他文件`);
    assert.ok(files.has(document), `第 ${round} 轮缺少 ${document}`);
    const candidate = JSON.parse(files.get(document));
    row.ok = matches(base, before.get(document), candidate, round);
    if (!row.ok) report.diagnostics.push(`第 ${round} 轮 ${document} 的行、字段或顺序不符合题意`);
  }
  report.scope.ok = report.scope.rounds.every(row => row.ok);
  return revisions;
}

function restore(base, project, revisions, result) {
  for (let round = revisions.length - 1; round > 0; round--) {
    const previous = revisions[round - 1];
    materialize(project, previous, [base.document]);
    const actual = snapshot(project);
    const remaining = changedFiles(previous, actual);
    result.steps.push({ round, restored: fingerprint(actual), remaining });
    assert.deepEqual(remaining, [], `未逐字节恢复第 ${round} 轮之前的项目`);
  }
  result.restored = result.steps.at(-1).restored;
  result.ok = result.restored === result.target;
}

export async function grade(base, directory) {
  const start = performance.now();
  const report = {
    gradingMs: { total: null, rules: null, rollback: null },
    task: base.task, baseline: base.id, ok: false, checkpoints: [], diagnostics: [],
    scope: { ok: false, rounds: [], outside: [] }, behavior: { ok: false },
    restore: { ok: false, method: 'inverse-files', steps: [] },
  };
  let scratch;
  let stage = 'scope';
  try {
    const revisions = inspect(base, directory, report);
    const parent = join(root, '.local');
    mkdirSync(parent, { recursive: true });
    scratch = mkdtempSync(join(parent, 'paired-'));
    const paths = revisions.map((files, index) => {
      const path = join(scratch, `revision-${index}`);
      if (index || !['links', 'prices'].includes(base.task)) materialize(path, files);
      return path;
    });
    const project = paths.at(-1);
    report.restore.target = fingerprint(revisions[0]);
    stage = 'behavior';
    const began = performance.now();
    if (report.scope.ok) try {
      const evidence = await behavior(base, project, scratch, paths.slice(1, -1), paths[0]);
      for (const [index, path] of paths.entries()) {
        if (index || !['links', 'prices'].includes(base.task)) {
          assert.deepEqual(changedFiles(revisions[index], snapshot(path)), [], '玩法检查改写了项目');
        }
      }
      report.behavior = { ok: true, ...evidence };
    } catch (error) {
      report.diagnostics.push(`behavior: ${error.message.slice(0, 1000)}`);
    }
    if (report.scope.ok) report.gradingMs.rules = Math.round(performance.now() - began);
    stage = 'restore';
    const restoring = performance.now();
    restore(base, project, revisions, report.restore);
    report.gradingMs.rollback = Math.round(performance.now() - restoring);
    report.ok = report.scope.ok && report.behavior.ok && report.restore.ok;
  } catch (error) {
    report.diagnostics.push(`${stage}: ${error.message.slice(0, 1000)}`);
  } finally {
    if (scratch) rmSync(scratch, { recursive: true, force: true, maxRetries: 3 });
    report.gradingMs.total = Math.round(performance.now() - start);
  }
  return report;
}
