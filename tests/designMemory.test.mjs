import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { checkContractViolations, recallIssue, recurringDecisions, recurringMethods, summarizeMemory } from '../scripts/designMemory.mjs';

const decision = { project: 'jump', id: 'one', topic: '输入', kind: 'confirmed', origin: 'user',
  text: '松开即落下', reason: '方便修正落点', source: '评审第 2 条', version: '1' };
const question = { ...decision, id: 'check', text: '能看出松手效果吗？', kind: 'question', origin: 'designer' };

it('retains old decisions but never promotes automated evidence to approval', () => {
  const verified = { ...decision, id: 'check2', origin: 'simulation', kind: 'verified', supersedes: question.id };
  const next = { ...decision, id: 'two', kind: 'rejected', supersedes: decision.id };
  const result = summarizeMemory('jump', [decision, question, verified, next]);
  expect(result).toMatchObject({ decisions: [next], open: [], evidence: [verified],
    history: [{ id: 'one', replacedBy: 'two' }, { id: 'check', replacedBy: 'check2' }] });
  for (const bad of [{ ...verified, supersedes: 'one' }, { ...next, origin: 'simulation' },
    { ...next, source: ' ' }, { ...next, topic: '音效' }, { ...next, supersedes: 'unknown' }, decision]) {
    expect(() => summarizeMemory('jump', [decision, bad])).toThrow();
  }
  expect(() => summarizeMemory('jump', [decision, next, { ...next, id: 'three' }])).toThrow(/active/);
  const live = { ...question, requires: 'playtest' };
  expect(() => summarizeMemory('jump', [live, verified])).toThrow(/playtest/);
  expect(summarizeMemory('jump', [live, { ...verified, origin: 'playtest' }]).open).toEqual([]);
});

it('compares only explicit active decisions from different projects', () => {
  const a = summarizeMemory('jump', [decision, { ...decision, id: 'also' }]);
  const b = summarizeMemory('clay', [{ ...decision, project: 'clay' }]);
  expect(recurringDecisions([a])).toEqual([]);
  expect(recurringDecisions([a, b])).toMatchObject([{ text: '松开即落下' }]);
  expect(() => summarizeMemory('clay', [decision])).toThrow(/project/);
});

const issue = { ...decision, issueId: 'landing-read', scope: 'runtime-screen' };
const example = { file: 'jump.svg', goal: '认出松手后的落点', subject: 'A 整屏', camera: '侧视', size: '960x540', limits: '仅限近景' };
const recommendation = { ...issue, id: 'plan', kind: 'proposal', origin: 'designer', text: '把落点提示提前一拍',
  reason: '猜测提示出现得太晚', source: '选稿预测第 1 条' };
const choice = { ...issue, id: 'try', supersedes: 'plan', text: '试提前一拍的版本', example };
const measured = { ...issue, id: 'measure', version: '2', kind: 'verified', origin: 'inspection',
  text: '提示已提前一拍', reason: '逐帧对齐输入时间', source: '本机比对记录' };
const feedback = { ...issue, id: 'no', version: '2', kind: 'rejected', supersedes: 'try', text: '不留这版整屏',
  reason: '没说原因', example: { ...example, subject: 'B 整屏', file: 'b.svg' } };
const review = { ...recommendation, id: 'review', version: '2', text: '上次误判了时机，暂缓再改提前量',
  reason: '提示已提前，整版仍被拒绝，具体归因未知', source: '改版后复盘',
  review: { recommendation: 'plan', choice: 'try', result: 'measure', feedback: 'no' } };
const method = { procedure: '原速匿名看两版，再逐帧核对', limits: '相同机位、尺寸和输入' };

it('keeps a retrospective linked to its original sources without reviving a superseded preference', () => {
  const memory = summarizeMemory('jump', [recommendation, choice, measured, feedback, review]);
  const result = recallIssue(memory, issue.issueId, issue.scope, { available: file => file === 'b.svg' });
  expect(result).toMatchObject({ positive: null, negative: feedback, unavailable: [],
    decisions: [feedback], reviews: [review], open: [], evidence: [measured],
    history: [{ ...recommendation, replacedBy: 'try' }, { ...choice, replacedBy: 'no' }] });
  expect(memory.open).toEqual([review]);
  expect(() => summarizeMemory('jump', [recommendation, choice, { ...feedback, issueId: 'other' }])).toThrow(/issueId/);
  expect(() => summarizeMemory('jump', [recommendation, choice, { ...feedback, scope: 'concept-screen' }])).toThrow(/scope/);
});

