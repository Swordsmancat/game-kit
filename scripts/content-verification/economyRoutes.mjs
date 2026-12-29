import assert from 'node:assert/strict';

const compass = 'relic-compass';
const flask = 'ember-flask';
const plate = 'aegis-plate';
const merchant = { kind: 'choose_opening', doctrine: 'merchant' };
const settle = { kind: 'settle' };
const decide = decision => ({ kind: 'decide', decision });
const resolve = accept => ({ kind: 'resolve_event', accept });
const buy = itemId => ({ kind: 'buy_item', itemId });
const confirm = settlementId => ({ kind: 'confirm_settlement', settlementId });
const offer = (state, id) => state.shop.find(row => row.id === id);
const tokens = score => Math.max(1, Math.floor(score / 25));
const settlement = (run, finalScore) => ({ settlementId: `settle-${run}`, finalScore, metaTokens: tokens(finalScore) });
const turnEvent = (turn, decision, goldDelta) => ({ kind: 'turn_resolved', turn, decision, goldDelta });
const convoy = { kind: 'event_triggered', eventId: 'convoy-t2' };
const resolved = accepted => ({ kind: 'event_resolved', eventId: 'convoy-t2', accepted });

function reject(game, state, action) {
  const expected = structuredClone(state);
  assert.deepEqual(game.applyOutpostAction(state, action), { state: expected, events: [] }, `应拒绝 ${action.kind}`);
  assert.deepEqual(state, expected, `${action.kind} 改写了原状态`);
}

function checkSettlement(result, expected, preceding = []) {
  assert.deepEqual(result.events, [...preceding, { kind: 'run_settled', ...expected }]);
  assert.equal(result.state.phase, 'settled');
  assert.equal(result.state.score, expected.finalScore);
  assert.equal(result.state.settledRewardGranted, true);
  assert.deepEqual(result.state.pendingSettlement, expected);
}

// Seed 125 rolls 18 on each harvest. Only the first three rolls can fund purchases.
function fund(game, runs, shopCostOverrides) {
  const initial = game.createInitialOutpostState(125, { metaCompletedRuns: runs, overrides: { shopCostOverrides } });
  let state = game.applyOutpostAction(initial, merchant).state;
  for (const turn of [1, 2, 3]) {
    const result = game.applyOutpostAction(state, decide('harvest'));
    assert.deepEqual(result.events, [turnEvent(turn, 'harvest', 18), ...(turn === 2 ? [convoy] : [])]);
    state = result.state;
    if (turn === 2) {
      assert.equal(state.gold, 76);
      assert.equal(state.hull, 8);
      reject(game, state, decide('harvest'));
      const accepted = game.applyOutpostAction(state, resolve(true));
      assert.deepEqual(accepted.events, [resolved(true)]);
      state = accepted.state;
      assert.equal(state.gold, 94);
      assert.equal(state.hull, 4);
      reject(game, state, resolve(true));
    }
  }
  assert.deepEqual([state.phase, state.turn, state.gold, state.score, state.hull], ['playing', 4, 112, 90, 3]);
  return state;
}

function spend(game, state, row) {
  const { id, cost, scoreBonus, requires } = row;
  const entry = offer(state, id);
  assert.deepEqual([entry.cost, entry.scoreBonus, entry.requires, entry.sold], [cost, scoreBonus, requires ? [requires] : [], false], id);
  const expected = { ...state, gold: state.gold - cost, score: state.score + scoreBonus, bag: [...state.bag, id],
    shop: state.shop.map(item => item.id === id ? { ...item, sold: true } : item) };
  const result = game.applyOutpostAction(state, buy(id));
  assert.deepEqual(result, { state: expected, events: [{ kind: 'item_bagged', itemId: id, cost, bagCount: expected.bag.length }] });
  return result.state;
}

