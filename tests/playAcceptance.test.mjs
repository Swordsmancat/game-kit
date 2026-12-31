import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters } from '@game-kit/game-cli';
import { linkEvidence } from '../scripts/play-evidence/acceptance.mjs';
import { readJson, saveJson, sealRun } from '../scripts/play-evidence/evidence.mjs';

const game = 'rail-breach';
const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
function prepare(goals) {
  const dir = mkdtempSync(join(tmpdir(), 'linked-audit-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const res = cli.dispatch({ game, command: 'audit', goals, strict: true, searchBudget: 0, artifactDir: dir });
  const audit = res.artifacts.auditReport;
  return { dir, args: { audit, seed: 101, intent: '保留撞击方向的选择', action: '向右冲撞',
    expect: '产生连锁', counterexample: '原地等待' } };
}

it('links only the selected external game’s active decision, never an unadopted preference', () => {
  const { dir, args } = prepare(['solvability']);
  const project = join(dir, 'game');
  mkdirSync(join(project, '.local/design-memory'), { recursive: true });
  for (const file of ['package.json', 'src/dev/adapter.ts']) cpSync(join('games', game, file), join(project, file));
  const chosen = { id: 'aim', project: game, topic: '撞击方向', kind: 'confirmed', origin: 'user', text: '保留方向选择',
    source: '选稿', version: '1', reason: '方便连锁' };
  const near = { ...chosen, id: 'near', kind: 'observation', text: '第二张更接近，尚未选定' };
  saveJson(join(project, '.local/design-memory', game + '.json'), [chosen, near]);
  expect(linkEvidence(cli, { ...args, project, decision: chosen.id }, []).handoff.decision).toEqual(chosen);
  expect(() => linkEvidence(cli, { ...args, project, decision: near.id }, [])).toThrow(/有效决定/);
});

function record(steps) {
  return cli.dispatch({ game, command: 'execute', includeRepro: true,
    plan: { scenario: 'standard', seed: 101, steps: steps.map(action => ({ action })) } }).data.repro;
}

it('keeps the strict audit and unresolved scope when a route is absent, incomplete, altered or obsolete', () => {
  const { dir, args } = prepare(['solvability', 'battleReadability']);
  const audit = readJson(args.audit);
  const missing = linkEvidence(cli, args, []);
  expect(missing.audit).toEqual(audit);
  expect(missing.audit.ok).toBe(false);
  expect(missing.uncovered.map(row => row.id)).toEqual(expect.arrayContaining(['solvability.route', 'battleReadability.pair']));
  const partial = cli.dispatch({ game, command: 'verify.playable', artifactDir: dir,
    record: record([{ kind: 'ram', dir: 'right' }]) });
  const playable = partial.artifacts.playableReport;
  const linked = linkEvidence(cli, { ...args, playable }, []);
  expect(linked.evidence.playable.verified).toBe(false);
  expect(linked.uncovered.map(row => row.id)).toEqual(expect.arrayContaining(['solvability.standard', 'scope.otherSeeds']));
  const original = readJson(playable);
  for (const [change, reason] of [
    [{ source: 'manual' }, /来源/], [{ gameVersion: 'expired' }, /VERSION_MISMATCH/],
    [{ record: { ...original.record, seed: 202 } }, /START_MISMATCH/],
    [{ levels: [{ level: 'standard', status: 'verified-win' }] }, /重验/],
  ]) {
    writeFileSync(playable, JSON.stringify({ ...original, ...change }));
    const result = linkEvidence(cli, { ...args, playable }, []);
    expect(result.evidence.playable).toBeUndefined();
    expect(result.uncovered).toContainEqual({ id: 'solvability.route', next: expect.stringMatching(reason) });
    expect(result.audit).toEqual(audit);
  }
});

function makePair(dir, delivery, { errors = [], schedule } = {}) {
  const start = record([]);
  return ['manual', 'auto'].map((source, i) => {
    const path = join(dir, source);
    mkdirSync(path);
    saveJson(join(path, 'start.json'), start);
    saveJson(join(path, 'replay.json'), record([i ? { kind: 'end_turn' } : { kind: 'ram', dir: 'right' }]));
    const failures = i ? errors : [];
    saveJson(join(path, 'timeline.json'), { inputs: [{ ms: 10, type: 'click' }], durationMs: 350,
      observations: [{ ms: 50, throughStep: 1 }], script: i ? [{ click: 'wait' }] : undefined,
      ...(delivery && { device: { viewport: { width: 800, height: 450 } }, delivery, errors: failures,
        schedule: i ? schedule ?? [{ step: 1, startedMs: 0, armedMs: 5, finishedMs: 12 }] : undefined }) });
    // Two EBML video blocks, no audio track. This fixture only tests provenance and missing evidence.
    writeFileSync(join(path, 'play.webm'), Buffer.from('18538067a31654ae6b88ae86d781018381011f43b67591e78164a38581fff68000a3858100d48000', 'hex'));
    sealRun(path, { format: delivery ? 2 : 1, source, game, errors: failures });
    saveJson(join(path, 'feedback.json'), { source: 'self-report', text: 'private test sentinel' });
    return path;
  });
}

it('compares a common start without attributing automation or feedback to a player', () => {
  const { dir, args } = prepare(['choiceConsequences', 'beatSync']);
  const dirs = makePair(dir);
  const result = linkEvidence(cli, args, dirs);
  expect(result.linked).toBe(false);
  expect(result.evidence.pair.delivery.status).toBe('unverified');
  expect(result.uncovered.map(row => row.id)).toContain('pair.delivery');
  expect(result.evidence.pair).toMatchObject({ sameFinalState: false, sameRuleInputs: false,
    captures: [{ source: 'manual' }, { source: 'auto' }] });
  expect(result.uncovered.map(row => row.id)).toEqual(expect.arrayContaining(['beatSync.audio', 'choiceConsequences.review']));
  expect(result.evidence.feedback).toEqual([]);
  const consented = linkEvidence(cli, { ...args, 'feedback-consented': true }, dirs);
  expect(consented.evidence.feedback).toMatchObject([{ source: 'self-report', path: join(dirs[0], 'feedback.json') }]);
  expect(JSON.stringify(consented)).not.toContain('private test sentinel');
  const mismatch = linkEvidence(cli, { ...args, seed: 202 }, dirs);
  expect(mismatch.evidence.pair).toBeUndefined();
  expect(mismatch.uncovered).toContainEqual({ id: 'choiceConsequences.pair', next: expect.stringMatching(/START_MISMATCH/) });
  const stale = linkEvidence(cli, { ...args, seed: 999 }, dirs);
  expect(stale.uncovered.map(row => row.id)).toContain('audit.scope');
});

it('rechecks the files behind two old recordings even when their rules and both recordings still match', () => {
  const { dir, args } = prepare(['choiceConsequences']);
  const assets = mkdtempSync(join(import.meta.dirname, 'play-assets-'));
  onTestFinished(() => rmSync(assets, { recursive: true, force: true }));
  const css = 'body{color:red}';
  const sourceSha256 = createHash('sha256').update(css).digest('hex');
  const path = `tests/${basename(assets)}/theme.css`;
  const file = join(assets, 'theme.css');
  writeFileSync(file, css);
  const dirs = makePair(dir, { kind: 'vite-dev', unresolved: 0, resources: [{ path, sourceSha256, responses: [sourceSha256] }] });
  const current = linkEvidence(cli, args, dirs);
  expect(current.linked).toBe(true);
  expect(current.evidence.pair.delivery).toMatchObject({ status: 'same', release: 'unverified' });
  expect(current.handoff).toMatchObject({ intent: args.intent, expect: args.expect,
    coverage: [{ goal: 'choiceConsequences', status: 'needs-human' }] });
  const samples = join(dir, 'measurements.json');
  saveJson(samples, { build: 'not-an-identity', actions: ['wait', 'ram'], budget: 1,
    objective: { metric: 'success', direction: 'max', threshold: 1 },
    samples: [{ id: 'failed', cohort: 'first', situations: [], reason: 'lost early' }] });
  const optional = linkEvidence(cli, { ...args, 'decision-samples': [samples] }, dirs);
  expect(optional.linked).toBe(true);
  expect(optional.handoff.diagnostics[0]).toMatchObject({ association: { status: 'unbound' },
    cohorts: [{ counts: { unreached: 1, comparable: 0 } }] });
  expect(optional.uncovered.map(gap => gap.id)).toContain('diagnostic.0');
  const trial = join(dir, 'trial.json');
  saveJson(trial, { build: 'rail', target: 'ram', clock: 'simulation', runs: [
    { id: 'miss', source: 'normal', cohort: 'first', complete: true, reached: false, durationMs: 0, events: [], reason: 'lost' },
  ] });
  const external = linkEvidence(cli, { ...args, 'fun-lab': [trial] }, dirs);
  expect(external.linked).toBe(true);
  expect(external.handoff.diagnostics[0]).toMatchObject({ kind: 'fun-lab', association: { status: 'unbound' },
    cohorts: [{ started: 1, reached: 0, withPayoff: 0, withBurst: null }] });
  expect(external.uncovered.map(gap => gap.id)).toContain('diagnostic.0');
  expect(external.handoff.coverage[0].status).toBe('needs-human');
  const unknown = linkEvidence(cli, { ...args, require: ['speed'] }, dirs);
  expect(unknown.linked).toBe(false);
  expect(unknown.uncovered.map(gap => gap.id)).toContain('pair.speed');
  expect(unknown.handoff.coverage[0].status).toBe('uncovered');
  expect(() => linkEvidence(cli, { ...args, require: ['anything'] }, dirs)).toThrow(/require/);
  writeFileSync(file, 'body{color:tan}');
  const stale = linkEvidence(cli, args, dirs);
  expect(stale.audit).toEqual(current.audit);
  expect(stale.linked).toBe(false);
  expect(stale.evidence.pair.delivery).toMatchObject({ recorded: 'same', status: 'changed',
    current: [{ current: 'changed', changed: [path] }, { current: 'changed', changed: [path] }] });
  expect(stale.handoff.coverage[0].status).toBe('mismatch');
  rmSync(file);
  expect(linkEvidence(cli, args, dirs).evidence.pair.delivery.status).toBe('unverified');
});

it.each([
  [{ errors: ['page error'] }, /RUN_FAILED/],
  [{ schedule: [] }, /RUN_INCOMPLETE/],
  [{ schedule: [{ step: 1, startedMs: 0, armedMs: 5 }] }, /RUN_INCOMPLETE/],
  [{ schedule: [{ step: 1, startedMs: 0, armedMs: 5, finishedMs: 12, error: 'timeout' }] }, /RUN_INCOMPLETE/],
])('keeps a failed or interrupted run out of acceptance despite valid final checkpoints %j', (failure, reason) => {
  const { dir, args } = prepare(['choiceConsequences']);
  const dirs = makePair(dir, { kind: 'vite-dev', unresolved: 1, resources: [] }, failure);
  const result = linkEvidence(cli, args, dirs);
  expect(result.linked).toBe(false);
  expect(result.evidence.pair).toBeUndefined();
  expect(result.uncovered).toContainEqual({ id: 'choiceConsequences.pair', next: expect.stringMatching(reason) });
});

it('rejects a copied recording and a changed manifest even with two different paths', () => {
  const { dir, args } = prepare(['choiceConsequences']);
  const [first, second] = makePair(dir, { kind: 'vite-dev', unresolved: 1, resources: [] });
  const copy = join(dir, 'copy');
  cpSync(first, copy, { recursive: true });
  const duplicate = linkEvidence(cli, args, [first, copy]);
  expect(duplicate.uncovered).toContainEqual({ id: 'choiceConsequences.pair', next: expect.stringMatching(/同一份录制/) });
  const path = join(second, 'manifest.json');
  const manifest = readJson(path);
  manifest.delivery.unresolved = 0;
  writeFileSync(path, JSON.stringify(manifest));
  const changed = linkEvidence(cli, args, [first, second]);
  expect(changed.evidence.pair).toBeUndefined();
  expect(changed.uncovered).toContainEqual({ id: 'choiceConsequences.pair', next: expect.stringMatching(/实机资源/) });
});
