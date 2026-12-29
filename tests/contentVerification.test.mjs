import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { baseline, edits, root, temporary } from '../scripts/authoring-bench/projects.mjs';
import { tasks } from '../scripts/authoring-bench/tasks.mjs';
import { digest } from '../scripts/play-evidence/measurements.mjs';
import { verificationPlan } from '../scripts/content-verification/plan.mjs';
import { planProjectRoutes } from '../scripts/content-verification/project-routes.mjs';

const browser = it.runIf(process.platform === 'win32' || process.env.E2E_CHANNEL);
const read = path => JSON.parse(readFileSync(path, 'utf8'));
function run(input) {
  const result = spawnSync(process.execPath, [join(root, 'scripts/content-verification/index.mjs')], {
    input: JSON.stringify(input), encoding: 'utf8', timeout: 25000,
  });
  expect(result.status, result.stderr || result.error?.message).toBe(0);
  return JSON.parse(result.stdout);
}

function fixture(task, mutate, verify) {
  const { files } = baseline(task);
  const { game, document: source } = tasks[task];
  const before = JSON.parse(files.get(source));
  const after = structuredClone(before);
  const changes = [];
  const update = (table, patch) => {
    const rows = after.tables[table];
    const index = rows.findIndex(row => row.id === patch.id);
    const row = { ...rows[index], ...patch };
    changes.push({ step: changes.length + 1, table, id: row.id, before: rows[index], after: row });
    if (index < 0) rows.push(row);
    else rows[index] = row;
  };
  const overrides = mutate(update, files, after);
  const bytes = JSON.stringify(after);
  files.set(source, bytes);
  // These workspace games import peers such as pixi.js from the workspace, not the OS temp directory.
  temporary(files, project => {
    const report = run({ root: project, game, source, revision: digest(bytes), changes, before, after, affected: [], ...overrides });
    try {
      expect(readFileSync(join(project, source), 'utf8')).toEqual(bytes);
      expect(report.evidence.startsWith(project)).toBe(false);
      expect(read(report.evidence)).toMatchObject(report);
      expect(report.checks.map(check => check.id)).toEqual(verificationPlan(game, overrides?.changes ?? changes, overrides?.affected, overrides?.direct));
      const evidence = id => read(report.checks.find(check => check.id === id).evidence);
      verify(report, evidence);
    } finally {
      if (report.evidence) rmSync(dirname(report.evidence), { recursive: true, force: true });
    }
  });
}

