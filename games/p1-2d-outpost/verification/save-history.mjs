import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { openRuntime, Unverified } from '../../../scripts/content-verification/runtime.mjs';
import { verifySaveHistory } from '../../../scripts/content-verification/save-history.mjs';
import { digest } from '../../../scripts/play-evidence/measurements.mjs';
import { discoverWorkspaceAliases } from '../../../scripts/workspaceAliases.mjs';

const root = resolve(import.meta.dirname, '..');
const repo = resolve(root, '../..');
const game = 'p1-2d-outpost';
const key = 'p1.outpost2d.run.v1';
const v1 = { formatVersion: 1, gameVersion: '0.1.0', contentVersion: 'outpost-c1' };
const v2 = { formatVersion: 2, gameVersion: '0.2.0', contentVersion: 'outpost-c2' };
const first = 'bc6ac1ace7654d74381469335be066d5aad384cb';
const second = '73a863e7e6710d42f66f1b8a5642b663e94ae910';
const modules = ['./src/gameConfig.ts', './src/core/outpostState.ts', './src/core/saveMigration.ts'];
const compass = 'relic-compass';
const merchant = { kind: 'choose_opening', doctrine: 'merchant' };
const fortify = { kind: 'decide', decision: 'fortify' };
const purchase = { kind: 'buy_item', itemId: compass };
const accept = { kind: 'resolve_event', accept: true };

// Use only the pinned fixture and its own core/runtime, not today's aliases or an SDK.
async function historical(cache, commit) {
  const dir = join(cache, commit);
  mkdirSync(dir);
  let tar;
  try {
    tar = execFileSync('git', ['--no-replace-objects', 'archive', '--format=tar', commit,
      `games/${game}/src/gameConfig.ts`, `games/${game}/src/core`,
      'packages/core/package.json', 'packages/core/src', 'packages/plugin-runtime/package.json', 'packages/plugin-runtime/src'],
    { cwd: repo, env: { ...process.env, GIT_NO_LAZY_FETCH: '1' }, stdio: 'pipe' });
    execFileSync('tar', ['-xf', '-'], { cwd: dir, input: tar, stdio: 'pipe' });
  } catch (error) {
    throw new Unverified(`无法离线提取 ${commit}: ${error.message}`);
  }
  // v1 wired createVersionedSaveStore in main.ts:210, not the then-unused migration module.
  const entries = commit === first ? modules.slice(0, 2) : modules;
  const outfile = join(dir, 'rules.mjs');
  await build({ absWorkingDir: dir, alias: discoverWorkspaceAliases(dir),
    stdin: { resolveDir: join(dir, 'games', game), contents: [
      ...entries.map(entry => `export * from '${entry}';`),
      `export { createMemoryStorage } from '@game-kit/core';`,
      `export { createVersionedSaveStore } from '@game-kit/plugin-runtime/pure';`,
    ].join('\n') },
    bundle: true, platform: 'node', format: 'esm', target: 'node22', outfile,
  });
  return { commit, rulesSha256: digest(readFileSync(outfile)), rules: await import(pathToFileURL(outfile).href) };
}

function reader(rules, versions) {
  assert.equal(rules.RUN_SAVE_STORAGE_KEY, key);
  const declared = { formatVersion: rules.SAVE_FORMAT_VERSION, gameVersion: rules.GAME_VERSION,
    contentVersion: rules.CONTENT_VERSION };
  assert.deepEqual(declared, versions);
  return { versions, open(storage) {
    const options = { key: rules.RUN_SAVE_STORAGE_KEY, getStorage: () => storage };
    return versions.formatVersion === 1
      ? rules.createVersionedSaveStore({ ...options, ...declared, validate: rules.validateOutpostState })
      : rules.createOutpostSaveStore(options);
  } };
}

function start(rules, options) {
  const initial = rules.createInitialOutpostState(101, options);
  return rules.applyOutpostAction(initial, merchant).state;
}

function convoy(rules, state) {
  for (let i = 0; i < 2; i++) state = rules.applyOutpostAction(state, fortify).state;
  return state;
}

function record(rules, writer, state) {
  const storage = rules.createMemoryStorage();
  assert.equal(writer.open(storage).save(state), true);
  assert.deepEqual(writer.open(storage).load().state, state);
  return storage.getItem(key);
}

