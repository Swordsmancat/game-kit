import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { runForkCommand, verifyForkReport } from '../scripts/play-evidence/persona-fork.mjs';

// Synthetic test economy only. Its mutable API catches leaked state between
// purchases, speculative probes, the idle control and the next progression.
function createForkAdapter({ scenario }) {
  return {
    adapterId: 'synthetic-test', gameVersion: 'test', contentVersion: 'test', rulesSha256: 'a'.repeat(64),
    origin: scenario === 'injected' ? 'synthetic' : 'gameplay',
    resource: 'coins', stepMs: 1000, choices: ['early', 'late'],
    initial: (seed) => ({ seed, ms: 0, coins: 1, early: 0, late: 0 }),
    clockMs: (s) => s.ms,
    seed: (s) => s.seed,
    balance: (s) => s.coins,
    unlocks: (s) => scenario === 'missing' ? null : s.early ? ['workshop'] : [],
    quote(s, id) {
      const price = id === 'early' ? 3 : 2;
      return { level: s[id], price, available: !s[id] && s.coins >= price };
    },
    advance(s) {
      s.coins += 1 + (s.ms < 6000 ? 2 * s.early : 3 * s.late);
      s.ms += scenario === 'clock' ? 500 : 1000;
      return s;
    },
    purchase(s, id) {
      const { price, available } = this.quote(s, id);
      if (!available || scenario === 'rejected') return { state: s, confirmed: false };
      if (scenario === 'seed') s.seed++;
      s.coins -= scenario === 'discount' ? price - 1 : price;
      if (scenario !== 'receipt-only') s[id]++;
      return { state: s, confirmed: scenario !== 'silent' };
    },
  };
}

async function simulate(scenario = 'opening', ...args) {
  const dir = mkdtempSync(join(tmpdir(), 'synthetic-fork-'));
  const adapter = join(dir, 'fixture.mjs');
  const file = join(dir, 'comparison.json');
  try {
    writeFileSync(adapter, `export ${createForkAdapter.toString()}`);
    const report = await runForkCommand([
      '--adapter', adapter, '--project-dir', dir, '--build', 'test', '--platform', 'test',
      '--scenario', scenario, '--seed', '0', '--out', file, '--later-ms', '4000', '--budget-ms', '3000', ...args,
    ]);
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    expect(saved).toEqual(report);
    return saved;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

it('measures a rejection, two reachable forks, and a reversal after advancing the untouched opening', async () => {
  const report = await simulate();
  expect(verifyForkReport(report, report.conditions)).toBe(true);
  const [opening, first, later] = report.starts;
  expect(opening.branches[0]).toMatchObject({
    status: 'failed', price: 3, actualCost: 0, netYield: null, vsIdle: null, unlocks: null, nextPurchaseMs: null,
  });
  expect(first).toMatchObject({ startMs: 2000, balance: 3, bestNetYield: ['early'], verified: true });
  expect(first.branches).toMatchObject([
    { status: 'purchased', actualCost: 3, netYield: 6, vsIdle: 3, nextPurchaseMs: { late: 1000 },
      unlocks: [{ id: 'workshop', atMs: 0 }] },
    { status: 'purchased', actualCost: 2, netYield: 1, vsIdle: -2, nextPurchaseMs: { early: 2000 }, unlocks: [] },
    { status: 'idle', actualCost: 0, netYield: 3, finalBalance: 6, nextPurchaseMs: { early: 0, late: 0 } },
  ]);
  expect(first.orderEffect).toMatchObject({ bothByMs: 2000, lastDifferentMs: 3000, finalGap: 4 });
  expect(later).toMatchObject({ startMs: 6000, balance: 7, bestNetYield: ['late'] });
  expect(later.orderEffect).toMatchObject({ bothByMs: 0, lastDifferentMs: null, finalGap: 0 });
  expect(report.bestChanged).toBe(true);
});

it('separates a censored next purchase from a missing observation and a failed start search', async () => {
  const short = await simulate('opening', '--budget-ms', '1000');
  expect(short.starts[1].branches[1]).toMatchObject({
    opportunity: { early: 'outside-window' }, nextPurchaseMs: { early: null },
  });
  expect(short.starts[1].orderEffect).toBeNull();
  const missing = await simulate('missing');
  expect(missing.starts[1].branches[0].unlocks).toBeNull();
  expect(missing.verified).toBe(false);
  const blocked = await simulate('opening', '--search-ms', '1000');
  expect(blocked.starts.map((start) => start.id)).toEqual(['opening']);
  expect(blocked.verified).toBe(false);
});

it.each(['silent', 'receipt-only', 'discount', 'rejected'])('withholds purchase effects for %s', async (scenario) => {
  const report = await simulate(scenario);
  expect(report.starts[1].branches[0]).toMatchObject({
    status: scenario === 'rejected' ? 'failed' : 'unverified', netYield: null, vsIdle: null,
  });
  expect(verifyForkReport(report, report.conditions)).toBe(false);
});

it('rejects injected saves, condition drift and edited measurements as panel evidence', async () => {
  const injected = await simulate('injected');
  expect(verifyForkReport(injected, injected.conditions)).toBe(false);
  const report = await simulate();
  for (const field of ['seed', 'build', 'scenario', 'platform']) {
    expect(verifyForkReport(report, { ...report.conditions, [field]: '42' })).toBe(false);
  }
  report.starts[1].branches[0].actualCost = 0;
  expect(verifyForkReport(report, report.conditions)).toBe(false);
});

it.each(['clock', 'seed'])('rejects a divergent %s even inside a purchase probe', async (scenario) => {
  await expect(simulate(scenario)).rejects.toThrow(/clock or seed/);
});

it.each([['--seed', '1e3'], ['--later-ms', '0'], ['--budget-ms', '500'], ['--search-ms', 'NaN']])(
  'rejects malformed or unrepresentable %s %s', async (flag, value) => {
    await expect(simulate('opening', flag, value)).rejects.toThrow(/seed|Invalid|whole rule steps/);
  },
);
