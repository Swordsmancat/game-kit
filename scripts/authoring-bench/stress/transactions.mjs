import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { prepareGameKitBundle } from '../../gameKitBuild.mjs';
import { changedFiles, fingerprint, root, snapshot } from '../projects.mjs';

const digest = bytes => hash('sha256', bytes);

export async function transactions(project, base, report) {
  const { game, document } = base;
  const entry = await prepareGameKitBundle(root, 'api', game, project);
  const api = await import(pathToFileURL(entry).href);
  const host = api.createGameCliDispatcher({ adapters: api.loadBuiltinGameAdapters(), allowContentWrites: true });
  const dispatch = args => host.dispatch({ command: 'content', game, ...args });
  const history = join(project, '.local/game-kit-content');
  const journals = () => existsSync(history) ? snapshot(history) : new Map();
  const stack = [];
  let current = base.files;
  const source = join(project, document);
  const stamp = () => {
    const { ino, ctimeNs, mtimeNs } = statSync(source, { bigint: true });
    return [ino, ctimeNs, mtimeNs];
  };

  function readOnly(args) {
    const before = current;
    const prior = journals();
    const time = stamp();
    const response = dispatch(args);
    const after = snapshot(project);
    const writes = [...changedFiles(before, after), ...changedFiles(prior, journals())];
    assert.deepEqual(writes, [], '只读操作写入项目或交易记录');
    assert.deepEqual(stamp(), time, '只读操作改写了内容文件');
    return { response, writes, before, after };
  }

  function reject(args, code, expectedIssue) {
    const { response, before, after, writes } = readOnly(args);
    assert.equal(response.ok, false, '应拒绝此请求');
    assert.equal(response.error?.code, code, response.error?.message);
    const { approval, issues, changes } = response.data ?? {};
    assert.equal(approval, undefined, '拒绝时不应提供批准');
    if (expectedIssue) {
      assert.equal(issues.length, 1, JSON.stringify(issues));
      for (const [key, value] of Object.entries(expectedIssue)) assert.equal(issues[0][key], value, key);
    }
    const targets = changes?.map(change => change.id);
    report.rejected.push({ code, issues, targets, afterCommits: stack.length, writes,
      before: fingerprint(before), after: fingerprint(after) });
    return response.data;
  }

  function preview(edit) {
    const { response, after } = readOnly({ edit });
    assert.ok(response.ok && response.data.valid && response.data.approval,
      JSON.stringify(response.data?.issues ?? response.error ?? '缺少批准'));
    return { ...response.data, files: after };
  }

  // Build the expected document independently of the tool's computed candidate and receipt.
  function commit(edit, deltas) {
    const { approval, changes, impact, files: before } = preview(edit);
    const original = before.get(document);
    const expected = JSON.parse(original);
    const expectedChanges = deltas.map(({ table, id, patch }) => {
      const rows = expected.tables[table];
      const index = rows.findIndex(row => row.id === id);
      const previous = rows[index];
      const after = { ...previous, ...patch };
      if (previous) rows[index] = after;
      else rows.push(after);
      return { table, id, before: previous, after };
    });
    assert.deepEqual(changes.map(({ table, id, before, after }) => ({ table, id, before, after })), expectedChanges,
      '预览须逐行符合目标，不能夹带其他修改');
    const prior = journals();
    const response = dispatch({ edit, approve: approval });
    assert.ok(response.ok && response.data.applied && response.data.undo, JSON.stringify(response.error));
    const { undo } = response.data;
    stack.push({ before, undo });
    const after = snapshot(project);
    current = after;
    const changed = changedFiles(before, after);
    assert.deepEqual(changed, [document], '只允许修改指定内容文件');
    assert.deepEqual(JSON.parse(after.get(document)), expected, '提交内容与题目不符');
    assert.equal(undo.before, digest(original));
    assert.equal(undo.after, digest(after.get(document)));
    const saved = journals();
    const name = `${undo.transaction}.json`;
    assert.deepEqual(changedFiles(prior, saved), [name]);
    assert.deepEqual(JSON.parse(saved.get(name)), { undo, original: original.toString() });
    report.commits.push({ undo, changed, changes, candidate: fingerprint(after) });
    return impact;
  }

  function unwind(order) {
    const rollback = report.rollback;
    const sequence = order ?? Array.from({ length: stack.length }, (_, i) => stack.length - i);
    assert.equal(sequence.length, stack.length);
    for (const index of sequence) {
      assert.ok(Number.isSafeInteger(index) && index > 0 && index <= stack.length, '无效的撤销编号');
      const { before, undo } = stack[index - 1];
      const response = dispatch({ undo });
      assert.ok(response.ok && response.data.restored, JSON.stringify(response.error));
      assert.equal(response.data.revision, undo.before);
      const actual = snapshot(project);
      current = actual;
      assert.deepEqual(changedFiles(before, actual), [], '未逐字节还原到上轮');
      rollback.steps.push({ index, transaction: undo.transaction, restored: fingerprint(actual) });
      stack.pop();
    }
    const restored = snapshot(project);
    rollback.remaining = changedFiles(base.files, restored);
    rollback.restored = fingerprint(restored);
    rollback.ok = !stack.length && !rollback.remaining.length && rollback.restored === base.id;
    assert.ok(rollback.ok, '未恢复原稿');
  }

  function checkScope() {
    report.writesDuringChecks = changedFiles(current, snapshot(project));
    assert.deepEqual(report.writesDuringChecks, [], '玩法检查改写了项目');
  }

  const { response } = readOnly({});
  assert.equal(journals().size, 0);
  assert.ok(response.ok && response.data.valid, '初始项目必须通过内容校验');
  return { preview, commit, reject, checkScope, unwind };
}