it('requires independent, correctly scoped sources for a review and keeps designer claims separate', () => {
  const records = [recommendation, choice, measured, feedback];
  for (const wrong of [{ recommendation: 'no' }, { choice: 'plan' }, { result: 'missing' }, { feedback: 'try' }]) {
    expect(() => summarizeMemory('jump', [...records, { ...review, review: { ...review.review, ...wrong } }])).toThrow(/review/);
  }
  for (const wrong of [{ scope: 'runtime-single' }, { issueId: 'other' }, { kind: 'observation' }, { version: '1' }]) {
    expect(() => summarizeMemory('jump', [recommendation, choice, { ...measured, ...wrong }, feedback, review])).toThrow(/review/);
  }
  for (const bad of [{ ...issue, issueId: '../jump' }, { ...issue, scope: 'any' }, { ...issue, review: review.review },
    { ...recommendation, example }, { ...measured, example }, { ...issue, example: { ...example, file: '..\\other.png' } },
    { ...issue, example: { ...example, subject: ' ' } }, { ...issue, method }, { ...measured, kind: 'observation', method },
    { ...measured, method: { ...method, favorite: 'A' } }, { ...measured, method: { ...method, limits: ' ' } }]) {
    expect(() => summarizeMemory('jump', [bad])).toThrow();
  }
});

it('requires the same verified method and boundary in independent projects, without carrying the work across', () => {
  const first = { ...measured, method };
  const a = summarizeMemory('jump', [first, { ...first, id: 'again' }]);
  const other = { ...first, project: 'clay', issueId: 'heat', text: '私有素材记录', source: '本机原片' };
  const b = summarizeMemory('clay', [other]);
  expect(recurringMethods([a, a])).toEqual([]);
  for (const changes of [{ scope: 'concept-screen' }, { method: { ...method, procedure: '只看静帧' } },
    { method: { ...method, limits: '原速' } }]) {
    expect(recurringMethods([a, summarizeMemory('clay', [{ ...other, ...changes }])])).toEqual([]);
  }
  expect(recurringMethods([a, b, b])).toEqual([{ ...method, scope: 'runtime-screen', references: [
    { project: 'jump', id: 'measure' }, { project: 'jump', id: 'again' }, { project: 'clay', id: 'measure' },
  ] }]);
});

