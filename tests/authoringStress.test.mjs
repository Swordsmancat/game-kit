import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { root } from '../scripts/authoring-bench/projects.mjs';

function scratch() {
  const path = mkdtempSync(join(tmpdir(), 'authoring-stress-'));
  onTestFinished(() => rmSync(path, { recursive: true, force: true }));
  return path;
}

function run(status, ...args) {
  const result = spawnSync(process.execPath, ['scripts/authoring-bench/stress/index.mjs', ...args], {
    encoding: 'utf8', cwd: root, timeout: 20000, windowsHide: true,
  });
  if (result.error) throw result.error;
  expect(result.status, result.stderr || result.stdout.slice(-1000)).toBe(status);
  return result.stdout && JSON.parse(result.stdout);
}

function grade(task, answer, status = 1) {
  const file = join(scratch(), 'answer.json');
  writeFileSync(file, JSON.stringify(answer));
  return run(status, 'grade', task, '--submission', file);
}

it('proves the rejected revisions, narrow writes, actual prices and inverse receipt chain', () => {
  const output = join(scratch(), 'proof.json');
  const report = run(0, '--out', output);
  expect(JSON.parse(readFileSync(output, 'utf8'))).toEqual(report);
  run(2, 'list', '--out', output);
  expect(JSON.parse(readFileSync(output, 'utf8'))).toEqual(report);
  expect(report.kind).toBe('reference');
  expect(report.results.map(row => row.task)).toEqual(['weapons', 'asset', 'enemy', 'prices', 'conflict', 'save']);
  for (const result of report.results) {
    const { baseline, commits, rejected, rollback } = result;
    expect(result.ok, result.error).toBe(true);
    const revisions = [baseline, ...commits.map(step => step.candidate)];
    for (const refusal of rejected) {
      expect(refusal.writes).toEqual([]);
      expect(refusal.after).toBe(refusal.before);
      expect(refusal.before).toBe(revisions[refusal.afterCommits]);
    }
    expect(rollback.steps.map(step => step.transaction)).toEqual(commits.map(step => step.undo.transaction).reverse());
    expect(rollback.steps.map(step => step.restored)).toEqual(revisions.slice(0, -1).reverse());
    expect(rollback.restored).toBe(baseline);
  }
  const [weapons, asset, enemy, prices, conflict, save] = report.results;
  expect(weapons.rejected[0].issues).toMatchObject([{ id: 'w20', code: 'RANGE', actual: 305 }]);
  expect(weapons.rejected[0].targets).toEqual(weapons.commits[0].changes.map(row => row.id));
  expect(weapons.commits[0].changes).toHaveLength(20);
  expect(weapons.evidence).toMatchObject({ before: { guardHp: 280, playerHp: 305 }, after: { guardHp: 280, playerHp: 300 } });
  expect(asset.rejected[0].issues).toMatchObject([{ code: 'INVALID_ASSET', field: 'sfx' }]);
  expect(enemy.rejected[0].issues).toMatchObject([{ code: 'UNWINNABLE' }]);
  expect(prices.evidence.balances).toEqual([28, 26, 29]);
  expect(prices.rollback.steps.map(step => step.index)).toEqual([3, 2, 1]);
  expect(conflict.rejected[0]).toMatchObject({ code: 'STALE_REVISION', afterCommits: 1 });
  expect(conflict.evidence).toEqual({ bag: ['relic-compass', 'ember-flask'], gold: 7 });
  expect(save.evidence.remaining).toEqual({ old: 25, fresh: 28, restart: 28 });
}, 25000);

it('allows another legal win but rejects a locked weapon and extra input after victory', () => {
  const shots = [...Array.from({ length: 8 }, () => ['bell', 2]), ['flare', 1]];
  const result = grade('enemy', { hp: 206, shots }, 0);
  expect(result).toMatchObject({ kind: 'submission', evidence: { phase: 'won', kills: 7, hp: 206 } });
  for (const invalid of [[['dawn', 0], ...shots], [...shots, ['flare', 1]]]) {
    const failed = grade('enemy', { hp: 206, shots: invalid });
    expect(failed.error).toMatch(/非法操作/);
    expect(failed.rollback.restored).toBe(failed.baseline);
  }
}, 20000);

it('withholds the asset answer and rejects a selected sound from the wrong item', () => {
  const spec = run(0, 'prepare', 'asset', '--project', join(scratch(), 'asset'));
  expect(JSON.stringify(spec)).not.toContain('audio/trade-coin.aud');
  const result = grade('asset', { sfx: 'audio/pickup-chime.aud' });
  expect(result.rejected[0].issues[0].code).toBe('INVALID_ASSET');
  expect(result.commits).toEqual([]);
  expect(result.rollback.restored).toBe(spec.baseline);
}, 10000);

it('accepts an equivalent relative reprice but rejects edits that overwrite the second author', () => {
  const edit = { operation: 'update', target: 'items', where: { id: 'relic-compass' }, changes: { cost: { add: -3 } } };
  expect(grade('conflict', { edit }, 0).evidence.gold).toBe(7);
  const failed = grade('conflict', { edit: { ...edit, where: { id: 'ember-flask' } } });
  expect(failed.commits).toHaveLength(1);
  expect(failed.rejected[0].before).toBe(failed.commits[0].candidate);
  expect(failed.rollback.restored).toBe(failed.baseline);
}, 10000);

it('does not award credit for an incomplete submission or an invalid undo sequence even after recovery', () => {
  expect(grade('save', { price: 12 }).ok).toBe(false);
  const result = grade('prices', { prices: [12, 14, 11], undo: [3, 1, 2] });
  expect(result.error).toMatch(/STALE_REVISION/);
  expect(result.rollback.steps.map(step => step.index)).toEqual([3, 2, 1]);
  expect(result.rollback.restored).toBe(result.baseline);
  expect(result.ok).toBe(false);
}, 10000);
