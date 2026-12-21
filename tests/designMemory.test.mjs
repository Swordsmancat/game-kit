import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { recurringDecisions, summarizeMemory } from '../scripts/designMemory.mjs';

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