function observe({ runId, gold, hull, score, bag, shop, activeEvent, migrationLog }) {
  const { cost, sold } = shop.find(item => item.id === compass);
  const event = activeEvent && { id: activeEvent.id, rewardGold: activeEvent.rewardGold, hullDelta: activeEvent.hullDelta };
  return { runId, gold, hull, score, bag, cost, sold, event, migrationLog };
}

// Independent ledger: buying must debit exactly the quoted amount and grant one compass.
function quote(cost, changes = {}) {
  const before = { runId: 'run-101-1', gold: 40, hull: 10, score: 0, bag: [], cost, sold: false,
    event: null, migrationLog: [], ...changes };
  const after = { ...before, gold: before.gold - cost, score: before.score + 40, bag: [compass], sold: true };
  const events = [{ kind: 'item_bagged', itemId: compass, cost, bagCount: 1 }];
  return { before, steps: [{ action: purchase, events, after }] };
}

async function run(cache) {
  const source = 'src/core/shop.json';
  const before = JSON.parse(readFileSync(join(root, source), 'utf8'));
  before.tables.items.find(item => item.id === compass).cost = 12;
  const runtime = openRuntime({ root, game, cache, source, before, modules: [...modules, '@game-kit/core'], session: {} });
  try {
    const current = await runtime.rules();
    const simulated = await runtime.oldRules();
    const project = { current: reader(current, v2), createMemoryStorage: current.createMemoryStorage,
      observe, step: current.applyOutpostAction };
    const fresh = start(current);
    const freshCost = observe(fresh).cost;
    assert.notEqual(freshCost, 12, '模拟旧价必须不同于新局');
    assert.notEqual(freshCost, 13, '历史调参报价必须不同于新局');
    const freshEvent = observe(convoy(current, fresh)).event;
    assert.deepEqual(freshEvent, { id: 'convoy-t2', rewardGold: 18, hullDelta: -4 });
    const report = { game, scope: 'pure-rules/memory', releaseBuild: 'unverified', historicalReplay: 'unverified',
      current: { rulesSha256: digest(readFileSync(join(cache, 'rules.mjs'))), freshCost, freshEvent },
      simulatedContent: verifySaveHistory({ key, versions: v2, ...quote(12),
        raw: record(simulated, reader(simulated, v2), start(simulated)) }, project) };

    let old, middle;
    try {
      old = await historical(cache, first);
      middle = await historical(cache, second);
    } catch (error) {
      if (!(error instanceof Unverified)) throw error;
      return { ...report, status: 'unverified', reason: error.message };
    }
    const previous = reader(old.rules, v1);
    const bridge = reader(middle.rules, v2);
    const raw = record(old.rules, previous, start(old.rules));
    const migrated = { runId: 'run-101-migrated' };
    const fromV1 = verifySaveHistory({ raw, key, versions: v1, ...quote(15, migrated) },
      { ...project, previous, via: [bridge] });

    // The historical default was also 15. Exercise its actual per-run override, not an invented release price.
    const overrides = { shopCostOverrides: { [compass]: 13 } };
    const pending = convoy(middle.rules, start(middle.rules, { overrides }));
    const promises = quote(13, { gold: 48, hull: 14, score: 30,
      event: { id: 'convoy-t2', rewardGold: 18, hullDelta: -1 } });
    promises.steps.push({ action: accept, events: [{ kind: 'event_resolved', eventId: 'convoy-t2', accepted: true }],
      after: { ...promises.steps[0].after, event: null, gold: 53, hull: 13, score: 100 } });
    const fromV2 = verifySaveHistory({ raw: record(middle.rules, bridge, pending), key, versions: v2, ...promises }, project);
    report.historicalRules = [
      { commit: first, rulesSha256: old.rulesSha256, ...fromV1 },
      { commit: second, rulesSha256: middle.rulesSha256, overrides, ...fromV2 },
    ];

    // Neither old catalog sold this item. Only a synthetic migration case can test the 10g compensation.
    const synthetic = JSON.parse(raw);
    synthetic.state.bag.push('removed-trinket');
    report.syntheticCompensation = verifySaveHistory({ key, versions: v1, raw: JSON.stringify(synthetic),
      ...quote(15, { ...migrated, gold: 50, migrationLog: ['deleted_item_compensated:removed-trinket'] }) }, project);
    return { ...report, status: 'passed' };
  } finally { await runtime.close(); }
}

const cache = mkdtempSync(join(tmpdir(), 'gk-save-history-'));
try {
  const report = await run(cache);
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== 'passed') process.exitCode = 2;
} finally { rmSync(cache, { recursive: true, force: true }); }
