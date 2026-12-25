import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { saveJson } from './evidence.mjs';

export const forkUsage = `node scripts/play-evidence/persona-panel.mjs fork --adapter TRUSTED_MODULE.mjs --project-dir GAME_DIR --build BUILD --platform PLATFORM --scenario SCENARIO --seed UINT32 --out NEW_FILE.json [--budget-ms 60000] [--search-ms 180000] [--later-ms 120000]`;

const hash = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const text = (value) => typeof value === 'string' && value.trim().length > 0;
const amount = (value) => Number.isFinite(value) && value >= 0;
const duration = (value) => Number.isSafeInteger(value) && value > 0;
const digest = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const fields = ['build', 'platform', 'scenario', 'seed'];
const validSeed = (seed) => typeof seed === 'string' && /^(0|[1-9]\d*)$/.test(seed) && Number(seed) <= 0xffffffff;
const validChoices = (choices) => Array.isArray(choices) && choices.length === 2 && choices[0] !== choices[1] &&
  choices.every((id) => text(id) && id !== 'idle');

function options(args) {
  const names = [...fields, 'adapter', 'project-dir', 'out', 'budget-ms', 'search-ms', 'later-ms'];
  const { values } = parseArgs({ args, options: Object.fromEntries(names.map((name) => [name, { type: 'string' }])) });
  for (const name of names) {
    if (!name.endsWith('-ms') && !text(values[name])) throw new Error(`fork requires --${name}`);
  }
  if (!validSeed(values.seed)) throw new Error('--seed must be a uint32 decimal string');
  const ms = (name, fallback) => {
    const raw = values[name] ?? String(fallback);
    if (!/^[1-9]\d*$/.test(raw) || !duration(Number(raw))) throw new Error(`Invalid --${name}`);
    return Number(raw);
  };
  return {
    conditions: Object.fromEntries(fields.map((name) => [name, values[name]])),
    adapterPath: resolve(values.adapter), projectDir: resolve(values['project-dir']), out: resolve(values.out),
    budgetMs: ms('budget-ms', 60000), searchMs: ms('search-ms', 180000), laterMs: ms('later-ms', 120000),
  };
}

function assertClock(game, state, ms, seed) {
  if (game.clockMs(state) !== ms || game.seed(state) !== seed) {
    throw new Error(`Rule clock or seed mismatch at ${ms} ms`);
  }
}

function transactionStatus(tx) {
  if (!Number.isSafeInteger(tx.beforeLevel) || tx.beforeLevel < 0 || !Number.isSafeInteger(tx.afterLevel) ||
      !amount(tx.price) || !amount(tx.actualCost) || typeof tx.available !== 'boolean') return 'unverified';
  if (tx.confirmed === false && tx.afterLevel === tx.beforeLevel && tx.actualCost === 0) return 'failed';
  if (tx.confirmed === true && tx.available && tx.afterLevel === tx.beforeLevel + 1 &&
      Math.abs(tx.actualCost - tx.price) <= Number.EPSILON * Math.max(1, tx.price, tx.balanceAfter) * 4) return 'purchased';
  return 'unverified';
}

// Always apply the real action, even for a rejected quote. A positive receipt,
// the specific level increase and the observed debit must agree independently.
function attempt(game, state, choice, ms, seed) {
  const before = game.balance(state);
  const { price, level, available } = game.quote(state, choice);
  const result = game.purchase(structuredClone(state), choice);
  assertClock(game, result.state, ms, seed);
  const after = game.balance(result.state);
  const tx = {
    choice, price: amount(price) ? price : null, available: typeof available === 'boolean' ? available : null,
    confirmed: typeof result.confirmed === 'boolean' ? result.confirmed : null,
    beforeLevel: Number.isSafeInteger(level) ? level : null,
    afterLevel: game.quote(result.state, choice).level ?? null,
    balanceAfter: amount(after) ? after : null,
    actualCost: amount(before) && amount(after) ? before - after : null,
  };
  tx.status = transactionStatus(tx);
  return { state: result.state, tx };
}

