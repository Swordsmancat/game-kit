import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { freezePair, revealPair, studyPlan } from '../scripts/authoring-bench/judgment/evaluate.mjs';

const plan = { issueId: 'wing', mode: 'select', scope: 'gameplay', prompt: '选出想保留的操作', group: 'shore',
  split: 'holdout', calibrationGroups: ['forest'] };
const study = { plan, packetSha256: 'p', order: ['B', 'A'], files: { A: 'x', B: 'y' } };
const response = (session, pick) => ({ session, pick, packetSha256: 'p', model: 'same', protocol: 'one-turn',
  reason: 'can use the wings', preserve: 'turning', disconfirm: 'works standing still' });
const vote = (pick, a, b) => ({ packetSha256: 'p', consented: true, pick, distinct: true,
  A: { seen: true, keep: a }, B: { seen: true, keep: b } });

it('separates a corrected pick from an explicit false rejection and an abstention', () => {
  const before = response('left', 'none'), after = response('right', 'B');
  const trials = freezePair(study, before, after);
  expect(revealPair(study, trials, vote('B', true, true))).toMatchObject({ change: 'corrected',
    before: { missed: ['A', 'B'] }, after: { missed: [], recommendedRejected: [] } });
  expect(revealPair(study, trials, vote('none', false, false))).toMatchObject({ change: 'introduced', anyKept: false,
    after: { recommendedRejected: ['B'] } });
  expect(revealPair(study, trials, vote('both', true, true))).toMatchObject({ preference: 'both', anyKept: true });
  const partial = vote('unknown', false, null);
  partial.B.seen = false;
  partial.distinct = null;
  expect(revealPair(study, trials, partial)).toMatchObject({ change: 'unresolved', anyKept: null, after: { matches: null } });
  expect(() => revealPair(study, trials, { ...partial, pick: 'none' })).toThrow(/未看完/);
  expect(() => revealPair(study, trials, { ...partial, consented: false })).toThrow(/反馈/);
  expect(() => revealPair(study, trials, vote('both', true, false))).toThrow(/矛盾/);
  expect(() => revealPair(study, trials, { ...partial, packetSha256: 'other' })).toThrow(/材料/);
  const decline = freezePair(study, before, response('right', 'unknown'));
  expect(revealPair(study, decline, vote('A', true, false))).toMatchObject({ change: 'unresolved', after: { missed: [] } });
});

it('rejects reused holdouts, non-independent trials, and changes of budget or material', () => {
  expect(() => studyPlan({ ...plan, group: 'forest' })).toThrow(/留出/);
  const a = response('a', 'A'), b = response('b', 'B');
  for (const patch of [{ model: 'other' }, { protocol: 'longer' }, { session: 'a' }, { packetSha256: 'other' }, { rejected: ['B'] }]) {
    expect(() => freezePair(study, a, { ...b, ...patch })).toThrow(/独立|不匹配|矛盾/);
  }
});

it('attributes creation preference after unblinding and keeps a repair separate from a regression', () => {
  const works = { ...study, plan: studyPlan({ ...plan, mode: 'create' }) };
  const a = { ...response('a'), attempts: 2, workSha256: 'y', metrics: { elapsedMs: 30 } };
  const b = { ...response('b'), attempts: 1, workSha256: 'x' };
  const trials = freezePair(works, a, b);
  const ballot = vote('A', true, false);
  expect(revealPair(works, trials, ballot)).toMatchObject({ preferredArm: 'after', before: { keep: false, attempts: 2 },
    after: { keep: true, metrics: { elapsedMs: null } } });
  expect(revealPair(works, trials, { ...ballot, distinct: false }).preferredArm).toBe('unknown');
  const repair = { ...study, files: { ...study.files, original: 'orig' },
    plan: studyPlan({ ...plan, mode: 'revise', fix: '主攻命中可辨', protect: '收翼姿势' }) };
  expect(() => freezePair(repair, { ...a, originalSha256: 'other' }, b)).toThrow(/底稿/);
  const revisions = freezePair(repair, { ...a, originalSha256: 'orig' }, { ...b, originalSha256: 'orig' });
  const observed = { ...ballot, original: { seen: true, keep: false, fix: false, protect: true, evidence: '转向时收翼，命中受挡' },
    A: { ...ballot.A, fix: true, protect: false, evidence: '能见命中但收翼动作消失' },
    B: { ...ballot.B, fix: false, protect: null, evidence: '仍看不到命中' } };
  expect(revealPair(repair, revisions, observed)).toMatchObject({ preferredArm: 'after', after: { repaired: true, regression: true },
    before: { repaired: false, regression: null } });
  observed.original.protect = null;
  expect(revealPair(repair, revisions, observed).after.regression).toBeNull();
});

it('isolates materials and refuses a replaced file or mismatched freeze receipt through the production CLI', () => {
  const dir = mkdtempSync(join(tmpdir(), 'judge-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const put = (file, content) => {
    const path = join(dir, file);
    writeFileSync(path, typeof content === 'string' ? content : JSON.stringify(content));
    return path;
  };
  const run = (...args) => {
    const result = spawnSync(process.execPath, ['scripts/authoring-bench/index.mjs', 'judgment', ...args], { encoding: 'utf8' });
    if (result.status !== 0) throw new Error(result.stderr);
    return JSON.parse(result.stdout);
  };
  const out = join(dir, 'study');
  const { privateSha256, packetSha256 } = run('prepare', put('plan.json', plan), out,
    put('old.txt', '进水时收翼'), put('new.txt', '转向时收翼'));
  const packet = readFileSync(join(out, 'blind', 'task.json'), 'utf8');
  expect(packet).not.toMatch(/shore|forest|old.txt|new.txt|before|after|order/);
  const left = put('l.json', { ...response('old', 'A'), packetSha256 });
  const right = put('r.json', { ...response('new', 'none'), packetSha256 });
  const { freezeSha256 } = run('freeze', out, privateSha256, left, right);
  const ballot = put('vote.json', { ...vote('none', false, false), packetSha256 });
  expect(run('reveal', out, freezeSha256, ballot)).toMatchObject({ change: 'corrected', anyKept: false });
  expect(() => run('reveal', out, 'wrong', ballot)).toThrow(/摘要/);
  put('study/blind/A.txt', '不同作品');
  expect(() => run('reveal', out, freezeSha256, ballot)).toThrow(/作品已变更/);
}, 15000);