it('recalls the latest available pair for one dispute and exposes only shared methods on the CLI', () => {
  const local = mkdtempSync(join(tmpdir(), 'design-recall-'));
  function invoke(args, data) {
    const result = spawnSync(process.execPath, [resolve('scripts/design-memory.mjs'), ...args], {
      input: JSON.stringify(data), cwd: local, encoding: 'utf8', env: { ...process.env, GAME_KIT_MEMORY_DIR: local },
    });
    expect(result.status, result.stderr).toBe(0);
    return JSON.parse(result.stdout);
  }
  try {
    writeFileSync(join(local, 'jump.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><circle cx="5" cy="5" r="4"/></svg>');
    writeFileSync(join(local, 'b.svg'), '');
    const pick = { ...issue, example };
    invoke(['add', 'jump', '-'], [pick, { ...pick, id: 'front', example: { ...example, camera: '正视' } },
      { ...pick, id: 'missing', example: { ...example, file: 'missing.svg' } },
      { ...pick, id: 'empty', kind: 'rejected', example: feedback.example }, { ...pick, id: 'concept', scope: 'concept-screen' },
      { ...pick, id: 'single', scope: 'runtime-single' }, { ...pick, id: 'other', issueId: 'other' }, { ...measured, method }]);
    const args = ['recall', 'jump', issue.issueId, issue.scope];
    expect(invoke(args)).toMatchObject({ positive: { id: 'front' }, negative: null, unavailable: ['missing', 'empty'],
      decisions: [{ id: 'one' }, { id: 'front' }, { id: 'missing' }, { id: 'empty' }] });
    expect(invoke([...args, '侧视', '960x540']).positive).toEqual(pick);
    expect(invoke([...args, '侧视', '480x270']).positive).toBeNull();
    expect(invoke(['recall', 'jump', 'other', 'gameplay'])).toMatchObject({ positive: null, negative: null, decisions: [] });
    invoke(['add', 'clay', '-'], { ...measured, project: 'clay', method });
    expect(invoke(['methods', 'jump', 'clay'])).toEqual({ methods: [{ ...method, scope: issue.scope,
      references: [{ project: 'jump', id: 'measure' }, { project: 'clay', id: 'measure' }] }] });
  } finally {
    rmSync(local, { recursive: true, force: true });
  }
});

it('isolates local CLI writes and never commits a partially valid batch', () => {
  const local = mkdtempSync(join(tmpdir(), 'design-decisions-'));
  function invoke(args, data) {
    const result = spawnSync(process.execPath, ['scripts/design-memory.mjs', ...args], {
      input: JSON.stringify(data), encoding: 'utf8', env: { ...process.env, GAME_KIT_MEMORY_DIR: local },
    });
    return result.status === 0 ? JSON.parse(result.stdout) : result.stderr;
  }
  try {
    expect(invoke(['add', 'jump', '-'], decision).decisions).toEqual([decision]);
    expect(invoke(['add', 'jump', '-'], [question, decision])).toMatch(/duplicate/);
    expect(invoke(['show', 'jump'])).toMatchObject({ decisions: [decision], open: [] });
    expect(invoke(['show', 'clay']).decisions).toEqual([]);
    expect(invoke(['show', '../jump'])).toMatch(/Invalid/);
  } finally {
    rmSync(local, { recursive: true, force: true });
  }
});

function externalMemory() {
  const cwd = mkdtempSync(join(tmpdir(), 'feedback-'));
  onTestFinished(() => rmSync(cwd, { recursive: true, force: true }));
  function game(name) {
    const dir = join(cwd, name);
    mkdirSync(join(dir, 'docs/design-memory'), { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ gameKit: { id: 'jump' } }));
    return dir;
  }
  function invoke(dir, args, input, status = 0) {
    const r = spawnSync(process.execPath, [resolve('scripts/design-memory.mjs'), ...args, '--project', dir], {
      cwd, encoding: 'utf8', input: JSON.stringify(input), env: { ...process.env, GAME_KIT_MEMORY_DIR: cwd },
    });
    expect(r.status, r.stderr).toBe(status);
    return status === 2 ? r.stderr : JSON.parse(r.stdout);
  }
  return { cwd, a: game('one'), b: game('two'), invoke };
}

it('recovers a relative preference without adopting it or borrowing art from another same-ID game', () => {
  const { cwd, a, b, invoke } = externalMemory();
  const near = { ...issue, id: 'near', kind: 'observation', text: 'B 更近，两版都还不能用', reason: '未说明' };
  const adopted = { ...issue, id: 'keep', example, text: '只留原版轮廓' };
  const recall = ['recall', 'jump', issue.issueId, issue.scope];
  writeFileSync(join(a, 'docs/design-memory/jump.json'), JSON.stringify([adopted]));
  writeFileSync(join(cwd, example.file), 'wrong project');
  writeFileSync(join(b, example.file), 'other game');
  invoke(a, ['add', 'jump', '-'], [near, recommendation]);
  expect(invoke(a, recall)).toMatchObject({ evidence: [near], open: [recommendation], decisions: [adopted],
    positive: null, negative: null, unavailable: ['keep'] });
  expect(invoke(b, recall)).toMatchObject({ evidence: [], decisions: [], open: [] });
  expect(existsSync(join(cwd, 'jump.json'))).toBe(false);
  writeFileSync(join(a, example.file), '<svg/>');
  expect(invoke(a, recall).positive).toEqual(adopted);
  invoke(a, ['add', 'jump', '-'], [choice, measured, feedback, review]);
  expect(invoke(a, recall)).toMatchObject({ evidence: [near, measured], decisions: [adopted, feedback],
    positive: adopted, negative: null, reviews: [review], history: [{ id: 'plan' }, { id: 'try' }] });
  const contract = { ...issue, id: 'guard', kind: 'ux_contract', guard: { type: 'metric', path: 'height', op: '>=', value: 5 } };
  invoke(a, ['add', 'jump', '-'], contract);
  expect(invoke(a, ['contracts', 'jump']).contracts.uxContracts).toEqual([contract]);
  expect(invoke(a, ['check-contracts', 'jump', '-'], { height: 3 }, 1).ok).toBe(false);
  expect(invoke(b, ['check-contracts', 'jump', '-'], { height: 3 }).ok).toBe(true);
});