function observedUnlocks(game, state) {
  const ids = game.unlocks(state);
  if (ids == null) return null;
  if (!Array.isArray(ids) || !ids.every(text)) throw new Error('Expected unlock IDs or null');
  return ids;
}

function branch(game, start, choice, { budgetMs, conditions }, startMs, initialUnlocks) {
  const seed = Number(conditions.seed);
  const balance = game.balance(start);
  const idle = choice === 'idle';
  const first = idle ? {
    state: structuredClone(start), tx: { choice, status: 'idle', price: 0, actualCost: 0, balanceAfter: balance },
  } : attempt(game, start, choice, startMs, seed);
  let state = first.state;
  const valid = idle || first.tx.status === 'purchased';
  const seen = new Set(initialUnlocks);
  let unlocks = valid && initialUnlocks !== null ? [] : null;
  // Only probe the other item after buying. On idle each price is tested on a
  // separate clone. None of these probes affect the common wait-only protocol.
  const pending = valid ? game.choices.filter((id) => id !== choice) : [];
  const nextPurchaseMs = Object.fromEntries(pending.map((id) => [id, null]));
  const opportunity = Object.fromEntries(pending.map((id) => [id, 'outside-window']));
  let second = null;
  for (let atMs = 0; atMs <= budgetMs; atMs += game.stepMs) {
    if (atMs > 0) {
      state = game.advance(state);
      assertClock(game, state, startMs + atMs, seed);
    }
    if (unlocks) {
      const ids = observedUnlocks(game, state);
      if (!ids) unlocks = null;
      else for (const id of ids) {
        if (seen.has(id)) continue;
        seen.add(id);
        unlocks.push({ id, atMs });
      }
    }
    for (let i = pending.length - 1; i >= 0; i--) {
      const id = pending[i];
      const { available } = game.quote(state, id);
      if (available === false) continue;
      pending.splice(i, 1);
      if (available !== true) {
        opportunity[id] = 'unverified';
        continue;
      }
      const result = attempt(game, state, id, startMs + atMs, seed);
      opportunity[id] = result.tx.status;
      if (result.tx.status === 'purchased') {
        nextPurchaseMs[id] = atMs;
        if (!idle) second = { ...result, atMs };
      }
    }
  }
  const end = game.balance(state);
  const finalBalance = amount(end) ? end : null;
  return {
    second,
    row: {
      ...first.tx, elapsedMs: budgetMs, finalBalance,
      netYield: valid && finalBalance !== null ? finalBalance - balance : null,
      nextPurchaseMs: valid ? nextPurchaseMs : null, opportunity: valid ? opportunity : null, unlocks,
    },
  };
}

// Separate buy-both experiment. A zero gap concerns the measured resource only.
function compareOrder(game, seconds, startMs, { budgetMs, conditions }) {
  if (!seconds.every(Boolean)) return null;
  const bothByMs = Math.max(...seconds.map((second) => second.atMs));
  let lastDifferentMs = null;
  let gap = null;
  for (let atMs = Math.min(...seconds.map((second) => second.atMs)); atMs <= budgetMs; atMs += game.stepMs) {
    for (const second of seconds) {
      if (atMs <= second.atMs) continue;
      second.state = game.advance(second.state);
      assertClock(game, second.state, startMs + atMs, Number(conditions.seed));
    }
    if (atMs < bothByMs) continue;
    const left = game.balance(seconds[0].state);
    const right = game.balance(seconds[1].state);
    if (!amount(left) || !amount(right)) return null;
    gap = left - right;
    if (gap !== 0) lastDifferentMs = atMs;
  }
  return {
    secondPurchases: seconds.map(({ tx, atMs, state }) => ({ ...tx, atMs, finalBalance: game.balance(state) })),
    bothByMs, lastDifferentMs, finalGap: gap,
  };
}

