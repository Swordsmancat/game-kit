import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { checkContractViolations, recurringDecisions, summarizeMemory } from '../scripts/designMemory.mjs';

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