it('refuses mismatched roots, partial writes and linked material or storage outside the game', () => {
  const { a, b, invoke } = externalMemory();
  const add = ['add', 'jump', '-'];
  expect(invoke(a, ['add', 'clay', '-'], { ...decision, project: 'clay' }, 2)).toMatch(/PROJECT_MISMATCH/);
  expect(invoke(a, ['methods', 'jump', 'clay'], undefined, 2)).toMatch(/单项目/);
  expect(invoke(a, ['show', 'jump', '--project', b], undefined, 2)).toMatch(/一次/);
  symlinkSync(b, join(a, '.local'), 'junction');
  expect(invoke(a, add, decision, 2)).toMatch(/link/);
  expect(existsSync(join(b, 'design-memory'))).toBe(false);
  symlinkSync(a, join(b, 'shots'), 'junction');
  const outside = { ...issue, example: { ...example, file: 'shots/jump.svg' } };
  expect(invoke(b, add, [question, outside], 2)).toMatch(/link/);
  invoke(b, add, decision);
  expect(invoke(b, add, [question, decision], 2)).toMatch(/duplicate/);
  expect(invoke(b, ['show', 'jump'])).toMatchObject({ decisions: [decision], open: [] });
  writeFileSync(join(b, '.game-kit.json'), JSON.stringify({ slug: 'clay' }));
  expect(invoke(b, ['show', 'jump'], undefined, 2)).toMatch(/PROJECT_MISMATCH/);
});

