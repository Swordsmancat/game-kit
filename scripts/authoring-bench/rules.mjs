import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { discoverWorkspaceAliases } from '../workspaceAliases.mjs';
import { root } from './projects.mjs';

async function load(project, outfile, modules) {
  const contents = modules.map(path => `export * from '${path}';`).join('\n');
  await build({
    stdin: { contents, resolveDir: project }, outfile, bundle: true, platform: 'node', format: 'esm',
    target: 'node22', packages: 'external', alias: discoverWorkspaceAliases(root), logLevel: 'silent',
  });
  return import(pathToFileURL(outfile).href);
}

const compass = 'relic-compass';
const dial = 'lunar-dial';
const merchant = { kind: 'choose_opening', doctrine: 'merchant' };
const buy = itemId => ({ kind: 'buy_item', itemId });
const offer = (state, id) => state.shop.find(item => item.id === id);

async function outpost(task, before, project, scratch) {
  const modules = ['./src/core/outpostState.ts', './src/core/contentCatalog.ts', './src/core/saveMigration.ts'];
  const old = await load(before, join(scratch, 'old.mjs'), [...modules, '@game-kit/core']);
  const game = await load(project, join(scratch, 'current.mjs'), [...modules, './src/dev/adapter.ts']);
  const { applyOutpostAction: act, createInitialOutpostState: start } = game;
  const price = task === 'price' ? 12 : 15;
  const adapter = game.createOutpostDevAdapter();
  const defaults = Object.fromEntries(adapter.parameters.parameters.map(p => [p.id, p.defaultValue]));
  assert.equal(defaults['shop.relic-compass.cost'], price, 'Adapter tuning default');
  const opening = adapter.scenarios.find(s => s.id === adapter.defaultScenario);
  for (const params of [defaults, {}]) {
    assert.equal(offer(opening.createInitialState(101, params), compass)?.cost, price, 'Adapter opening');
  }
  const catalog = game.OUTPOST_ITEMS.filter(item => item.id !== dial);
  assert.deepEqual(catalog, old.OUTPOST_ITEMS.map(item => item.id === compass ? { ...item, cost: price } : item));
  assert.deepEqual(game.OUTPOST_QUESTS, old.OUTPOST_QUESTS, 'Existing quest rewards');
  assert.deepEqual(game.OUTPOST_EVENTS, old.OUTPOST_EVENTS, 'Existing events');
  for (const seed of [101, 937]) {
    for (const metaCompletedRuns of [0, 1, 2]) {
      const now = start(seed, { metaCompletedRuns });
      const prior = old.createInitialOutpostState(seed, { metaCompletedRuns });
      assert.equal(offer(prior, compass)?.cost, 15, 'Expected original 15g fixture');
      assert.deepEqual(now.shop.filter(item => item.id !== dial), prior.shop.map(item =>
        item.id === compass ? { ...item, cost: price } : item), 'Shop rotation or prerequisites');
      assert.equal(now.shop.filter(item => item.id === dial).length, Number(task === 'unlock' && metaCompletedRuns >= 1), 'Meta unlock');
    }
  }
  function rejected(state, itemId) {
    const original = structuredClone(state);
    assert.deepEqual(act(state, buy(itemId)), { state: original, events: [] }, `Unexpected purchase: ${itemId}`);
  }
  function purchase(state, itemId, cost, scoreBonus) {
    const { gold, score, bag } = state;
    const result = act(state, buy(itemId));
    assert.equal(result.state.gold, gold - cost, 'Gold charged');
    assert.equal(result.state.score, score + scoreBonus, 'Score earned');
    assert.equal(offer(result.state, itemId)?.sold, true);
    assert.deepEqual(result.state.bag, [...bag, itemId]);
    assert.deepEqual(result.events, [{ kind: 'item_bagged', itemId, cost, bagCount: bag.length + 1 }]);
    rejected(result.state, itemId);
    return result.state;
  }
  const first = act(start(101), merchant).state;
  assert.equal(first.gold, 40);
  rejected(first, 'ember-flask');
  rejected(first, dial);
  rejected({ ...first, gold: price - 1 }, compass);
  const bought = purchase(first, compass, price, 40);
  purchase(bought, 'ember-flask', 20, 55);

  // Persist an actual old offer with the old writer, then read it through the candidate's save store.
  const storage = old.createMemoryStorage();
  const getStorage = () => storage;
  const previous = old.applyOutpostAction(old.createInitialOutpostState(101), merchant).state;
  assert.ok(old.createOutpostSaveStore({ getStorage }).save(previous));
  const resumed = game.createOutpostSaveStore({ getStorage }).load().state;
  assert.deepEqual(resumed, previous, 'Old save should retain its original shop');
  purchase(resumed, compass, 15, 40);
  const migrated = game.migrateOutpostSaveV1ToV2({ ...previous, bag: ['old-compass'] });
  assert.deepEqual(migrated.bag, [compass]);
  assert.equal(offer(migrated, compass)?.cost, 15);
  const restarted = act(resumed, { kind: 'restart', metaCompletedRuns: 1 }).state;
  assert.equal(offer(restarted, compass)?.cost, price, 'Restarted shop');
  if (task === 'unlock') {
    const item = game.OUTPOST_ITEMS.find(row => row.id === dial);
    assert.deepEqual(item.requires, [compass]);
    const locales = game.buildOutpostLocales();
    assert.equal(locales['en-US'][item.nameKey], 'Lunar Dial');
    assert.equal(locales['zh-CN'][item.nameKey], '月影盘');
    assert.equal(item.icon, 'sprites/outpost-hull.png');
    assert.equal(item.sfx, 'audio/trade-coin.aud');
    for (const asset of [item.icon, item.sfx]) {
      assert.ok(game.OUTPOST_ASSET_MANIFEST.assets.some(a => a.outputPath === asset && a.selectedInBuild), asset);
    }
    const unlocked = act(restarted, merchant).state;
    rejected(unlocked, dial);
    purchase(purchase(unlocked, compass, 15, 40), dial, 19, 65);
  }
  return { price, gold: bought.gold, bag: bought.bag, savedPrice: 15, restartedPrice: price, dialUnlocked: !!offer(restarted, dial) };
}