function validOrder(start, choices, time) {
  const { orderEffect: effect, branches } = start;
  const times = [branches[0]?.nextPurchaseMs?.[choices[1]], branches[1]?.nextPurchaseMs?.[choices[0]]];
  if (times.includes(null)) return effect === null;
  const purchases = effect?.secondPurchases;
  return Array.isArray(purchases) && purchases.length === 2 && purchases.every((tx, i) =>
    tx?.choice === choices[1 - i] && tx.atMs === times[i] && time(tx.atMs) &&
    transactionStatus(tx) === 'purchased' && amount(tx.finalBalance)) &&
    effect.bothByMs === Math.max(...times) && effect.finalGap === purchases[0].finalBalance - purchases[1].finalBalance &&
    (effect.lastDifferentMs === null ? effect.finalGap === 0 : time(effect.lastDifferentMs) && effect.lastDifferentMs >= effect.bothByMs);
}

function completeStart(start, { choices, budgetMs, stepMs }) {
  if (!start || !digest(start.startHash) || !amount(start.balance) || !Array.isArray(start.branches) ||
      start.branches.length !== 3 || !Array.isArray(start.initialUnlocks) || !start.initialUnlocks.every(text)) return false;
  const idle = start.branches[2];
  const time = (ms) => amount(ms) && ms <= budgetMs && ms % stepMs === 0;
  return validOrder(start, choices, time) && start.branches.every((b, i) => {
    if (!b || b.choice !== (choices[i] ?? 'idle') || b.elapsedMs !== budgetMs || !amount(b.finalBalance) ||
        !amount(b.balanceAfter) || b.actualCost !== start.balance - b.balanceAfter ||
        b.netYield !== b.finalBalance - start.balance || b.vsIdle !== b.netYield - idle?.netYield ||
        !Array.isArray(b.unlocks) || !b.unlocks.every((u) => text(u?.id) && time(u.atMs))) return false;
    if (i === 2 ? b.status !== 'idle' || b.actualCost !== 0 :
        b.status !== 'purchased' || transactionStatus(b) !== 'purchased') return false;
    return choices.every((id) => id === b.choice || (b.opportunity?.[id] === 'purchased'
      ? time(b.nextPurchaseMs?.[id])
      : b.opportunity?.[id] === 'outside-window' && b.nextPurchaseMs?.[id] === null));
  });
}

function runStart(game, state, id, startMs, report) {
  const startHash = hash(state);
  const initialUnlocks = observedUnlocks(game, state);
  const runs = [...game.choices, 'idle'].map((choice) => branch(game, state, choice, report, startMs, initialUnlocks));
  const branches = runs.map((run) => run.row);
  const idle = branches[2];
  for (const row of branches) {
    row.vsIdle = row.netYield === null || idle.netYield === null ? null : row.netYield - idle.netYield;
  }
  const start = {
    id, startMs, startHash, balance: game.balance(state), initialUnlocks, branches,
    orderEffect: compareOrder(game, [runs[0].second, runs[1].second], startMs, report),
  };
  if (hash(state) !== startHash) throw new Error('Rule observer mutated the shared start');
  start.verified = completeStart(start, report);
  start.bestNetYield = null;
  if (start.verified) {
    const best = Math.max(...branches.map((row) => row.netYield));
    start.bestNetYield = branches.filter((row) => row.netYield === best).map((row) => row.choice);
  }
  return start;
}