function checkRules(game, rows, targets, samples) {
  const initial = game.createInitialOutpostState(101);
  reject(game, initial, settle);
  const opened = game.applyOutpostAction(initial, merchant).state;
  reject(game, opened, merchant);
  const early = game.applyOutpostAction(opened, settle);
  checkSettlement(early, settlement('run-101-1', 0));
  reject(game, early.state, settle);
  reject(game, early.state, buy(compass));
  const alchemist = game.applyOutpostAction(initial, { kind: 'choose_opening', doctrine: 'alchemist' }).state;
  const threshold = game.applyOutpostAction(game.applyOutpostAction(alchemist, decide('scout')).state, settle);
  checkSettlement(threshold, settlement('run-101-1', 50));
  const scout = game.applyOutpostAction(opened, decide('scout')).state;
  const event = game.applyOutpostAction(scout, decide('fortify')).state;
  const declined = game.applyOutpostAction(event, resolve(false));
  assert.deepEqual(declined.events, [resolved(false)]);
  assert.deepEqual([declined.state.gold, declined.state.hull, declined.state.score, declined.state.activeEvent], [56, 10, 60, null]);
  reject(game, declined.state, resolve(true));
  const manual = game.applyOutpostAction(declined.state, settle);
  checkSettlement(manual, settlement('run-101-1', 60));
  samples.push({ early: early.state.pendingSettlement, threshold: threshold.state.pendingSettlement,
    declined: manual.state.pendingSettlement, gold: manual.state.gold });

  assert.equal(game.MAX_SHOP_GOLD, 112, '最后一次采集不能用于购买');
  for (const target of targets) {
    const path = [target];
    while (path[0].requires) {
      const prerequisite = rows.get(path[0].requires);
      assert.ok(prerequisite && !path.includes(prerequisite), `${target.id} 前置链无效`);
      path.unshift(prerequisite);
    }
    let state = fund(game, target.unlockMetaRuns);
    for (const row of path) state = spend(game, state, row);
    const { score, gold, bag } = state;
    const last = game.applyOutpostAction(state, decide('harvest'));
    samples.push({ seed: 125, runs: target.unlockMetaRuns, bag, gold, score, finalGold: last.state.gold, settlement: last.state.pendingSettlement });
    checkSettlement(last, settlement('run-125-1', score + 20), [turnEvent(4, 'harvest', 18)]);
    assert.deepEqual([last.state.gold, last.state.turn, last.state.hull], [gold + 18, 4, 2]);
    reject(game, last.state, decide('harvest'));
    reject(game, last.state, settle);
  }
}

// Read the rendered badges and the event stream together, without dispatching through the debug adapter.
function readLedger(source) {
  const { phase, turn, gold, score, hull, bag, metaCompletedRuns, metaTokens, events, saveStatus } = JSON.parse(source.textContent);
  const badges = ['phase', 'turn', 'gold', 'score', 'bag', 'meta'].map(id => {
    const node = document.querySelector(`[data-testid="stat-${id}"]`);
    return node?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? node.innerText : null;
  });
  return { phase, turn, gold, score, hull, bag, metaCompletedRuns, metaTokens, events, saveStatus, badges };
}

