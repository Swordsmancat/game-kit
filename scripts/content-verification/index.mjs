import assert from 'node:assert/strict';
import { Console } from 'node:console';
import { mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { digest } from '../play-evidence/measurements.mjs';
import { verificationPlan } from './plan.mjs';
import { planProjectRoutes } from './project-routes.mjs';
import { groupProjectChecks, loadProjectChecks, projectResult } from './project-checks.mjs';
import { openRuntime, Unverified } from './runtime.mjs';
import { outpostChecks } from './outpost.mjs';
import { beaconChecks } from './beacon.mjs';
import { starterChecks } from './starter.mjs';

const projects = new Map([
  ['p1-2d-outpost', { source: 'src/core/shop.json', checks: outpostChecks,
    modules: ['./src/core/outpostState.ts', './src/core/saveMigration.ts', './src/core/contentCatalog.ts', '@game-kit/core'] }],
  ['beacon-run', { source: 'content.json', checks: beaconChecks, modules: ['./src/core/game.ts'] }],
]);
const starters = new Map([
  ['starter-roll/v1', { source: 'src/core/rewards.json', checks: starterChecks,
    modules: ['./src/core/state.ts', './src/core/actions.ts', '@game-kit/core'] }],
  ['starter-action/v1', { source: 'src/core/rewards.json', checks: starterChecks, modules: ['./src/core/state.ts', '@game-kit/core'] }],
]);
const elapsed = start => Math.round(performance.now() - start);
const save = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });

// Replay approved steps or the independently derived file delta, including non-tail insertions.
function expectedDocument({ before, changes, direct, after: candidate, routes }) {
  const expected = structuredClone(before);
  for (const { table, id, before, after, index: insertion } of changes) {
    const rows = expected.tables[table];
    const key = routes?.keys[table] ?? 'id';
    const index = rows.findIndex(row => row[key] === id);
    assert.deepEqual(rows[index], before, `${table}/${id} 与改动前记录不符`);
    if (after) {
      assert.equal(after[key], id);
      if (index < 0) rows.splice(direct ? insertion : rows.length, 0, after);
      else rows[index] = after;
    } else rows.splice(index, 1);
  }
  // Reordering retained keys is explicitly unverified. Still enforce all values and run other checks.
  for (const table of direct?.reordered ?? []) {
    const key = routes?.keys[table] ?? 'id';
    const rows = new Map(expected.tables[table].map(row => [row[key], row]));
    expected.tables[table] = candidate.tables[table].map(candidateRow => {
      const id = candidateRow[key];
      const row = rows.get(id);
      assert.ok(rows.delete(id));
      return row;
    });
    assert.equal(rows.size, 0);
  }
  return expected;
}

function summary(checks, start, evidence, timings = {}) {
  const count = status => checks.filter(check => check.status === status).length;
  const passed = count('passed'), failed = count('failed'), unverified = count('unverified');
  return { status: failed ? 'failed' : unverified ? 'unverified' : 'passed', passed, failed, unverified,
    environment: 'workspace', checks, evidence, durationMs: elapsed(start), timings: {
      serverMs: Math.round(timings.serverMs ?? 0), browserMs: Math.round(timings.browserMs ?? 0),
      startupMs: Math.round(timings.startupMs ?? 0), pageCloseMs: Math.round(timings.pageCloseMs ?? 0),
      browserCloseMs: Math.round(timings.browserCloseMs ?? 0), serverCloseMs: Math.round(timings.serverCloseMs ?? 0),
      playMs: Math.round(timings.playMs ?? 0),
      navigationMs: Math.round(timings.navigationMs ?? 0), screenshotMs: Math.round(timings.screenshotMs ?? 0),
      searchMs: Math.round(timings.searchMs ?? 0), entries: timings.entries ?? 0,
      reuses: timings.reuses ?? 0, screenshots: timings.screenshots ?? 0,
      launches: timings.launches ?? 0, browserReuses: timings.browserReuses ?? 0,
      navigations: timings.navigations ?? 0, routeReuses: timings.routeReuses ?? 0,
    } };
}

