import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { appendTrial, compare, metrics, summarize } from '../scripts/authoring-bench/metrics.mjs';
import { baseline, materialize, root, scope, snapshot, temporary } from '../scripts/authoring-bench/projects.mjs';
import { checkRules } from '../scripts/authoring-bench/rules.mjs';

const recorded = { tokens: 500, toolCalls: 6, humanHints: 0, elapsedMs: 4500 };
const attempt = (ok, costs = recorded) => ({ ok, metrics: costs, rollback: { ok: true, method: 'inverse-files' } });
const trial = (arm, ...attempts) => ({
  kind: 'trial', task: 'price', arm, session: `independent-${arm}`, pair: 'one', model: 'same', protocol: 'same-budget',
  baseline: 'same-input', attempts,
});

describe('paired authoring observations', () => {
  it('keeps pending trials out of both three-attempt denominators and never guesses unknown tokens', () => {
    const before = trial('before', attempt(false, { ...recorded, tokens: null }));
    const after = trial('after', attempt(true));
    const pending = compare([before, after]);
    expect(pending.before.first.rate).toBe(0);
    expect(pending.after.first.rate).toBe(1);
    expect(pending.before.withinThree.rate).toBeNull();
    expect(pending.after.withinThree.pending).toBe(1);
    const repaired = compare([{ ...before, attempts: [...before.attempts, attempt(true)] }, after]);
    expect(repaired.pairs[0].before.totals).toEqual({ tokens: null, toolCalls: 12, humanHints: 0, elapsedMs: 9000 });
    expect(repaired.pairs[0].reasons).toEqual(['incomplete-metrics']);
    expect(repaired.pairs[0].costDelta).toBeNull();
    expect(repaired.before.withinThree.rate).toBe(1);
    expect(() => metrics({ humanHints: -1 })).toThrow(/humanHints/);
  });

  it('counts actual response usage once and refuses incomplete, duplicate or contradictory billing records', () => {
    const a = { id: 'a', usage: { input_tokens: 50, output_tokens: 25, total_tokens: 75, input_tokens_details: { cached_tokens: 30 } } };
    const b = { id: 'b', usage: { input_tokens: 100, output_tokens: 15, total_tokens: 115 } };
    const observed = metrics({ modelTurns: 2, responses: [a, b] });
    expect(observed.tokens).toBe(190);
    expect(observed).not.toHaveProperty('responses');
    expect(() => metrics({ modelTurns: 2, responses: [a] })).toThrow(/modelTurns/);
    expect(() => metrics({ modelTurns: 2, responses: [a, a] })).toThrow(/distinct/);
    expect(() => metrics({ modelTurns: 1, responses: [{ ...a, usage: { ...a.usage, total_tokens: 80 } }] })).toThrow(/usage/);
    expect(() => metrics({ modelTurns: 1, tokens: 50, responses: [a] })).toThrow(/tokens/);
  });

  it('retains returned UTF-8 bytes across retries and compares each counter on its own evidence', () => {
    const first = metrics({ returnedBytes: Buffer.byteLength('直击'), toolCalls: 1, modelTurns: 1, cliCommands: 0 });
    const retry = metrics({ returnedBytes: 4, toolCalls: 2, modelWaitMs: 600, cliCommands: 3 });
    const before = trial('before', attempt(false, first), attempt(true, retry));
    const after = trial('after', attempt(true, metrics({ returnedBytes: 8, toolCalls: 2, modelTurns: 1, modelWaitMs: 0, cliCommands: 3 })));
    const report = compare(JSON.parse(JSON.stringify([before, after])));
    expect(report.costPairs).toBe(0);
    expect(report.metricPairs).toEqual({ tokens: 0, toolCalls: 1, humanHints: 0, elapsedMs: 0,
      returnedBytes: 1, modelTurns: 0, modelWaitMs: 0, cliCommands: 1 });
    expect(report.pairs[0].before.totals.returnedBytes).toBe(10);
    expect(report.pairs[0].metricDelta).toEqual({ tokens: null, toolCalls: -1, humanHints: null, elapsedMs: null,
      returnedBytes: -2, modelTurns: null, modelWaitMs: null, cliCommands: 0 });
    for (const key of ['returnedBytes', 'modelWaitMs', 'modelTurns', 'cliCommands']) {
      expect(() => metrics({ [key]: -1 })).toThrow(key);
    }
    expect(() => summarize([attempt(false, { returnedBytes: Number.MAX_SAFE_INTEGER }), attempt(true, retry)])).toThrow(/returnedBytes/);
  });

  it('keeps grading overhead out of author cost even when mixing old and timed attempts', () => {
    const gradingMs = { total: 200, rules: 40, browser: 130, rollback: 5 };
    const timed = { ...attempt(true, metrics({ ...recorded, elapsedMs: null })), gradingMs };
    const result = summarize([{ ...timed, ok: false }, timed]);
    expect(result.gradingMs).toEqual({ total: 400, rules: 80, browser: 260, rollback: 10 });
    expect(result.totals.elapsedMs).toBeNull();
    expect(summarize([attempt(false), timed]).gradingMs.total).toBeNull();
    expect(() => metrics({ gradingMs: 200 })).toThrow(/gradingMs/);
  });

  it('uses the original four counters for complete costs and rejects incomparable retries for all metrics', () => {
    const a = trial('before', attempt(false, metrics(recorded)), attempt(true, metrics(recorded)));
    const b = trial('after', attempt(true, metrics({ ...recorded, returnedBytes: 0 })));
    expect(compare([a, b]).costPairs).toBe(1);
    for (const before of [
      { ...a, baseline: 'earlier' }, { ...a, protocol: 'other' },
      ...[{ rollback: { ok: true, method: 'content-undo' } }, { rollback: { ok: false, method: 'inverse-files' } },
        { scope: { outside: ['other.json'] } }, { writesDuringChecks: ['other.json'] }]
        .map(change => ({ ...a, attempts: [{ ...a.attempts[0], ...change }, a.attempts[1]] })),
    ]) {
      const report = compare([before, b]);
      expect(report.matched).toBe(0);
      expect(report.costPairs).toBe(0);
      expect(report.metricPairs.toolCalls).toBe(0);
      expect(report.pairs[0].metricDelta.elapsedMs).toBeNull();
    }
    for (const unfinished of [trial('before', attempt(false)), trial('before', attempt(false), attempt(false), attempt(false))]) {
      expect(compare([unfinished, b]).metricPairs.toolCalls).toBe(0);
    }
  });

  it('takes medians of complete five-task round totals and paired differences, isolating blank and changed conditions', () => {
    function round(pair, before, after, baseline = 'fixed') {
      return ['price', 'enemy', 'level', 'ui', 'unlock', 'blank'].flatMap(task => ['before', 'after'].map(arm => {
        const toolCalls = task === 'blank' ? 100 : arm === 'before' ? before : after;
        const returnedBytes = task === 'enemy' && pair === 'r1' && arm === 'before' ? null : toolCalls * 10;
        return { ...trial(arm, attempt(true, { toolCalls, returnedBytes })), task, pair, session: `${pair}-${arm}-${task}`,
          baseline: task === 'price' ? baseline : task };
      }));
    }
    const result = compare([
      ...round('r1', 1, 6), ...round('r2', 4, 2), ...round('r3', 8, 7),
      ...round('r4', 15, 9, 'different'), ...round('r5', 7, 7).filter(row => row.task !== 'level'),
    ]);
    const { content, blank } = result.rounds;
    expect(content[0].totals[0].metrics.toolCalls).toEqual({ before: 5, after: 30, delta: 25 });
    expect(content[0].totals[0].metrics.returnedBytes).toBeNull();
    expect(content[0].median.toolCalls).toEqual({ rounds: 3, before: 20, after: 30, delta: -5 });
    expect(content[0].median.returnedBytes).toEqual({ rounds: 2, before: 300, after: 225, delta: -75 });
    expect(content[0].median.tokens).toEqual({ rounds: 0, before: null, after: null, delta: null });
    expect(content[1].median.toolCalls).toEqual({ rounds: 1, before: 75, after: 45, delta: -30 });
    expect(blank[0].median.toolCalls).toEqual({ rounds: 5, before: 100, after: 100, delta: 0 });
  });

  it('excludes references, cross-model comparisons, recycled sessions and different projects', () => {
    const a = trial('before', attempt(true));
    const b = trial('after', attempt(true));
    expect(() => compare([{ kind: 'reference' }, b])).toThrow(/trials/);
    expect(() => compare([a, { ...b, model: 'different' }])).toThrow(/model/);
    expect(() => compare([a, { ...b, session: a.session }])).toThrow(/sessions/);
    expect(compare([a, { ...b, baseline: 'new-input' }]).matched).toBe(0);
    expect(compare([a]).pairs[0].reasons).toContain('missing-arm');
    expect(compare([a, { ...b, protocol: null }]).costPairs).toBe(0);
  });

  it('counts all attempts through success but blocks cost claims after failed protection', () => {
    const a = trial('before', attempt(false), attempt(true));
    const b = trial('after', attempt(true));
    expect(compare([a, b]).pairs[0].costDelta).toEqual({ tokens: -500, toolCalls: -6, humanHints: 0, elapsedMs: -4500 });
    a.attempts[0].scope = { outside: ['art.json'] };
    expect(compare([a, b]).costPairs).toBe(0);
    expect(summarize([attempt(false), attempt(false), attempt(false)]).withinThree).toBe(false);
    const { attempts, ...identity } = a;
    expect(() => appendTrial(identity, a, attempt(true))).toThrow(/complete/);
    expect(() => appendTrial({ ...identity, session: 'other' }, a, attempt(true))).toThrow(/different/);
  });
});