async function play(page, click, row, samples) {
  const debug = page.getByTestId('outpost-debug');
  const { cost, scoreBonus: bonus } = row;
  const first = settlement('run-101-1', bonus + 135);
  const second = settlement('run-101-2', 80);
  let runs = 0, total = 0, saveStatus = 'empty';
  async function step(id, phase, turn, gold, score, hull, bag, ...events) {
    if (id === 'reload') {
      await page.reload();
      saveStatus = 'ok';
    } else if (id) await click(page, id);
    const actual = await debug.evaluate(readLedger);
    samples.push({ action: id || 'entry', ...actual });
    assert.deepEqual(actual, { phase, turn, gold, score, hull, bag, metaCompletedRuns: runs, metaTokens: total, events, saveStatus,
      badges: [`Phase: ${phase}`, `Turn ${turn}/4`, `Gold ${gold}`, `Score ${score}`, `Bag (${bag.length}): ${bag.join(', ') || '-'}`,
        `Meta Runs ${runs} · Tokens ${total}`] }, `实机收支与结算不符 ${id}`);
  }
  await step('', 'opening', 1, 20, 0, 10, []);
  await step('open-merchant', 'playing', 1, 40, 0, 10, [], { kind: 'opening_selected', doctrine: 'merchant' });
  await step(`buy-${compass}`, 'playing', 1, 40 - cost, bonus, 10, [compass], { kind: 'item_bagged', itemId: compass, cost, bagCount: 1 });
  await step('harvest', 'playing', 2, 55 - cost, bonus + 20, 9, [compass], turnEvent(1, 'harvest', 15));
  await step('scout', 'playing', 3, 68 - cost, bonus + 55, 7, [compass], turnEvent(2, 'scout', 13), convoy);
  assert.equal(await page.getByTestId('turn-actions').count(), 0);
  await step('event-accept', 'playing', 3, 86 - cost, bonus + 85, 3, [compass], resolved(true));
  await step('fortify', 'playing', 4, 90 - cost, bonus + 100, 6, [compass], turnEvent(3, 'fortify', 4));
  runs = 1;
  total = first.metaTokens;
  await step('scout', 'settled', 4, 97 - cost, first.finalScore, 4, [compass], turnEvent(4, 'scout', 7), { kind: 'run_settled', ...first });
  assert.equal(await page.getByTestId('shop-row').count(), 0);
  await step('reload', 'settled', 4, 97 - cost, first.finalScore, 4, [compass]);
  await step('restart', 'opening', 1, 20, 0, 10, [], { kind: 'run_restarted', seed: 101 });
  const vial = ['starter-vial'];
  await step('open-alchemist', 'playing', 1, 20, 15, 10, vial, { kind: 'opening_selected', doctrine: 'alchemist' });
  await step('scout', 'playing', 2, 32, 50, 8, vial, turnEvent(1, 'scout', 12));
  await step('harvest', 'playing', 3, 49, 70, 7, vial, turnEvent(2, 'harvest', 17), convoy);
  await step('event-decline', 'playing', 3, 49, 80, 7, vial, resolved(false));
  runs++;
  total += second.metaTokens;
  await step('settle', 'settled', 3, 49, 80, 7, vial, { kind: 'run_settled', ...second });
}

