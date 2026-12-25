import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { runRetestCommand } from '../scripts/play-evidence/persona-retest.mjs';

// Synthetic evidence only. Step 1 is a move, absent from the deliberate decisions.
const id = 'first-time-novice';
const other = 'architect-optimizer';
const fix = { id: 'menu-entry', kind: 'fix', personaIds: [id], stage: 'opening', target: '入口', expectation: '打开面板', matchedExpectation: true };
const strength = { ...fix, id: 'scene-preview', kind: 'protect', target: '场景', expectation: '出现预览' };
const runtime = { model: 'test-model', effort: 'high' };

function input(stepIndex, { stage, target, expectation }, matchedExpectation) {
  return { stepIndex, elapsedMs: stepIndex * 100, action: { kind: 'click', x: 30, y: 50 }, stage, target, expectation,
    observation: matchedExpectation ? '界面展开' : '画面没有变化', matchedExpectation };
}

function report(build, opened, preview = true) {
  const phase = 'blind', round = 1, evidenceSource = 'synthetic-persona';
  const roster = [id, other].map(personaId => ({ personaId, tier: 'core', originalWeight: 0.5, normalizedWeight: 0.5 }));
  const runs = roster.map(({ personaId }) => ({ personaId, phase, round, sessionId: `${build}-${personaId}`,
    trajectoryId: `frames-${build}-${personaId}`, independent: true, durationMs: 1000, stopReason: 'satisfied',
    browserVersion: '137', channel: 'bundled', profileDigest: `profile-${personaId}`, controllerDigest: 'controller',
    budget: 8, concurrency: 1, runtime, reviewRuntime: runtime, actions: 2, moves: 1, waits: 0, stages: ['opening'],
    decisions: [input(2, fix, opened), input(3, strength, preview)] }));
  const reviewsByPersona = Object.fromEntries(runs.map(({ personaId, sessionId }) => [personaId, { personaId, sessionId, evidenceSource }]));
  return structuredClone({ panelId: `panel-${build}`, genreId: 'cozy-companion', valid: true, evidenceSource, phase, round,
    conditions: { build, seed: '101', platform: 'desktop', scenario: 'new-save', prompt: 'free-play', model: runtime.model },
    protocol: { mode: 'quick', focus: '入口', roles: { play: runtime, review: runtime, analysis: runtime }, concurrency: 1, budget: 8 },
    roster, runs, reviewsByPersona, analysisRuntime: runtime, feedback: { tasks: [], protect: [] } });
}

