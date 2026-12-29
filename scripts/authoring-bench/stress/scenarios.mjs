import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { discoverWorkspaceAliases } from '../../workspaceAliases.mjs';
import { edits, root, scope, snapshot } from '../projects.mjs';
import { checkRules } from '../rules.mjs';

const compass = 'relic-compass';
const flask = 'ember-flask';
const update = (target, id, changes) => ({ operation: 'update', target, where: { id }, changes });
const price = (cost, id = compass) => update('items', id, { cost });
const offer = (cost, id = compass) => [{ table: 'items', id, patch: { cost } }];
const original = base => JSON.parse(base.files.get(base.document)).tables;

export const reference = {
  weapons: { attacks: Object.fromEntries(Array.from({ length: 20 }, (_, i) =>
    [`w${String(i + 1).padStart(2, '0')}`, i === 19 ? 300 : (i + 2) * 10])) },
  asset: { sfx: edits.unlock.rows[0].sfx },
  enemy: { hp: 240, shots: [...Array.from({ length: 8 }, () => ['bell', 0]), ['tide', 1]] },
  prices: { prices: [12, 14, 11], undo: [3, 2, 1] },
  conflict: { edit: edits.price },
  save: { price: 12, remaining: { old: 25, fresh: 28, restart: 28 } },
};

// A new module for every committed revision. The authoring host's startup imports are stale by design.
const alias = discoverWorkspaceAliases(root);
async function load({ project, scratch }, name, modules = ['./src/core/game.ts']) {
  const outfile = join(scratch, `${name}.mjs`);
  const contents = modules.map(path => `export * from '${path}';`).join('\n');
  await build({
    stdin: { contents, resolveDir: project }, outfile, bundle: true, platform: 'node', format: 'esm',
    target: 'node22', packages: 'external', alias, logLevel: 'silent',
  });
  return import(pathToFileURL(outfile).href);
}

async function weapons(ctx, { attacks }) {
  const { base, tx } = ctx;
  const rare = original(base).weapons.filter(row => row.rarity === 'rare');
  assert.equal(rare.length, 20);
  const draft = { operation: 'update', target: 'weapons', where: { rarity: 'rare' }, changes: { attack: { add: 10 } } };
  const rejected = tx.reject({ edit: draft }, 'VALIDATION_FAILED', {
    code: 'RANGE', table: 'weapons', id: 'w20', field: 'attack', actual: 305,
  });
  assert.deepEqual(rejected.changes.map(({ id, after }) => [id, after.attack]), rare.map(row => [row.id, row.attack + 10]));
  assert.deepEqual(Object.keys(attacks).sort(), rare.map(row => row.id));
  const old = await load(ctx, 'original');
  const edit = rare.map(({ id }) => update('weapons', id, { attack: attacks[id] }));
  const deltas = rare.map(({ id, attack }) => ({ table: 'weapons', id, patch: { attack: Math.min(300, attack + 10) } }));
  const { incoming } = tx.commit(edit, deltas);
  assert.deepEqual(incoming, [{ table: 'enemies', id: 'guard', field: 'weapon', target: 'weapons', key: 'w20' }]);
  const game = await load(ctx, 'updated');
  function hit(rules, weapon, attack, counter) {
    const { state, events } = rules.fight(rules.start(), { kind: 'attack', weapon });
    assert.deepEqual(state, { guardHp: 310 - attack, playerHp: 600 - counter });
    assert.deepEqual(events, [
      { kind: 'strike', target: 'guard', weapon, damage: attack },
      { kind: 'strike', target: 'player', weapon: 'w20', damage: counter },
    ]);
    return state;
  }
  for (const { id, attack } of rare) {
    hit(old, id, attack, 295);
    hit(game, id, attacks[id], 300);
  }
  // The unchanged sling isolates the effect of the guard's reference to w20.
  return { incoming, control: 'sling', before: hit(old, 'sling', 30, 295), after: hit(game, 'sling', 30, 300) };
}

async function asset({ project, base, before, scratch, tx }, { sfx }) {
  const item = edits.unlock.rows[0];
  const create = path => ({ ...edits.unlock, rows: [{ ...item, sfx: path }] });
  const bad = 'audio/trade-coin.ogg';
  tx.reject({ edit: create(bad) }, 'VALIDATION_FAILED', {
    code: 'INVALID_ASSET', table: 'items', field: 'sfx', id: item.id, actual: bad,
  });
  const selected = original(base).items.find(row => row.id === flask).sfx;
  tx.commit(create(sfx), [{ table: 'items', id: item.id, patch: { ...item, sfx: selected } }]);
  assert.ok(scope('unlock', base, snapshot(project)).ok);
  // Also exercises manifest selection, locales, prerequisites, old saves and the actual purchase.
  return { selected, ...await checkRules('unlock', before, project, scratch) };
}