async function verify(request, start, session, last, exportDir) {
  const { game, source, revision, changes, affected, direct, domain } = request;
  const { routes } = request;
  const selection = routes && planProjectRoutes(routes, changes, direct);
  let project = routes ? undefined : starters.get(domain) ?? projects.get(game);
  const plan = selection?.plan ?? verificationPlan(game, changes, affected, direct, domain);
  if (!plan.length || (!routes && project?.source !== source)) {
    return summary([{ id: 'coverage', status: 'unverified', reason: '此项目、内容路径或改动没有登记复验路线', durationMs: 0 }], start);
  }
  const groups = selection && groupProjectChecks(routes, selection);
  const root = realpathSync(request.root);
  const temp = realpathSync(tmpdir());
  const location = relative(root, temp);
  if (!isAbsolute(location) && location !== '..' && !location.startsWith(`..${sep}`)) {
    return summary([{ id: 'coverage', status: 'unverified', reason: '临时证据目录位于项目内', durationMs: 0 }], start);
  }
  const dir = exportDir ?? mkdtempSync(join(temp, 'game-kit-verification-'));
  const cache = exportDir ? mkdtempSync(join(temp, 'game-kit-cache-')) : join(dir, 'cache');
  const evidence = join(dir, 'report.json');
  const checks = [];
  let runtime;
  const portable = check => ({ ...check, evidence: basename(check.evidence) });
  // Only the CLI can publish a final result after the runner exits and the source hashes still match.
  function checkpoint(log, check) {
    save(`${check.evidence}.next`, { ...log, ...portable(check) });
    renameSync(`${check.evidence}.next`, check.evidence);
    const report = summary(checks.filter(Boolean).map(portable), start, basename(evidence), runtime?.timings);
    save(`${evidence}.next`, { game, source, revision, changes, affected, direct, ...report,
      status: 'unverified', incomplete: true, pending: plan.filter((_, index) => !checks[index]) });
    renameSync(`${evidence}.next`, evidence);
  }
  async function execute(id, run) {
    const log = { id, revision, samples: [] };
    const name = routes ? `check-${plan.indexOf(id)}` : id;
    const check = { id, status: 'passed', evidence: join(dir, `${name}.json`) };
    const group = groups?.get(id);
    if (group) {
      check.scope = group.scope;
      if (group.scope === 'target') check.targets = [...group.targets.values()];
    }
    const began = performance.now();
    try {
      await run(log.samples);
    } catch (error) {
      check.status = error instanceof Unverified ? 'unverified' : 'failed';
      check.reason = error.message.slice(0, 700);
      log.error = error.stack;
      if (error instanceof assert.AssertionError) Object.assign(log, { actual: error.actual, expected: error.expected });
    }
    if (group?.checkpoints) check.checkpoints = group.checkpoints;
    if (group?.diagnosis) check.diagnosis = group.diagnosis;
    if (group?.comparison) check.comparison = group.comparison;
    check.durationMs = elapsed(began);
    checks[plan.indexOf(id)] = check;
    if (exportDir) checkpoint(log, check);
    else if (id !== 'source.revision') save(check.evidence, { ...log, ...check });
    return { log, check };
  }
  const path = resolve(root, source);
  function readCurrent(samples) {
    assert.equal(relative(path, realpathSync(path)), '', '禁止链接到其他内容路径');
    const bytes = readFileSync(path);
    const hash = digest(bytes);
    samples.push({ source, hash });
    assert.equal(hash, revision, '复验时文件已变更');
    return bytes;
  }
  try {
    let tables;
    const sourceCheck = await execute('source.revision', async samples => {
      const bytes = readCurrent(samples);
      if (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).gameKit?.id !== game) {
        throw new Unverified('项目未登记此游戏 ID');
      }
      const expected = expectedDocument(request);
      assert.deepEqual(request.after, expected, '候选内容与变更记录不符');
      assert.deepEqual(JSON.parse(bytes), expected, '正式文件与变更记录不符');
      if (routes) project = await loadProjectChecks(root, request, groups);
      tables = expected.tables;
    });
    let handlers;
    if (tables) {
      runtime = openRuntime({ root, game, cache, dir, source, before: request.before, modules: project.modules, session, last });
      handlers = project.checks({ ...request, tables, runtime, plan });
    }
    // Use an untouched shop for icons and locales before purchasing. A split run also observes damage.
    // Present the approved order even when a stronger witness runs first.
    const order = plan.slice(1);
    function moveBefore(id, later) {
      if (order.includes(id) && order.includes(later)) {
        order.splice(order.indexOf(id), 1);
        order.splice(order.indexOf(later), 0, id);
      }
    }
    if (!routes) {
      moveBefore('ui.viewports', 'shop.purchase');
      moveBefore('shop.icon', 'ui.viewports');
      moveBefore('combat.split', 'combat.damage');
    }
    for (const id of order) {
      await execute(id, samples => {
        if (!handlers) throw new Unverified('未能确认提交版本，已停止加载项目');
        if (id === 'coverage' || !Object.hasOwn(handlers, id)) throw new Unverified('此改动暂无已登记的实机检查');
        const blocked = routes?.requires?.[id]?.find(key => checks[plan.indexOf(key)]?.status !== 'passed');
        if (blocked) throw new Unverified(`前置检查未通过：${blocked}`);
        return handlers[id](samples);
      });
    }
    const { check, log } = sourceCheck;
    if (tables) {
      const began = performance.now();
      try { readCurrent(log.samples); }
      catch (error) {
        check.status = 'failed';
        check.reason = error.message;
        log.error = error.stack;
      }
      check.durationMs += elapsed(began);
    }
    if (exportDir) checkpoint(log, check);
    else save(check.evidence, { ...log, ...check });
  } finally {
    try { await runtime?.close(); } finally { rmSync(cache, { recursive: true, force: true, maxRetries: 2 }); }
  }
  const report = summary(checks, start, evidence, runtime?.timings);
  if (selection) report.coverage = selection.reasons.map(reason => ({ ...reason,
    results: reason.checks.map(id => projectResult(checks[plan.indexOf(id)], groups.get(id), reason)) }));
  if (!exportDir) save(evidence, { game, source, revision, changes, affected, direct, ...report });
  return report;
}

// Project rule modules may use console.log. Reserve stdout for the protocol response.
globalThis.console = new Console(process.stderr);
let input = '';
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) input += chunk;
const request = JSON.parse(input);
const batch = Array.isArray(request);
const jobs = batch ? request : [request];
const exportDir = process.argv[2] === '--evidence-dir' ? process.argv[3] : undefined;
if (exportDir) assert.ok(jobs.length === 1 && jobs[0].direct && isAbsolute(exportDir));
const session = {};
const reports = [];
try {
  for (const [index, job] of jobs.entries()) {
    const start = performance.now();
    try {
      reports.push(await verify(job, start, session, index === jobs.length - 1, exportDir));
    } catch (error) {
      if (exportDir) throw error;
      reports.push(summary([{ id: 'runner', status: 'unverified', reason: error.message, durationMs: elapsed(start) }], start));
      if (!batch) process.exitCode = 1;
    }
  }
} finally {
  // The final project may have no applicable route or fail before opening its runtime.
  await session.browser?.close();
}
process.stdout.write(JSON.stringify(batch ? reports : reports[0]) + '\n');