const routes = {
  enemy: 't1 t1 b0 t0 b1 t2 t1 t1 b0 t2 b0 t0 t0 b1 t1 b0 f2',
  level: 't1 t1 t0 b1 t0 b1 t2 t1 t1 t2 b0 t0 t0 t1 b0 f2',
  ui: 't1 t1 t0 t0 b1 t2 t1 t1 t2 b0 t0 t0 t1 b0 f2',
};

async function beacon(task, project, scratch) {
  const { initialState, step, legal } = await load(project, join(scratch, 'current.mjs'), ['./src/core/game.ts']);
  const shoot = (state, lane) => step(state, { kind: 'fire', lane });
  const start = initialState();
  assert.equal(start.hull, 3);
  assert.equal(start.attack, 100);
  assert.equal(legal(start, { kind: 'equip', id: 'dawn' }), false);
  assert.deepEqual(start.enemies, [{ id: 'first', enemy: 'skiff', hp: 180, lane: 1, distance: 4 }]);
  const first = shoot(start, 1);
  assert.equal(first.feedback, `潮矛 · ${task === 'ui' ? '直击' : '命中'} 100`);
  assert.equal(first.feedbackColor, task === 'ui' ? '#89fcf2' : '#ffcf68');
  assert.equal(first.kills, 0);
  assert.equal(first.turn, 1);
  const extra = task === 'level' ? [{ id: 'reinforcement', enemy: 'shell', lane: 0, distance: 5, hp: 100 }] : [];
  assert.deepEqual(first.enemies, [{ ...start.enemies[0], hp: 80, distance: 3 }, ...extra]);
  const second = shoot(first, 1);
  assert.equal(second.kills, 1);
  assert.deepEqual(second.enemies, task === 'enemy'
    ? [0, 2].map(lane => ({ id: `first/${lane}`, enemy: 'shard', lane, distance: 2, hp: 60 }))
    : extra.map(ship => ({ ...ship, distance: 4 })));
  if (task === 'level') {
    const next = shoot(first, 0);
    assert.deepEqual(next.enemies.map(ship => ship.enemy), ['skiff', 'shard', 'shard']);
    assert.equal(next.events.filter(event => event.id === 'reinforcement' && event.kind === 'split').length, 1);
  }
  assert.equal(shoot(start, 0).feedback, '空过一潮');
  let win = initialState();
  const weapons = { t: 'tide', b: 'bell', f: 'flare' };
  for (const [key, lane] of routes[task].split(' ')) {
    if (win.weapon !== weapons[key]) win = step(win, { kind: 'equip', id: weapons[key] });
    win = shoot(win, Number(lane));
  }
  assert.equal(win.phase, 'won', 'Retained winning route');
  let loss = initialState();
  while (loss.phase === 'playing' && loss.turn < 32) loss = shoot(loss, 0);
  assert.equal(loss.phase, 'lost', 'Unprotected lanes still lose');
  assert.deepEqual(initialState(), start);
  return { first: first.enemies, second: second.enemies, winningRoute: routes[task], winHull: win.hull, lossTurn: loss.turn };
}

export async function checkRules(task, before, project, scratch) {
  return task === 'price' || task === 'unlock' ? outpost(task, before, project, scratch) : beacon(task, project, scratch);
}
