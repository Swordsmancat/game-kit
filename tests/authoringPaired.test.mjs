import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { fingerprint, root, snapshot } from '../scripts/authoring-bench/projects.mjs';

function submission(task) {
  const directory = mkdtempSync(join(tmpdir(), 'paired-test-'));
  onTestFinished(() => rmSync(directory, { recursive: true, force: true }));
  const project = join(directory, 'game');
  function run(action, status = 0, args = []) {
    const entry = action === 'prepare' ? ['scripts/authoring-bench/index.mjs', 'paired'] : ['scripts/authoring-bench/paired/index.mjs'];
    const result = spawnSync(process.execPath, [...entry, action, task, '--project', project, ...args], {
      cwd: root, encoding: 'utf8', timeout: 10000, windowsHide: true,
    });
    if (result.error) throw result.error;
    expect(result.status, result.stderr || result.stdout).toBe(status);
    return JSON.parse(result.stdout);
  }
  const spec = run('prepare');
  const path = join(project, spec.document);
  function edit(change) {
    const data = JSON.parse(readFileSync(path, 'utf8'));
    change(data.tables);
    writeFileSync(path, JSON.stringify(data));
  }
  const setPrice = cost => edit(({ items }) => { items.find(row => row.id === 'relic-compass').cost = cost; });
  function grade(status = 0) {
    const before = fingerprint(snapshot(directory));
    const result = run('grade', status);
    expect(fingerprint(snapshot(directory))).toBe(before);
    expect(result.ok).toBe(status === 0);
    if (status) expect(result.diagnostics).not.toEqual([]);
    return result;
  }
  return { spec, project, path, edit, setPrice, grade, run, checkpoint: status => run('checkpoint', status) };
}

it('requires all capped attacks, checks the linked guard and rejects unrelated changes', () => {
  const s = submission('weapons');
  s.edit(({ weapons }) => {
    for (const row of weapons) if (row.rarity === 'rare') row.attack += 10;
  });
  expect(s.grade(1).scope.ok).toBe(false);
  s.edit(({ weapons }) => { weapons.find(row => row.id === 'w20').attack = 300; });
  const result = s.grade();
  expect(result.behavior).toMatchObject({ before: { guardHp: 280, playerHp: 305 }, after: { guardHp: 280, playerHp: 300 } });
  expect(result.behavior.tested).toHaveLength(20);
  expect(result.restore.restored).toBe(s.spec.baseline);
  s.edit(({ weapons }) => { weapons.find(row => row.id === 'sling').attack++; });
  expect(s.grade(1).scope.ok).toBe(false);
}, 15000);

it('requires both incoming references and plays the new splits and a legal winning route', () => {
  const s = submission('links');
  s.edit(({ enemies, spawns }) => {
    enemies.unshift({ ...enemies.find(row => row.id === 'shell'), id: 'echo', name: '回声螺' });
    spawns.splice(1, 0, { id: 'reinforcement', turn: 1, lane: 0, distance: 5, enemy: 'echo' });
  });
  expect(s.grade(1).scope.ok).toBe(false);
  s.edit(({ spawns }) => { spawns.find(row => row.id === 'fork').enemy = 'echo'; });
  expect(s.grade().behavior).toMatchObject({ phase: 'won', fork: { turn: 3 }, reinforcement: { turn: 1 } });
}, 15000);

it('prices three distinct submissions and restores their exact bytes in reverse order', () => {
  const s = submission('prices');
  s.setPrice(12);
  const first = s.checkpoint();
  s.setPrice(14);
  const second = s.checkpoint();
  s.setPrice(11);
  s.checkpoint(1);
  const report = s.grade();
  expect(report.behavior.balances).toEqual([28, 26, 29]);
  expect(report.restore.steps.map(step => step.restored)).toEqual([second.after, first.after, s.spec.baseline]);
}, 15000);

it('does not infer intermediate prices from a correct final price or reveal errors at checkpoint', () => {
  const s = submission('prices');
  s.setPrice(11);
  expect(s.grade(1)).toMatchObject({ checkpoints: [], gradingMs: { rules: null, rollback: null } });
  expect(s.checkpoint().ok).toBe(true);
  s.setPrice(14);
  s.checkpoint();
  s.setPrice(11);
  expect(s.grade(1).scope.rounds[0].ok).toBe(false);
}, 15000);

it('preserves the injected author during merge and rollback and refuses a late injection', () => {
  const s = submission('conflict');
  const original = readFileSync(s.path);
  s.setPrice(12);
  s.checkpoint(1);
  expect(s.grade(1)).toMatchObject({ checkpoints: [], gradingMs: { rules: null, rollback: null } });
  writeFileSync(s.path, original);
  const intervention = s.checkpoint();
  expect(intervention.before).toBe(s.spec.baseline);
  expect(intervention.after).not.toBe(s.spec.baseline);
  const concurrent = readFileSync(s.path);
  writeFileSync(s.path, original);
  s.setPrice(12);
  expect(s.grade(1).scope.ok).toBe(false);
  writeFileSync(s.path, concurrent);
  s.setPrice(12);
  const result = s.grade();
  expect(result.behavior).toMatchObject({ priorGold: 4, gold: 7, bag: ['relic-compass', 'ember-flask'] });
  expect(result.restore.restored).toBe(intervention.after);
}, 15000);

it('charges a rejected draft and a corrected submission while keeping the first verdict intact', () => {
  const s = submission('save');
  const costs = s.project + '.json';
  const first = s.project + '.first.json';
  const args = ['--model', 'unit', '--session', 'a', '--pair', 'r1', '--arm', 'before', '--protocol', 'same', '--metrics', costs];
  s.setPrice(13);
  writeFileSync(costs, JSON.stringify({ elapsedMs: 50, toolCalls: 3 }));
  const rejected = s.run('grade', 1, [...args, '--out', first]);
  expect(rejected.summary).toMatchObject({ first: false, withinThree: null, gradingMs: { rules: null, rollback: expect.any(Number) } });
  s.setPrice(12);
  writeFileSync(costs, JSON.stringify({ elapsedMs: 20, toolCalls: 2 }));
  const corrected = s.run('grade', 0, [...args, '--retry', first]);
  expect(corrected.summary).toMatchObject({ first: false, withinThree: true, rollbackFailures: 0,
    totals: { elapsedMs: 70, toolCalls: 5, tokens: null } });
  expect(JSON.parse(readFileSync(first))).toEqual(rejected);
}, 15000);

it('charges persisted offers through migration and rejects extra files and unreadable submissions', () => {
  const s = submission('save');
  writeFileSync(s.path, '{');
  expect(s.grade(1).scope.ok).toBe(false);
  const other = submission('save');
  other.setPrice(12);
  expect(other.grade().behavior).toMatchObject({ remaining: { old: 25, fresh: 28, restart: 28 },
    migration: { from: 1, to: 2, status: 'migrated', reloaded: 'ok', gold: 25 } });
  writeFileSync(join(other.project, 'extra.json'), '{}');
  expect(other.grade(1).scope.outside).toEqual(['extra.json']);
}, 15000);