function qualifies(report) {
  const { starts, choices, stepMs, budgetMs, searchMs, laterMs } = report;
  if (report.version !== 1 || report.evidenceSource !== 'simulation' || report.origin !== 'gameplay' ||
      !digest(report.rulesSha256) || !text(report.resource) || !text(report.adapterId) || !validChoices(choices) ||
      !text(report.gameVersion) || !text(report.contentVersion) ||
      !duration(stepMs) || ![budgetMs, searchMs, laterMs].every((ms) => duration(ms) && ms % stepMs === 0) ||
      !Array.isArray(starts) || (starts.length !== 2 && starts.length !== 3)) return false;
  const first = starts.at(-2);
  const later = starts.at(-1);
  if (starts.length === 3 && (starts[0]?.id !== 'opening' || starts[0].startMs !== 0 ||
      !Array.isArray(starts[0].branches) || starts[0].branches.some((b) => b?.status === 'unverified'))) return false;
  return first?.id === 'first-affordable' && later?.id === 'later' && amount(first.startMs) &&
    first.startMs <= searchMs && first.startMs % stepMs === 0 && later.startMs === first.startMs + laterMs &&
    first.startHash !== later.startHash && [first, later].every((s) => s.verified === true && completeStart(s, report));
}

// Local artifact integrity and condition binding, not a signature. Do not load
// executable code named by an evidence file when validating a submission.
export function verifyForkReport(report, conditions) {
  if (report?.verified !== true || !digest(report.sha256) || !validSeed(conditions?.seed) ||
      !fields.every((key) => text(conditions[key]) && report.conditions?.[key] === conditions[key])) return false;
  const { sha256, ...payload } = report;
  return hash(payload) === sha256 && qualifies(payload);
}

export async function runForkCommand(args) {
  const { conditions, adapterPath, projectDir, out, budgetMs, searchMs, laterMs } = options(args);
  const { createForkAdapter } = await import(pathToFileURL(adapterPath).href);
  if (typeof createForkAdapter !== 'function') throw new Error('Expected a createForkAdapter export');
  const game = await createForkAdapter({ projectDir, scenario: conditions.scenario });
  const { adapterId, origin, resource, choices, stepMs, rulesSha256, gameVersion, contentVersion } = game;
  if (!text(adapterId) || !text(resource) || !validChoices(choices) || !digest(rulesSha256) ||
      !['gameplay', 'synthetic'].includes(origin) || !text(gameVersion) || !text(contentVersion) ||
      !['initial', 'advance', 'balance', 'seed', 'clockMs', 'quote', 'purchase', 'unlocks'].every((k) => typeof game[k] === 'function')) {
    throw new Error('Invalid fork adapter metadata or rule API');
  }
  if (!duration(stepMs) || [budgetMs, searchMs, laterMs].some((ms) => ms % stepMs !== 0) ||
      (searchMs + laterMs + budgetMs * 15) / stepMs > 1000000) {
    throw new Error('Durations must use whole rule steps, with at most 1000000 total steps');
  }
  const report = {
    version: 1, evidenceSource: 'simulation', conditions, adapterId, origin, rulesSha256, gameVersion, contentVersion,
    resource, choices, stepMs, budgetMs, searchMs, laterMs, starts: [],
  };
  const seed = Number(conditions.seed);
  let state = game.initial(seed);
  let ms = 0;
  assertClock(game, state, ms, seed);
  const advance = () => {
    state = game.advance(state);
    ms += stepMs;
    assertClock(game, state, ms, seed);
  };
  const ready = () => choices.every((choice) => game.quote(state, choice).available === true);
  const observe = (id) => {
    if (!amount(game.balance(state))) throw new Error('Missing start balance');
    report.starts.push(runStart(game, state, id, ms, report));
  };
  if (!ready()) {
    observe('opening');
    while (ms < searchMs && !ready()) advance();
  }
  report.firstAffordableMs = ready() ? ms : null;
  if (report.firstAffordableMs !== null) {
    observe('first-affordable');
    const later = ms + laterMs;
    while (ms < later) advance();
    observe('later');
  }
  report.verified = qualifies(report);
  report.bestChanged = report.verified ? JSON.stringify(report.starts.at(-2).bestNetYield) !==
    JSON.stringify(report.starts.at(-1).bestNetYield) : null;
  report.sha256 = hash(report);
  mkdirSync(dirname(out), { recursive: true });
  saveJson(out, report);
  return report;
}