describe('registered post-commit checks', () => {
  it('scopes checks to changed fields and linked rows, without guessing for other projects or paths', () => {
    const price = [{ table: 'items', id: 'ember-flask', before: { cost: 20 }, after: { cost: 23 } }];
    const checks = verificationPlan('p1-2d-outpost', price);
    expect(checks).toContain('shop.purchase');
    expect(checks).not.toContain('shop.audio');
    expect(checks).not.toContain('shop.unlock');
    expect(verificationPlan('p1-2d-outpost', price, [{ table: 'items', id: 'aegis-plate' }])).toContain('shop.unlock');
    expect(verificationPlan('other', price)).toEqual([]);
    for (const game of ['other', 'p1-2d-outpost']) {
      expect(run({ game, changes: price, source: 'different.json' })).toMatchObject({ status: 'unverified', passed: 0, unverified: 1 });
    }
  });

  it('checks only final changes, keeping distinct numeric and text keys and not mutating the approved steps', () => {
    const original = { cost: 13 }, sale = { cost: 11 };
    const edit = (id, before, after) => ({ table: 'items', id, before, after });
    const reverted = [edit(7, original, sale), edit('temp', undefined, sale), edit(7, sale, original), edit('temp', sale, undefined)];
    const sold = edit('7', original, sale);
    const routes = { keys: { items: 'sku' }, fields: { items: { cost: ['buy'] } },
      create: { items: ['add'] }, remove: { items: ['remove'] }, requires: { buy: ['quote'] } };
    expect(verificationPlan('p1-2d-outpost', reverted)).toEqual([]);
    expect(planProjectRoutes(routes, reverted).plan).toEqual([]);
    const batch = [reverted[0], sold, ...reverted.slice(1), edit('new', undefined, original), edit('old', sale, undefined)];
    const expected = structuredClone(batch);
    expect(planProjectRoutes(routes, batch)).toMatchObject({ plan: ['source.revision', 'quote', 'buy', 'add', 'remove'],
      reasons: [{ id: '7', field: 'cost' }, { id: 'new', operation: 'create' }, { id: 'old', operation: 'remove' }] });
    expect(verificationPlan('p1-2d-outpost', batch)).toEqual(verificationPlan('p1-2d-outpost', [sold, ...batch.slice(-2)]));
    expect(batch).toEqual(expected);
  });

  it('rejects later edits and unauthorized changes even with a matching hash', () => {
    for (const stale of [true, false]) fixture('price', (update, files, after) => {
      update('items', { id: 'relic-compass', cost: 16 });
      if (stale) return { revision: '0'.repeat(64) };
      after.tables.items[1].cost++;
    }, report => {
      expect(report).toMatchObject({ status: 'failed', passed: 0, failed: 1 });
      expect(report.checks[0]).toMatchObject({ id: 'source.revision', status: 'failed' });
      expect(report.checks.slice(1).every(check => check.status === 'unverified')).toBe(true);
    });
  });

  browser('replays the prior save, charges a non-fixture price and observes the newly unlocked item and purchase cue', () => {
    fixture('unlock', update => {
      update('items', { id: 'relic-compass', cost: 14 });
      update('items', { id: 'relic-compass', cost: 17 });
      update('items', edits.unlock.rows[0]);
    }, (report, evidence) => {
      expect(report.status, JSON.stringify(report.checks)).toBe('passed');
      expect(evidence('shop.old-save').samples).toContainEqual(expect.objectContaining({
        id: 'relic-compass', saved: expect.objectContaining({ cost: 15 }), restarted: expect.objectContaining({ cost: 17 }),
      }));
      expect(evidence('shop.purchase').samples.find(sample => sample.item === 'lunar-dial').state).toMatchObject({ gold: 4, bag: ['relic-compass', 'lunar-dial'] });
      expect(evidence('shop.audio').samples.find(sample => sample.cue).peak).toBeGreaterThan(0);
      const { icon } = evidence('shop.icon').samples.find(sample => sample.asset);
      expect(icon.opaquePixels).toBeGreaterThan(0);
      expect(icon.transparentEdges).toBeGreaterThanOrEqual(icon.edgePixels * .9);
      expect(report.timings.playMs).toBeGreaterThan(0);
      expect(evidence('ui.viewports').samples).toContainEqual({ reusedOpening: true });
      expect(evidence('shop.purchase').samples).toContainEqual({ reusedOpening: true, runs: 1 });
      expect(evidence('save.migration').samples).toContainEqual(expect.objectContaining({
        from: 1, to: 2, bag: ['relic-compass', 'ember-flask'], reloaded: 'ok',
      }));
      expect(evidence('save.migration').samples).toContainEqual({ label: 'future', status: 'incompatible_future', overwritten: false });
      expect(report.timings).toMatchObject({ entries: 4, reuses: 2, launches: 1 });
    });
  }, 30000);

  browser('plays a legal winning route, measures actual damage and follows the split through child death', () => {
    fixture('enemy', update => {
      update('weapons', { id: 'tide', attack: 112 });
      update('enemies', { id: 'skiff', ...edits.enemy.changes });
      update('spawns', edits.level.rows[0]);
    }, (report, evidence) => {
      expect(report.status, JSON.stringify(report.checks)).toBe('passed');
      const shots = evidence('combat.split').samples.filter(sample => sample.shot);
      expect(shots[0].next.enemies[0].hp).toBe(68);
      expect(shots[1].next.enemies.filter(ship => ship.enemy === 'shard').map(ship => ship.lane)).toEqual([0, 2]);
      expect(shots[2].next.events).toContainEqual({ kind: 'kill', id: 'first/0' });
      expect(evidence('level.win').samples.some(sample => sample.next?.phase === 'won')).toBe(true);
      expect(report.timings.entries).toBe(1);
      const openings = ['combat.damage', 'combat.split', 'level.win', 'ui.viewports'].flatMap(id =>
        evidence(id).samples.filter(s => s.start).map(s => s.start));
      expect(evidence('combat.damage').samples).toContainEqual(expect.objectContaining({ enemyId: 'skiff', evidenceCheck: 'combat.split' }));
      expect(new Set(evidence('combat.combo').samples.filter(s => s.ability).map(s => s.ability))).toEqual(new Set(['bell', 'flare']));
      expect(evidence('level.defeat').samples.some(s => s.blocked?.phase === 'lost')).toBe(true);
      const loss = evidence('level.defeat').samples;
      const restart = loss.findIndex(s => s.restarted);
      expect(restart).toBeGreaterThan(0);
      expect(loss.slice(restart).find(s => s.shot).next.turn).toBe(1);
      expect(report.timings.routeReuses).toBe(1);
      for (const start of openings) expect(start).toEqual(openings[0]);
    });
  }, 30000);

  browser('catches an out-of-order split shared by the browser and the freshly loaded rules', () => {
    fixture('enemy', (update, files) => {
      update('enemies', { id: 'skiff', ...edits.enemy.changes });
      const path = 'src/core/game.ts';
      files.set(path, files.get(path).toString().replace("events.push({ kind: 'split', id });",
        "events.splice(events.length - 1, 0, { kind: 'split', id });"));
    }, (report, evidence) => {
      expect(report.status).toBe('failed');
      expect(evidence('combat.split')).toMatchObject({ status: 'failed', reason: expect.stringContaining('按序') });
    });
  }, 30000);

  browser('rejects a migration that loses sold flags independently of current purchases', () => {
    fixture('price', (update, files) => {
      update('items', { id: 'relic-compass', cost: 12 });
      const path = 'src/core/saveMigration.ts';
      files.set(path, files.get(path).toString().replace('sold: Boolean(rec.sold)', 'sold: false'));
    }, (report, evidence) => {
      expect(report.status).toBe('failed');
      expect(evidence('save.migration').status).toBe('failed');
      expect(evidence('shop.purchase').status).toBe('passed');
    });
  }, 30000);

  browser('reports missing combination coverage instead of silently passing a removed ability', () => {
    fixture('enemy', (update, files, after) => {
      const list = after.tables.weapons;
      const [before] = list.splice(list.findIndex(row => row.id === 'flare'), 1);
      return { changes: [{ table: 'weapons', id: before.id, before }] };
    }, (report, evidence) => {
      expect(report.status).toBe('unverified');
      expect(evidence('combat.combo')).toMatchObject({ status: 'unverified', reason: expect.stringContaining('流火') });
      expect(evidence('level.win').status).toBe('passed');
    });
  }, 30000);

  browser('detects an opaque matte even with the selected icon and unchanged SVG paths', () => {
    fixture('price', (update, files) => {
      update('items', { id: 'relic-compass', icon: 'sprites/outpost-hull.png' });
      const path = 'src/ui/shopMedia.ts';
      files.set(path, files.get(path).toString().replace('${shapes}', '<rect width="24" height="24" fill="black"/>${shapes}'));
    }, (report, evidence) => {
      expect(report.status).toBe('failed');
      expect(evidence('shop.icon')).toMatchObject({ status: 'failed', reason: expect.stringContaining('透明边缘') });
      expect(evidence('ui.viewports')).toMatchObject({ status: 'passed' });
      expect(report.timings.entries).toBe(2);
    });
  }, 30000);
  browser('fails on stale visible feedback despite a current catalog, hash and normal combat state', () => {
    fixture('ui', (update, files) => {
      update('feedback', { id: 'hit', ...edits.ui.changes });
      files.set('src/main.ts', files.get('src/main.ts').toString().replace('get(\'feedback\').textContent = state.feedback;',
        `get('feedback').textContent = state.feedback.replace('直击', '命中');`));
    }, (report, evidence) => {
      expect(report).toMatchObject({ status: 'failed', failed: 1 });
      const ui = evidence('ui.viewports');
      expect(ui).toMatchObject({ status: 'failed', actual: '潮矛 · 命中 100', expected: '潮矛 · 直击 100' });
      expect(ui.samples.some(sample => sample.image)).toBe(true);
    });
  }, 30000);
});