function checkMigration(game, old, prior, samples) {
  // Generate an actual purchased run using the previous table, then encode only the v1 fields and names.
  const runs = Math.max(1, ...Array.from(prior.values(), row => row.unlockMetaRuns));
  function purchasedRun(overrides) {
    let state = fund(old, runs, overrides);
    for (const id of [compass, flask]) state = spend(old, state, prior.get(id));
    return state;
  }
  const previous = purchasedRun();
  const legacy = { ...previous, runId: undefined, pendingSettlement: undefined, migrationLog: undefined };
  const storage = game.createMemoryStorage();
  const key = 'verify-v1';
  const store = () => game.createOutpostSaveStore({ key, getStorage: () => storage });
  const v1 = state => JSON.stringify({ formatVersion: 1, gameVersion: '0.1.0', contentVersion: '1', state });
  const roundTrip = state => {
    assert.equal(store().save(state), true);
    const saved = store().load();
    assert.deepEqual(saved, { status: 'ok', formatVersion: 2, state });
    return saved;
  };
  const raw = v1({ ...legacy, bag: ['old-compass', 'legacy-flask'] });
  storage.setItem(key, raw);
  const migrated = store().load();
  assert.deepEqual(migrated, { status: 'migrated', formatVersion: 2, state: { ...previous, runId: 'run-125-migrated',
    migrationLog: ['renamed_item:old-compass->relic-compass', 'renamed_item:legacy-flask->ember-flask'] } });
  assert.equal(storage.getItem(key), raw);
  const saved = roundTrip(migrated.state);
  samples.push({ from: 1, to: migrated.formatVersion, bag: saved.state.bag, reloaded: saved.status,
    gold: saved.state.gold, score: saved.state.score, shop: saved.state.shop, migrationLog: saved.state.migrationLog });
  reject(game, saved.state, buy(compass));
  reject(game, saved.state, buy(flask));
  const purchased = spend(game, saved.state, prior.get(plate));
  const pending = settlement('run-125-migrated', purchased.score);
  const result = game.applyOutpostAction(purchased, settle);
  checkSettlement(result, pending);
  const resumed = roundTrip(result.state).state;
  reject(game, resumed, settle);
  reject(game, resumed, confirm('settle-run-125-1'));
  const confirmed = game.applyOutpostAction(resumed, confirm(pending.settlementId));
  assert.deepEqual(confirmed, { state: { ...resumed, pendingSettlement: null }, events: [] });
  const done = roundTrip(confirmed.state).state;
  reject(game, done, settle);
  reject(game, done, confirm(pending.settlementId));
  samples.push({ purchased: plate, gold: done.gold, pending: resumed.pendingSettlement, confirmed: done.pendingSettlement });

  // A tuned old quote must differ even when only migration code changed and both catalogs are identical.
  const cost = game.SHOP_ROWS.find(row => row.id === plate).cost === 1 ? 2 : 1;
  const tuned = purchasedRun({ [plate]: cost });
  storage.setItem(key, v1({ ...legacy, shop: tuned.shop, bag: ['old-compass', 'legacy-flask', flask, 'removed_v1'], sectorId: 'retired', activeQuestId: 'retired' }));
  const repaired = store().load();
  assert.deepEqual(repaired, { status: 'migrated', formatVersion: 2, state: { ...migrated.state, gold: previous.gold + 10,
    shop: tuned.shop, sectorId: 'frontier-alpha', activeQuestId: 'quest-001', migrationLog: [...migrated.state.migrationLog,
      'deleted_item_compensated:removed_v1', 'missing_sector_fallback:retired->frontier-alpha', 'incomplete_quest_rebound:retired->quest-001'] } });
  const reloaded = roundTrip(repaired.state).state;
  const charged = spend(game, reloaded, { ...prior.get(plate), cost });
  samples.push({ repaired: repaired.state.migrationLog, gold: reloaded.gold, quote: cost, remaining: charged.gold });

  for (const [label, blob, status] of [
    ['json', '{', 'corrupt'], ['v1', v1({ ...legacy, bag: null }), 'corrupt'],
    ['v2', JSON.stringify({ formatVersion: 2, state: { ...previous, gold: '112' } }), 'corrupt'],
    ['future', JSON.stringify({ formatVersion: 3, state: previous }), 'incompatible_future'],
  ]) {
    storage.setItem(key, blob);
    const loaded = store().load();
    const overwritten = store().save(done);
    samples.push({ label, status: loaded.status, overwritten });
    assert.equal(loaded.status, status);
    assert.equal(loaded.state, null);
    assert.equal(overwritten, false);
    assert.equal(storage.getItem(key), blob, `${label} 存档未受保护`);
  }
}

export function economyRoutes({ tables, changes, before, runtime, affected = [], click }) {
  return {
    async 'economy.balance'(samples) {
      const game = await runtime.rules();
      const rows = new Map(tables.items.map(row => [row.id, row]));
      const ids = new Set([compass]);
      for (const { table, id } of [...changes, ...affected]) if (table === 'items' && rows.has(id)) ids.add(id);
      checkRules(game, rows, Array.from(ids, id => rows.get(id)), samples);
    },
    async 'economy.settlement'(samples) {
      const row = tables.items.find(item => item.id === compass);
      await runtime.visit(samples, async page => {
        await play(page, click, row, samples);
        await runtime.shot(page, samples);
      });
    },
    async 'save.migration'(samples) {
      const [old, game] = await Promise.all([runtime.oldRules(), runtime.rules()]);
      assert.deepEqual(old.SHOP_ROWS, before.tables.items);
      checkMigration(game, old, new Map(before.tables.items.map(row => [row.id, row])), samples);
    },
  };
}