async function enemy(ctx, { hp, shots }) {
  const { tx } = ctx;
  const edit = value => update('enemies', 'skiff', { hp: value });
  tx.reject({ edit: edit(900) }, 'VALIDATION_FAILED', { code: 'UNWINNABLE', table: 'spawns' });
  assert.ok(Number.isInteger(hp) && hp >= 200 && hp <= 240, 'skiff 生命值须在 200 至 240 之间');
  assert.ok(Array.isArray(shots), '请提交完整的开火顺序');
  tx.commit(edit(hp), [{ table: 'enemies', id: 'skiff', patch: { hp } }]);
  const { initialState, tables, legal, step } = await load(ctx, 'corrected');
  let state = initialState();
  assert.deepEqual(state.enemies.map(row => row.hp), [hp, hp, hp]);
  const actions = [];
  function play(action) {
    assert.ok(legal(state, action), `第 ${state.turn} 回合非法操作 ${JSON.stringify(action)}`);
    state = step(state, action);
    actions.push(action);
  }
  for (const pair of shots) {
    assert.ok(Array.isArray(pair) && pair.length === 2, '每炮需提交武器 ID 和航道');
    const [weapon, lane] = pair;
    if (weapon !== state.weapon) play({ kind: 'equip', id: weapon });
    const unlocked = tables.weapons.every(w => w.unlockKills <= state.kills);
    play({ kind: 'fire', lane });
    if (state.phase === 'won') assert.ok(unlocked, '末炮前未解锁全部武器');
  }
  assert.equal(state.phase, 'won', '未提交完整胜法');
  return { hp, actions, phase: state.phase, kills: state.kills, hull: state.hull };
}

const merchant = { kind: 'choose_opening', doctrine: 'merchant' };
const shop = ['./src/core/outpostState.ts'];
const openShop = (game, start = game.createInitialOutpostState(101)) => game.applyOutpostAction(start, merchant).state;

function purchase(game, state, expected, itemId = compass) {
  const cost = state.shop.find(row => row.id === itemId)?.cost;
  assert.equal(cost, expected);
  const { gold, bag } = state;
  const next = game.applyOutpostAction(state, { kind: 'buy_item', itemId });
  assert.equal(next.state.gold, gold - expected);
  assert.deepEqual(next.state.bag, [...bag, itemId]);
  assert.deepEqual(next.events, [{ kind: 'item_bagged', itemId, cost, bagCount: bag.length + 1 }]);
  return next.state;
}

async function prices(ctx, { prices, undo }) {
  assert.ok(Array.isArray(prices) && prices.length === 3 && prices.every(Number.isSafeInteger), '需要三次整数价格');
  assert.ok(Array.isArray(undo) && undo.length === 3, '需要三次撤销编号');
  const balances = [];
  let cost = 15;
  for (const [index, adjust] of [n => n * 0.8, n => n + 2, n => n - 3].entries()) {
    cost = adjust(cost);
    ctx.tx.commit(price(prices[index]), offer(cost));
    const game = await load(ctx, `round-${index}`, shop);
    balances.push(purchase(game, openShop(game), cost).gold);
  }
  ctx.tx.reject({ undo: ctx.report.commits[0].undo }, 'STALE_REVISION');
  return { balances };
}

async function conflict(ctx, { edit }) {
  const { tx } = ctx;
  const pending = price(12);
  const { approval } = tx.preview(pending);
  tx.commit(price(21, flask), offer(21, flask));
  tx.reject({ edit: pending, approve: approval }, 'STALE_REVISION');
  assert.equal(edit.operation, 'update');
  tx.commit(edit, offer(12));
  const game = await load(ctx, 'merged', shop);
  const bought = purchase(game, openShop(game), 12);
  const both = purchase(game, bought, 21, flask);
  return { bag: both.bag, gold: both.gold };
}

async function save(ctx, answer) {
  assert.ok(Number.isSafeInteger(answer.price), '新价格必须是整数');
  const modules = [...shop, './src/core/saveMigration.ts'];
  const old = await load(ctx, 'original', [...modules, '@game-kit/core']);
  const storage = old.createMemoryStorage();
  const getStorage = () => storage;
  const previous = openShop(old);
  assert.equal(previous.gold, 40);
  assert.ok(old.createOutpostSaveStore({ getStorage }).save(previous));
  ctx.tx.commit(price(answer.price), offer(12));
  assert.ok(scope('price', ctx.base, snapshot(ctx.project)).ok);
  const game = await load(ctx, 'updated', modules);
  const resumed = game.createOutpostSaveStore({ getStorage }).load().state;
  assert.deepEqual(resumed, previous, '调价不能改变在途存档');
  const restart = game.applyOutpostAction(resumed, { kind: 'restart' }).state;
  const remaining = {
    old: purchase(game, resumed, 15).gold,
    fresh: purchase(game, openShop(game), 12).gold,
    restart: purchase(game, openShop(game, restart), 12).gold,
  };
  assert.deepEqual(answer.remaining, remaining, '存档或新入口余额不符');
  return { oldPrice: 15, newPrice: 12, remaining };
}

export const scenarios = { weapons, asset, enemy, prices, conflict, save };