it('enforces locked_invariant, hard_ban, and ux_contract locks and catches regressions', () => {
  const invariant = {
    project: 'blade-arena',
    id: 'inv-window',
    topic: '防反窗口',
    kind: 'locked_invariant',
    origin: 'user',
    text: '首拍或攻击预警的视觉反应窗不得低于 300ms',
    reason: '原版迎刃擂台 350ms 窗手感扎实，缩到 117ms 会让玩家来不及看清',
    source: '人工闸门 1 试玩确认',
    version: '1',
    guard: { type: 'metric', path: 'experienceDiagnostics.feedbackPacing.minReactionWindowMs', op: '>=', value: 300 },
  };
  const signatureLock = {
    project: 'blade-arena',
    id: 'inv-signature',
    topic: 'Boss演出',
    kind: 'locked_invariant',
    origin: 'user',
    text: 'Boss 招牌招式必须稳定完整演出，不允许被普攻提前打断消失',
    reason: '避免重演移巢母兽卵囊未孵先死的空洞感',
    source: '人工闸门 2 试玩确认',
    version: '1',
    guard: { type: 'forbid_defect', codes: ['SIGNATURE_NEVER_REALIZED'] },
  };
  const ban = {
    project: 'blade-arena',
    id: 'ban-midcombat-micro',
    topic: '操作边界',
    kind: 'hard_ban',
    origin: 'user',
    text: '禁止引入战中手动切目标或读谱微操',
    reason: '与当前品类核心乐趣冲突，已明确否决',
    source: '人工闸门 1 否决',
    version: '1',
    guard: { type: 'forbid_tag', tags: ['midcombat-micro', 'chart-scrolling'] },
  };
  const ux = {
    project: 'blade-arena',
    id: 'ux-formula',
    topic: '信息提示',
    kind: 'ux_contract',
    origin: 'user',
    text: '组合技能提示使用可推导的实时数值公式',
    reason: '帮助玩家发现高上限组合',
    source: '人工闸门 2 确认',
    version: '1',
  };

  const mem = summarizeMemory('blade-arena', [invariant, signatureLock, ban, ux]);
  expect(mem.contracts.lockedInvariants).toHaveLength(2);
  expect(mem.contracts.hardBans).toHaveLength(1);
  expect(mem.contracts.uxContracts).toHaveLength(1);

  // Automated simulation cannot supersede a user-locked invariant or hard ban
  const { guard: _unusedGuard, ...invariantWithoutGuard } = invariant;
  expect(() => summarizeMemory('blade-arena', [
    invariant,
    { ...invariantWithoutGuard, id: 'sim-override', kind: 'verified', origin: 'simulation', supersedes: 'inv-window' },
  ])).toThrow(/user decision/);
  // Guards cannot be attached to non-contract entries
  expect(() => summarizeMemory('blade-arena', [
    { ...decision, project: 'blade-arena', guard: invariant.guard },
  ])).toThrow(/guard/);

  // Regressed report (V3.4 rhythm-duel 117ms + cancelled signature + reintroduced banned tag)
  const regressed = checkContractViolations(mem, {
    tags: ['arena', 'chart-scrolling'],
    experienceDiagnostics: {
      feedbackPacing: { minReactionWindowMs: 116.7 },
      signatureMoments: { defects: [{ code: 'SIGNATURE_NEVER_REALIZED' }] },
    },
  });
  expect(regressed.ok).toBe(false);
  expect(regressed.checked).toBe(3);
  expect(regressed.violations.map(v => v.reason)).toEqual(
    expect.arrayContaining(['METRIC_REGRESSION', 'FORBIDDEN_DEFECT_PRESENT', 'HARD_BAN_TRIGGERED']),
  );

  // Healthy report passes all contracts
  const healthy = checkContractViolations(mem, {
    tags: ['arena', 'parry'],
    experienceDiagnostics: {
      feedbackPacing: { minReactionWindowMs: 360 },
      signatureMoments: { defects: [] },
    },
  });
  expect(healthy.ok).toBe(true);
  expect(healthy.violations).toEqual([]);
  expect(healthy.uncovered).toEqual([]);

  // Missing guarded metric is explicitly reported as uncovered
  const missingMetric = checkContractViolations(mem, { tags: ['arena'], experienceDiagnostics: {} });
  expect(missingMetric.ok).toBe(true);
  expect(missingMetric.complete).toBe(false);
  expect(missingMetric.uncovered).toMatchObject([
    { contractId: 'inv-window', reason: 'METRIC_MISSING' },
    { contractId: 'inv-signature', reason: 'DEFECT_CHECK_MISSING', codes: ['SIGNATURE_NEVER_REALIZED'] },
  ]);
  const partial = checkContractViolations(mem, { experienceDiagnostics: {
    feedbackPacing: { minReactionWindowMs: 360 }, signatureMoments: { findings: [], status: 'uncovered' },
    coverage: { executed: ['signatureMoments'], uncovered: ['signatureMoments'] },
  } });
  expect(partial.uncovered).toMatchObject([{ contractId: 'inv-signature' }]);

  // CLI contracts + check-contracts round-trip
  const local = mkdtempSync(join(tmpdir(), 'design-contracts-'));
  try {
    const addRes = spawnSync(process.execPath, ['scripts/design-memory.mjs', 'add', 'blade-arena', '-'], {
      input: JSON.stringify([invariant, ban]),
      encoding: 'utf8',
      env: { ...process.env, GAME_KIT_MEMORY_DIR: local },
    });
    expect(addRes.status).toBe(0);

    const listRes = spawnSync(process.execPath, ['scripts/design-memory.mjs', 'contracts', 'blade-arena'], {
      encoding: 'utf8',
      env: { ...process.env, GAME_KIT_MEMORY_DIR: local },
    });
    expect(listRes.status).toBe(0);
    expect(JSON.parse(listRes.stdout).contracts.lockedInvariants).toHaveLength(1);

    const failCheck = spawnSync(process.execPath, ['scripts/design-memory.mjs', 'check-contracts', 'blade-arena', '-'], {
      input: JSON.stringify({ tags: ['midcombat-micro'], experienceDiagnostics: { feedbackPacing: { minReactionWindowMs: 117 } } }),
      encoding: 'utf8',
      env: { ...process.env, GAME_KIT_MEMORY_DIR: local },
    });
    expect(failCheck.status).toBe(1);
    expect(JSON.parse(failCheck.stdout).violations).toHaveLength(2);
  } finally {
    rmSync(local, { recursive: true, force: true });
  }
});
