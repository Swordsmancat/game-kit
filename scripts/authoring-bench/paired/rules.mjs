import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { discoverWorkspaceAliases } from '../../workspaceAliases.mjs';
import { root } from '../projects.mjs';

const alias = discoverWorkspaceAliases(root);
const shop = ['./src/core/outpostState.ts'];
const saves = [...shop, './src/core/saveMigration.ts'];

// Each revision gets a new module URL so static JSON imports cannot retain an earlier price.
async function load(project, scratch, name, modules = ['./src/core/game.ts']) {
  const outfile = join(scratch, `${name}.mjs`);
  const contents = modules.map(path => `export * from '${path}';`).join('\n');
  await build({
    stdin: { contents, resolveDir: project }, outfile, bundle: true, platform: 'node', format: 'esm',
    target: 'node22', packages: 'external', alias, logLevel: 'silent',
  });
  return import(pathToFileURL(outfile).href);
}

function weapons(old, game, original) {
  function hit(rules, weapon, damage, counter) {
    const { state, events } = rules.fight(rules.start(), { kind: 'attack', weapon });
    assert.deepEqual(events, [
      { kind: 'strike', target: 'guard', weapon, damage },
      { kind: 'strike', target: 'player', weapon: 'w20', damage: counter },
    ]);
    assert.deepEqual(state, { guardHp: 310 - damage, playerHp: 600 - counter });
    return state;
  }
  const rare = original.weapons.filter(row => row.rarity === 'rare');
  assert.equal(rare.length, 20);
  for (const { id, attack } of rare) {
    hit(old, id, attack, 295);
    hit(game, id, Math.min(attack + 10, 300), 300);
  }
  return { tested: rare.map(row => row.id), guardWeapon: 'w20', control: 'sling',
    before: hit(old, 'sling', 30, 295), after: hit(game, 'sling', 30, 300) };
}

function links(game) {
  function play(state, action) {
    assert.ok(game.legal(state, action), `第 ${state.turn} 回合非法操作 ${JSON.stringify(action)}`);
    return game.step(state, action);
  }
  const fire = (state, lane) => play(state, { kind: 'fire', lane });
  const first = fire(game.initialState(), 1);
  const third = fire(fire(first, 1), 0);
  const split = (arrival, next, id) => {
    const enemy = arrival.enemies.find(row => row.id === id);
    assert.deepEqual(enemy, { id, enemy: 'echo', hp: 100, lane: 0, distance: 5 });
    assert.ok(next.events.some(event => event.kind === 'split' && event.id === id));
    const children = next.enemies.filter(row => row.id.startsWith(`${id}/`));
    assert.deepEqual(children.map(row => [row.enemy, row.lane, row.hp]), [['shard', 1, 60], ['shard', 2, 60]]);
    return { turn: arrival.turn, enemy, children };
  };
  const reinforcement = split(first, third, 'reinforcement');
  const fork = split(third, fire(third, 0), 'fork');
  // The original level-plus-reinforcement winning line is replayed from a clean start.
  const route = 't1 t1 t0 b1 t0 b1 t2 t1 t1 t2 b0 t0 t0 t1 b0 f2';
  const weapons = { t: 'tide', b: 'bell', f: 'flare' };
  let state = game.initialState();
  for (const [key, lane] of route.split(' ')) {
    const id = weapons[key];
    if (state.weapon !== id) state = play(state, { kind: 'equip', id });
    state = fire(state, Number(lane));
  }
  assert.equal(state.phase, 'won');
  return { reinforcement, fork, route, phase: state.phase, kills: state.kills, hull: state.hull };
}

const compass = 'relic-compass';
const flask = 'ember-flask';

function open(game, initial = game.createInitialOutpostState(101)) {
  const { state } = game.applyOutpostAction(initial, { kind: 'choose_opening', doctrine: 'merchant' });
  assert.equal(state.gold, 40);
  return state;
}

function buy(game, state, cost, itemId = compass) {
  assert.equal(state.shop.find(row => row.id === itemId)?.cost, cost);
  const next = game.applyOutpostAction(state, { kind: 'buy_item', itemId });
  assert.equal(next.state.gold, state.gold - cost);
  assert.deepEqual(next.state.bag, [...state.bag, itemId]);
  assert.deepEqual(next.events, [{ kind: 'item_bagged', itemId, cost, bagCount: state.bag.length + 1 }]);
  return next.state;
}

function save(old, game) {
  const storage = old.createMemoryStorage();
  const options = { getStorage: () => storage };
  const previous = open(old);
  assert.ok(old.createOutpostSaveStore(options).save(previous));
  const resumed = game.createOutpostSaveStore(options).load();
  assert.equal(resumed.status, 'ok');
  assert.deepEqual(resumed.state, previous);
  const restart = game.applyOutpostAction(resumed.state, { kind: 'restart' }).state;
  const remaining = {
    old: buy(game, resumed.state, 15).gold,
    fresh: buy(game, open(game), 12).gold,
    restart: buy(game, open(game, restart), 12).gold,
  };

  // Exercise the actual v1 envelope reader, migration, write-back and v2 reload.
  const key = 'paired-v1';
  const store = game.createOutpostSaveStore({ ...options, key });
  storage.setItem(key, JSON.stringify({ formatVersion: 1, gameVersion: '0.1.0', contentVersion: '1',
    state: { ...previous, runId: undefined, migrationLog: undefined, pendingSettlement: undefined } }));
  const migrated = store.load();
  assert.equal(migrated.status, 'migrated');
  assert.equal(migrated.formatVersion, 2);
  assert.equal(migrated.state.runId, `run-${previous.seed}-migrated`);
  assert.deepEqual(migrated.state.shop, previous.shop);
  const bought = buy(game, migrated.state, 15);
  assert.ok(store.save(bought));
  const reloaded = store.load();
  assert.equal(reloaded.status, 'ok');
  assert.deepEqual(reloaded.state, bought);
  return { remaining, migration: { from: 1, to: migrated.formatVersion, status: migrated.status,
    reloaded: reloaded.status, gold: reloaded.state.gold } };
}

export async function behavior(base, project, scratch, rounds, prior) {
  const { task, document } = base;
  if (task === 'weapons') {
    const old = await load(prior, scratch, 'original');
    return weapons(old, await load(project, scratch, 'current'), JSON.parse(base.files.get(document)).tables);
  }
  if (task === 'links') return links(await load(project, scratch, 'current'));
  if (task === 'save') {
    const old = await load(prior, scratch, 'original', [...saves, '@game-kit/core']);
    return save(old, await load(project, scratch, 'current', saves));
  }
  if (task === 'conflict') {
    const old = await load(prior, scratch, 'concurrent', shop);
    const before = buy(old, buy(old, open(old), 15), 21, flask);
    const game = await load(project, scratch, 'merged', shop);
    const both = buy(game, buy(game, open(game), 12), 21, flask);
    return { priorGold: before.gold, gold: both.gold, bag: both.bag };
  }
  const balances = [];
  for (const [index, path] of [...rounds, project].entries()) {
    const game = await load(path, scratch, `round-${index}`, shop);
    balances.push(buy(game, open(game), [12, 14, 11][index]).gold);
  }
  return { balances };
}
