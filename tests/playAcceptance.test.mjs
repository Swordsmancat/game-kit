import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

it('compares a common start without attributing automation or feedback to a player', () => {
  const { dir, args } = prepare(['choiceConsequences', 'beatSync']);
  const start = record([]);
  const dirs = ['manual', 'auto'].map((source, i) => {
    const path = join(dir, source);
    mkdirSync(path);
    saveJson(join(path, 'start.json'), start);
    saveJson(join(path, 'replay.json'), record([i ? { kind: 'end_turn' } : { kind: 'ram', dir: 'right' }]));
    saveJson(join(path, 'timeline.json'), { inputs: [{ ms: 10, type: 'click' }], durationMs: 350,
      observations: [{ ms: 50, throughStep: 1 }], script: i ? [{ click: 'wait' }] : undefined });
    // Two EBML video blocks, no audio track. This fixture only tests provenance and missing evidence.
    writeFileSync(join(path, 'play.webm'), Buffer.from('18538067a31654ae6b88ae86d781018381011f43b67591e78164a38581fff68000a3858100d48000', 'hex'));
    sealRun(path, { format: 1, source, game, errors: [] });
    saveJson(join(path, 'feedback.json'), { source: 'self-report', text: 'private test sentinel' });
    return path;
  });
  const result = linkEvidence(cli, args, dirs);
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