function workspace() {
  const dir = mkdtempSync(join(tmpdir(), 'persona-retest-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const history = join(dir, 'history.jsonl');
  const out = join(dir, 'result.json');
  function save(file, data) {
    const path = join(dir, file);
    writeFileSync(path, JSON.stringify(data));
    return path;
  }
  const run = (a, b, issues = [fix], extra = []) => runRetestCommand(['--before', save('a', a), '--after', save('b', b),
    '--plan', save('plan', { issues }), '--history', history, ...extra]);
  return { run, history, out };
}

function extend(run, decision) {
  run.decisions.push(decision);
  run.actions++;
  if (!run.stages.includes(decision.stage)) run.stages.push(decision.stage);
}

describe('按事先声明的行为复测', () => {
  it('允许新版走到新阶段，按本人实际步号配对并独立显示丢失的优势', () => {
    const { run } = workspace();
    const after = report('b', true, false);
    const novice = after.runs[0];
    novice.moves++;
    novice.decisions = [input(3, fix, true), input(4, strength, false)];
    extend(novice, input(5, { ...fix, stage: 'reward' }, false));
    after.roster.reverse();
    after.runs.reverse();
    const result = run(report('a', false), after, [fix, strength]);
    expect(result.comparable).toBe(true);
    expect(result.issues).toMatchObject([
      { result: 'resolved', before: { evidence: [{ personaId: id, sessionId: `a-${id}`, stepIndex: 2, passed: false }] },
        after: { evidence: [{ personaId: id, sessionId: `b-${id}`, stepIndex: 3, passed: true, observation: '界面展开' }] } },
      { result: 'regressed', after: { evidence: [{ stepIndex: 4, passed: false }] } },
    ]);
  });

  it('按事先封存的判据和实际观察比较自由表述，不采纳无双侧复核或被替换的判据', () => {
    const { run } = workspace();
    const plan = [{ id: 'open', kind: 'fix', personaIds: [id], criterion: '首次尝试进入可操作界面' }];
    const a = report('a', false), b = report('b', true);
    for (const panel of [a, b]) {
      panel.protocol.checks = plan;
      const sessionId = panel.runs[0].sessionId;
      panel.adjudications = [{ personaId: id, sessionId, stepIndex: 2, kind: 'correct', reason: '回看原始截图' }];
      panel.assessments = [{ ...plan[0], personaId: id, sessionId, stepIndex: 2, passed: panel === b, reason: panel.runs[0].decisions[0].observation }];
    }
    b.runs[0].decisions[0].target = '看看可以做什么';
    expect(run(a, b, plan).issues[0].result).toBe('resolved');
    expect(run(a, b, [{ ...plan[0], id: 'wrong' }]).comparable).toBe(false);
    b.adjudications = [];
    expect(run(a, b, plan).issues[0].result).toBe('unverified');
    b.assessments.push(b.assessments[0]);
    expect(run(a, b, plan).comparable).toBe(false);
  });

  it('没有反馈条目也以首次操作为准，不能以重试成功遮掉首次失败', () => {
    const { run } = workspace();
    const after = report('b', false);
    extend(after.runs[0], input(4, fix, true));
    expect(run(report('a', false), after, [fix, strength]).issues.map(i => i.result)).toEqual(['persistent', 'retained']);
  });

  it('只要一个画像没有同一机会或缺少观察，就保留缺口和分母', () => {
    const { run } = workspace();
    const after = report('b', true);
    after.runs[1].decisions[0].expectation = '收起面板';
    delete after.runs[0].decisions[0].observation;
    const result = run(report('a', false), after, [{ ...fix, personaIds: [id, other] }]);
    expect(result.issues[0]).toMatchObject({ result: 'unverified', after: { planned: 2, opportunities: 1, measured: 0, passed: 0 } });
    expect(result.issues[0].after.evidence.map(e => e.reason)).toEqual([expect.stringContaining('机会'), expect.stringContaining('观察')]);
  });

  it.each(['misclick', 'misread', 'unknown'])('首次命中被复核为 %s 时仅该项缺证', kind => {
    const { run } = workspace();
    const after = report('b', true);
    after.adjudications = [{ personaId: id, stepIndex: 2, kind, reason: '复核前后帧' }];
    expect(run(report('a', false), after, [fix, strength]).issues.map(i => i.result)).toEqual(['unverified', 'retained']);
  });

  it('旧版协议未分角色记录模型时可独立比较，同版或缺轨迹时保留排除原因', () => {
    const { run } = workspace();
    const before = report('a', false), after = report('b', true);
    for (const panel of [before, after]) {
      delete panel.protocol;
      delete panel.analysisRuntime;
      for (const trial of panel.runs) {
        delete trial.runtime;
        delete trial.reviewRuntime;
        delete trial.concurrency;
      }
    }
    expect(run(before, after).issues[0].result).toBe('resolved');
    after.runs.shift();
    expect(run(before, after)).toMatchObject({ comparable: false, issues: [{ result: 'unverified' }] });
    expect(run(before, before).excluded).toContain('须比较两个不同版本');
  });

  it.each([
    ['种子', b => { b.conditions.seed = '102'; }],
    ['提示', b => { b.conditions.prompt = 'new'; }],
    ['实际模型', b => { b.runs[0].runtime = { ...runtime, model: 'wrong' }; }],
    ['并发', b => { b.runs[0].concurrency = 2; }],
    ['阶段', b => { b.phase = 'guided'; }],
    ['轮次', b => { b.round = 2; }],
    ['模式', b => { b.protocol.mode = 'focused'; }],
    ['协议', b => { delete b.protocol; }],
    ['实际思考档', b => { b.runs[0].runtime = { ...runtime, effort: 'low' }; }],
    ['实际评审', b => { delete b.runs[0].reviewRuntime; }],
    ['未知分析档', b => { b.analysisRuntime.effort = 'unknown'; }],
    ['控制器', b => { b.runs[0].controllerDigest = 'other'; }],
    ['浏览器', b => { b.runs[0].browserVersion = '138'; }],
    ['画像参数', b => { b.runs[1].profileDigest = 'changed'; }],
    ['引导', b => { b.runs[0].guideDigest = 'revealed'; }],
    ['预算', b => { b.runs[0].budget = 9; }],
    ['选择', b => { b.roster[1].tier = 'crossover'; }],
    ['缺失评审', b => { delete b.reviewsByPersona[other]; }],
    ['非主动输入', b => { b.runs[0].decisions[0].action = { kind: 'wait', ms: 1 }; }],
    ['重复步号', b => { b.runs[0].decisions[1].stepIndex = 2; }],
    ['轨迹复用', b => { b.runs[0].trajectoryId = `frames-a-${other}`; }],
    ['中断', b => { b.runs[1].captureError = 'interrupted'; }],
  ])('排除无法配对的报告（%s）', (_, change) => {
    const { run } = workspace();
    const after = report('b', true);
    change(after);
    const result = run(report('a', false), after);
    expect(result.comparable).toBe(false);
    expect(result.excluded.length).toBeGreaterThan(0);
    expect(result.issues[0].result).toBe('unverified');
  });

  it('仅在同一判据和可追溯的修复版本上认定复发，重复分析不增计历史', () => {
    const { run, history } = workspace();
    const a = report('a', false), b = report('b', true), c = report('c', false);
    const first = run(a, b);
    const original = readFileSync(history, 'utf8');
    expect(run(a, b)).toMatchObject({ appended: 0, issues: [{ entryId: first.issues[0].entryId }] });
    expect(readFileSync(history, 'utf8')).toBe(original);
    const next = run(b, c);
    expect(next.issues[0]).toMatchObject({ result: 'recurred', history: [
      { before: 'a', after: 'b', result: 'resolved' }, { before: 'b', after: 'c', result: 'recurred' },
    ] });
    expect(run(report('x', true), report('y', false)).issues[0].result).toBe('regressed');
    expect(() => run(b, c, [{ ...fix, matchedExpectation: false }])).toThrow(/判据/);
  });

  it('输出已存在时历史不变，损坏的历史也不重写', () => {
    const { run, history, out } = workspace();
    const a = report('a', false), b = report('b', true);
    run(a, b, [fix], ['--out', out]);
    const original = readFileSync(history, 'utf8');
    expect(() => run(b, report('c', false), [fix], ['--out', out])).toThrow(/EEXIST/);
    expect(readFileSync(history, 'utf8')).toBe(original);
    expect(JSON.parse(readFileSync(out, 'utf8')).issues[0].result).toBe('resolved');
    const changed = original.replace('resolved', 'regressed');
    writeFileSync(history, changed);
    expect(() => run(a, b)).toThrow(/摘要/);
    expect(readFileSync(history, 'utf8')).toBe(changed);
  });
});