describe('independent authoring boundaries', () => {
  it('detects unrelated fields, added files and deleted files, allowing JSON whitespace and only receipt journals', () => {
    const base = baseline('price');
    const path = 'src/core/shop.json';
    const data = JSON.parse(base.files.get(path));
    data.tables.items[0].cost = 12;
    temporary(base.files, directory => {
      materialize(directory, new Map([
        [path, JSON.stringify(data)],
        ['.local/game-kit-content/12345678-0000-0000-0000-000000000000.json', '{}'],
      ]));
      expect(scope('price', base, snapshot(directory)).ok).toBe(true);
      data.tables.items[1].cost++;
      writeFileSync(join(directory, path), JSON.stringify(data));
      expect(scope('price', base, snapshot(directory)).ok).toBe(false);
      const files = snapshot(directory);
      files.set('.local/game-kit-content/other.json', Buffer.from('{}'));
      files.delete('src/main.ts');
      expect(scope('price', base, files).outside).toEqual(expect.arrayContaining(['.local/game-kit-content/other.json', 'src/main.ts']));
    });
  });

  it('allows chronological insertion without accepting a moved or duplicated existing spawn', () => {
    const base = baseline('level');
    const data = JSON.parse(base.files.get('content.json'));
    const rows = data.tables.spawns;
    rows.splice(1, 0, { id: 'reinforcement', turn: 1, lane: 0, distance: 5, enemy: 'shell' });
    const approved = () => scope('level', base, new Map(base.files).set('content.json', Buffer.from(JSON.stringify(data)))).ok;
    expect(approved()).toBe(true);
    [rows[0], rows[2]] = [rows[2], rows[0]];
    expect(approved()).toBe(false);
    rows[0] = rows[2];
    expect(approved()).toBe(false);
  });

  it('rejects a valid but unchanged Beacon level, even with the same winning route', async () => {
    const { files } = baseline('level');
    const scratch = mkdtempSync(join(root, 'tests', '.bench-test-'));
    try {
      materialize(scratch, files);
      await expect(checkRules('level', scratch, scratch, scratch)).rejects.toThrow(/reinforcement/);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });
});
