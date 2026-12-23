import { execFileSync } from 'node:child_process';
import { createGameCliDispatcher, loadBuiltinGameAdapters, startLocalDaemon } from '@game-kit/game-cli';
import { connect } from 'node:net';
import { createInterface } from 'node:readline';
import { once } from 'node:events';

const game = 'p1-2d-outpost';
const session = 'bench';
const { dispatch, manager } = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
const rounded = n => Number(n.toFixed(4));
const result = { node: process.version, platform: process.platform, game, warm: {} };
const call = req => {
  const response = dispatch(req);
  if (!response.ok) throw new Error(JSON.stringify(response.error));
  return response;
};
const statistics = (times, bytes) => {
  times.sort((a, b) => a - b);
  const percentile = p => rounded(times[Math.ceil(times.length * p) - 1]);
  return { calls: times.length, p50Ms: percentile(.5), p95Ms: percentile(.95), maxBytes: bytes };
};
function measure(key, budgetMs, request, setup) {
  const samples = [];
  let bytes = 0;
  for (let i = 0; i < 120; i++) {
    setup?.();
    const req = request(i);
    const start = performance.now();
    const res = call(req);
    const elapsed = performance.now() - start;
    if (i < 20) continue;
    samples.push(elapsed);
    bytes = Math.max(bytes, Buffer.byteLength(JSON.stringify(res)));
  }
  const stats = statistics(samples, bytes);
  result.warm[key] = { ...stats, budgetMs };
  if (stats.p95Ms > budgetMs || (key === 'state' && bytes > 2048)) process.exitCode = 1;
}

const query = { command: 'query.state', session };
const load = { command: 'snapshot.load', session, name: 'opening' };
const opening = { action: { kind: 'choose_opening', doctrine: 'merchant' } };
const cycle = [opening, { action: { kind: 'buy_item', itemId: 'relic-compass' } },
  { action: { kind: 'decide', decision: 'harvest' } }, { action: { kind: 'settle' } }, { action: { kind: 'restart' } }];
const batch = { command: 'execute', session, plan: { steps: Array.from({ length: 100 }, (_, i) => cycle[i % cycle.length]) } };
call({ command: 'session.start', game, session });
call({ command: 'snapshot.save', session, name: 'opening' });
measure('state', 50, () => query);
measure('parameter', 50, () => ({ command: 'tune', session, op: 'describe', id: 'opening.baseGold' }));
measure('action', 10, () => ({ command: 'execute', session, plan: { steps: [opening] } }), () => call(load));
measure('tune', 20, i => ({ command: 'tune', session, op: 'set', overrides: { 'opening.baseGold': 24 + i % 2 } }));
measure('snapshotLoad', 50, () => load);
measure('batch100', 100, () => batch, () => call(load));

const daemon = await startLocalDaemon({ dispatch, manager });
const socket = connect(daemon.port, daemon.host);
try {
  await once(socket, 'connect');
  const lines = createInterface({ input: socket })[Symbol.asyncIterator]();
  const times = [];
  let bytes = 0;
  for (let i = 0; i < 55; i++) {
    const start = performance.now();
    socket.write(`${JSON.stringify(query)}\n`);
    const line = (await lines.next()).value;
    if (!JSON.parse(line).ok) throw new Error(line);
    if (i >= 5) times.push(performance.now() - start);
    bytes = Math.max(bytes, Buffer.byteLength(line));
  }
  result.persistentTcp = statistics(times, bytes);
} finally {
  socket.destroy();
  await daemon.close();
}

const sim = { command: 'sim.run', experiment: { game, seeds: Array.from({ length: 128 }, (_, i) => i + 1),
  policies: ['merchant-first', 'engineer-first'], metrics: ['finalScore'], maxStepsPerRun: 32 } };
call(sim);
const start = performance.now();
const { base } = call(sim).data;
const duration = performance.now() - start;
const completed = Object.values(base.byPolicy).reduce((n, row) => n + row.completedRuns, 0);
const attempted = sim.experiment.seeds.length * sim.experiment.policies.length;
result.simulation = { attempted, completed, invalid: base.invalidStateCount, completedPerSecond: Math.round(completed * 1000 / duration) };
if (attempted !== completed) process.exitCode = 1;

call(load);
global.gc();
const before = process.memoryUsage().heapUsed;
for (let i = 0; i < 50; i++) call(batch);
global.gc();
result.memory = { actions: 5000, retainedHeapDeltaBytes: process.memoryUsage().heapUsed - before,
  peakRssKiB: process.resourceUsage().maxRSS };

for (const targeted of [false, true]) for (const rebuild of [true, false]) {
  const times = [];
  let bytes = 0;
  for (let i = 0; i < (rebuild ? 1 : 5); i++) {
    const start = performance.now();
    const stdout = execFileSync(process.execPath, ['scripts/game-kit.mjs', 'inspect', ...(targeted ? ['--game', game] : [])], {
      env: { ...process.env, GAME_KIT_REBUILD: rebuild ? '1' : '0' }, encoding: 'utf8',
    });
    if (!JSON.parse(stdout).ok) throw new Error(stdout);
    times.push(performance.now() - start);
    bytes = Math.max(bytes, Buffer.byteLength(stdout));
  }
  const key = rebuild ? 'coldCliRebuild' : 'cachedCli';
  result[targeted ? key + 'SingleGame' : key] = statistics(times, bytes);
}
console.log(JSON.stringify(result, null, 2));
