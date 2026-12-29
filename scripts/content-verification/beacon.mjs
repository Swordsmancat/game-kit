import assert from 'node:assert/strict';
import { Unverified, probe, viewports } from './runtime.mjs';
import { combatRoutes } from './combatRoutes.mjs';

const weapon = (tables, id) => tables.weapons.find(row => row.id === id);
const enemy = (tables, id) => tables.enemies.find(row => row.id === id);
const fire = lane => ({ kind: 'fire', lane });
const equip = id => ({ kind: 'equip', id });
const snapshot = page => page.evaluate(() => window.beaconSnapshot());
const nearest = ships => ships.reduce((a, b) => a.distance <= b.distance ? a : b);
const active = (tables, state) => tables.weapons.filter(w => w.unlockKills <= state.kills);
const ready = (game, state, id, tables) => state.weapon === id ? state : game.step(state, equip(id), tables);
const play = (game, state, { id, lane }, tables) => game.step(ready(game, state, id, tables), fire(lane), tables);

// Search only legal input routes. Search failure within the project budget is inconclusive.
function winningRoute(game, tables) {
  const limit = 4000;
  const seen = new Set(), route = [];
  const unlock = Math.max(...tables.weapons.map(w => w.unlockKills));
  function visit(state) {
    if (state.phase !== 'playing' || seen.size >= limit) return false;
    const key = JSON.stringify([state.turn, state.hull, state.kills, state.enemies]);
    if (seen.has(key)) return false;
    seen.add(key);
    const lanes = new Set(state.enemies.map(ship => ship.lane));
    if (lanes.size < 3) lanes.add([0, 1, 2].find(lane => !lanes.has(lane)));
    for (const { id } of active(tables, state)) {
      const armed = ready(game, state, id, tables);
      for (const lane of lanes) {
        const next = game.step(armed, fire(lane), tables);
        route.push({ id, lane });
        if ((next.phase === 'won' && state.kills >= unlock) || visit(next)) return true;
        route.pop();
        if (seen.size >= limit) return false;
      }
    }
    return false;
  }
  if (visit(game.initialState(tables))) return route;
  if (seen.size >= limit) throw new Unverified(`搜索 ${limit} 个局面未找到获胜路线`);
  assert.fail('没有找到全部武器可解锁的通关路线');
}

function arrivals(tables, turn) {
  return tables.spawns.filter(spawn => spawn.turn === turn).map(({ id, lane, distance, enemy: type }) =>
    ({ id, lane, distance, enemy: type, hp: enemy(tables, type).hp }));
}

// Inputs and pre-shot observations determine expected damage, survivors and children independently of step().
function checkShot(tables, prior, next, { id, lane }) {
  const { attack } = weapon(tables, id);
  assert.equal(next.weapon, id);
  assert.equal(next.attack, attack);
  assert.equal(next.turn, prior.turn + 1);
  const column = prior.enemies.filter(ship => ship.lane === lane);
  const first = column.length && nearest(column);
  const targets = !first || id === 'flare' ? column : id === 'bell' ? prior.enemies.filter(e => e.distance === first.distance) : [first];
  const killed = targets.filter(ship => ship.hp <= attack);
  const splits = killed.filter(ship => enemy(tables, ship.enemy).behavior === 'split');
  const events = kind => next.events.filter(event => event.kind === kind);
  const expected = [];
  for (const ship of targets) {
    const { id, lane, distance } = ship;
    expected.push({ kind: 'hit', id, lane, distance, damage: attack });
    if (killed.includes(ship)) expected.push({ kind: 'kill', id });
    if (splits.includes(ship)) expected.push({ kind: 'split', id });
  }
  assert.deepEqual(next.events.filter(event => ['hit', 'kill', 'split'].includes(event.kind)), expected, '命中、击杀和分裂必须按序发生');
  assert.equal(next.kills, prior.kills + killed.length);
  const survivors = prior.enemies.flatMap(ship => {
    if (splits.includes(ship)) {
      const child = enemy(tables, enemy(tables, ship.enemy).child);
      assert.equal(child.behavior, 'rush');
      return [0, 1, 2].filter(lane => lane !== ship.lane).map(lane => ({ ...ship, lane, id: `${ship.id}/${lane}`, enemy: child.id, hp: child.hp }));
    }
    if (killed.includes(ship)) return [];
    return targets.includes(ship) ? [{ ...ship, hp: ship.hp - attack }] : [ship];
  });
  const breaches = survivors.filter(e => e.distance === 1);
  assert.deepEqual(events('breach').map(e => e.id), breaches.map(e => e.id));
  assert.equal(next.hull, Math.max(0, prior.hull - breaches.length));
  const spawned = arrivals(tables, prior.turn + 1);
  assert.deepEqual(events('spawn').map(e => e.id), spawned.map(e => e.id));
  const remaining = survivors.filter(e => e.distance > 1).map(ship => ({ ...ship, distance: ship.distance - 1 })).concat(spawned);
  assert.deepEqual(next.enemies, remaining);
  const clear = !remaining.length && tables.spawns.every(s => s.turn <= next.turn);
  assert.equal(next.phase, !next.hull ? 'lost' : clear ? 'won' : 'playing');
  return { targets, killed, splits };
}

async function shoot(page, game, tables, state, shot, samples) {
  if (shot.id !== state.weapon) await page.getByTestId(`weapon-${shot.id}`).click();
  await page.getByTestId(`lane-${shot.lane}`).click();
  const next = await snapshot(page);
  samples.push({ shot, next });
  const hits = checkShot(tables, state, next, shot);
  assert.deepEqual(next, play(game, state, shot), '实机与新进程规则结果不同');
  return { next, ...hits };
}

function compare(game, old, current, routes, samples) {
  // Same decisions on both levels. A strictly worse result on one witness is not a global difficulty ordering.
  const signs = new Set();
  for (const route of routes) {
    function outcome(tables) {
      let state = game.initialState(tables);
      for (const shot of route) {
        if (state.phase !== 'playing') break;
        if (state.weapon !== shot.id && !game.legal(state, equip(shot.id), tables)) return null;
        state = play(game, state, shot, tables);
      }
      return { phase: state.phase, hull: state.hull, turn: state.turn, kills: state.kills, remaining: state.enemies.length };
    }
    const before = outcome(old), after = outcome(current);
    samples.push({ route, before, after });
    if (!before || !after) continue;
    const metric = result => result.phase === 'won' ? 4 + result.hull : result.hull;
    const sign = Math.sign(metric(after) - metric(before));
    if (sign) signs.add(sign);
  }
  if (signs.size !== 1) throw new Unverified('新旧胜法在相同操作下未显示一致的胜负或剩余灯火差异');
  samples.push({ comparison: signs.has(-1) ? '较难' : '较易', scope: '仅比较两条胜法的相同输入，先看是否获胜，再看剩余灯火' });
}

export function beaconChecks({ tables, before, runtime, changes, direct }) {
  const changed = (name, ...keys) => new Set(changes.filter(c => c.table === name && c.after &&
    keys.some(key => c.before?.[key] !== c.after[key])).map(c => c.id));
  const weapons = changed('weapons', 'attack', 'unlockKills');
  const enemies = changed('enemies', 'hp', 'child', 'behavior');
  let win;
  const route = game => win ??= runtime.timedSearch(() => winningRoute(game, tables));
  async function battle(samples, run) {
    const game = await runtime.rules();
    assert.deepEqual(game.tables, tables);
    await runtime.visit(samples, async (page, resumed) => {
      if (resumed) {
        const size = page.viewportSize();
        if (size.width !== viewports[0].width || size.height !== viewports[0].height) await page.setViewportSize(viewports[0]);
        const reset = (await snapshot(page)).phase === 'playing' ? page.getByTestId('restart') : page.locator('#again');
        await reset.click();
      }
      const start = await snapshot(page);
      samples.push({ start });
      assert.deepEqual(start, game.initialState());
      assert.equal(start.hull, 3);
      assert.equal(start.kills, 0);
      assert.equal(start.turn, 0);
      assert.equal(start.weapon, 'tide');
      assert.deepEqual(start.enemies, arrivals(tables, 0));
      await run(page, start, game);
      await runtime.shot(page, samples);
    }, { reuse: true });
  }
  async function exercise(samples, { weaponId, enemyId, split }) {
    await battle(samples, async (page, state, game) => {
      let target, childOf, hit = false;
      while (state.phase === 'playing') {
        const unlocked = active(tables, state);
        const choose = weaponId ? unlocked.find(w => w.id === weaponId) : unlocked.find(w => w.id === 'tide');
        const ship = choose && state.enemies.find(e => childOf ? e.id.startsWith(childOf + '/') :
          target ? e.id === target : !enemyId || e.enemy === enemyId);
        let shot;
        if (ship) {
          target = ship.id;
          const bell = unlocked.find(w => w.id === 'bell' && w.attack >= ship.hp);
          const best = unlocked.reduce((a, b) => a.attack >= b.attack ? a : b);
          const arm = childOf && bell ? bell : enemyId ? best : choose;
          shot = { id: arm.id, lane: ship.lane };
        } else if (target) break;
        else shot = route(game)[state.turn];
        if (!shot) break;
        const result = await shoot(page, game, tables, state, shot, samples);
        state = result.next;
        if (!target || !result.targets.some(s => s.id === target)) continue;
        hit = true;
        if (!result.killed.some(s => s.id === target)) continue;
        if (!split || childOf || enemy(tables, enemyId).behavior === 'rush') return;
        childOf = target;
      }
      throw new Unverified(`${weaponId ?? enemyId} ${hit ? '已命中，未观察到目标或子体击杀' : '未在合法路线命中'}`);
    });
  }
  const observed = new Map();
  return {
    ...combatRoutes({ tables, runtime, battle, shoot }),
    async 'combat.damage'(samples) {
      for (const weaponId of weapons) await exercise(samples, { weaponId });
      for (const enemyId of enemies) {
        const witness = observed.get(enemyId);
        if (!witness) await exercise(samples, { enemyId });
        else {
          // A successful split exercise already checked each hit and the parent kill with checkShot.
          samples.push({ enemyId, evidenceCheck: 'combat.split', ...witness });
          runtime.timings.routeReuses++;
        }
      }
    },
    async 'combat.split'(samples) {
      for (const enemyId of changed('enemies', 'behavior', 'child')) {
        const firstSample = samples.length;
        await exercise(samples, { enemyId, split: true });
        observed.set(enemyId, { firstSample, sampleCount: samples.length - firstSample });
      }
    },
    async 'combat.unlock'(samples) {
      await battle(samples, async (page, state, game) => {
        const pending = changed('weapons', 'unlockKills');
        if (direct?.files.includes('src/core/game.ts')) for (const weapon of tables.weapons) pending.add(weapon.id);
        for (const shot of route(game)) {
          for (const id of pending) {
            const locked = state.kills < weapon(tables, id).unlockKills;
            const control = page.getByTestId(`weapon-${id}`);
            assert.equal(await control.isDisabled(), locked);
            if (id !== state.weapon) assert.equal(game.legal(state, equip(id)), !locked);
            if (!locked) {
              if (id !== state.weapon) {
                await control.click();
                state = await snapshot(page);
                assert.equal(state.weapon, id);
              }
              pending.delete(id);
            }
          }
          if (!pending.size) return;
          state = (await shoot(page, game, tables, state, shot, samples)).next;
        }
        assert.fail('获胜前仍有武器无法解锁');
      });
    },
    async 'level.win'(samples) {
      await battle(samples, async (page, state, game) => {
        const initial = state;
        for (const shot of route(game)) state = (await shoot(page, game, tables, state, shot, samples)).next;
        assert.equal(state.phase, 'won');
        assert.ok(state.hull > 0);
        await page.locator('#outcome').waitFor();
        assert.equal(await page.locator('#outcome h2').innerText(), '破晓 · 港湾无恙');
        await runtime.shot(page, samples);
        await page.locator('#again').click();
        assert.deepEqual(await snapshot(page), initial);
      });
    },
    async 'level.comparison'(samples) {
      const game = await runtime.rules();
      const prior = runtime.timedSearch(() => winningRoute(game, before.tables));
      compare(game, before.tables, tables, [prior, route(game)], samples);
    },
    async 'ui.viewports'(samples) {
      await battle(samples, async (page, start, game) => {
        const hit = tables.feedback.find(row => row.id === 'hit');
        const color = `rgb(${hit.color.slice(1).match(/../g).map(part => parseInt(part, 16)).join(', ')})`;
        const tide = weapon(tables, 'tide');
        const names = changed('enemies', 'name');
        for (const viewport of viewports) {
          await page.setViewportSize(viewport);
          await page.getByTestId('restart').click();
          assert.deepEqual(await snapshot(page), start);
          for (const w of tables.weapons) {
            const control = page.getByTestId(`weapon-${w.id}`);
            const observed = await probe(control, samples);
            assert.equal(observed.disabled, w.unlockKills > 0);
            assert.equal(await control.locator('span').innerText(), w.name);
            assert.equal(await control.locator('small').innerText(), w.unlockKills ? `差${w.unlockKills}杀` : String(w.attack));
            assert.equal(await control.getAttribute('title'), `${w.rarity === 'rare' ? '稀有' : '普通'} · 攻击 ${w.attack}`);
          }
          assert.equal(await page.locator('#weapons button').count(), tables.weapons.length);
          for (const lane of [0, 1, 2]) await probe(page.getByTestId(`lane-${lane}`), samples);
          for (const ship of start.enemies) {
            if (!names.has(ship.enemy)) continue;
            const label = await page.getByTestId(`lane-${ship.lane}`).getAttribute('aria-label');
            if (label.includes(`${enemy(tables, ship.enemy).name}，血量${ship.hp}`)) names.delete(ship.enemy);
          }
          const shot = { id: tide.id, lane: start.enemies[0].lane };
          await shoot(page, game, tables, start, shot, samples);
          const feedback = await probe(page.getByTestId('feedback'), samples, `${tide.name} · ${hit.label} ${tide.attack}`);
          assert.equal(feedback.color, color);
          assert.equal(await page.locator('#beams i').first().evaluate(el => getComputedStyle(el).color), color);
          await runtime.shot(page, samples);
        }
        if (direct?.files.length || changes.some(c => c.table === 'feedback')) {
          const empty = [0, 1, 2].find(lane => !start.enemies.some(ship => ship.lane === lane));
          if (empty !== undefined) {
            await page.getByTestId('restart').click();
            await shoot(page, game, tables, start, { id: tide.id, lane: empty }, samples);
            await probe(page.getByTestId('feedback'), samples, '空过一潮');
            assert.equal(await page.locator('#beams i').count(), 0);
          }
        }
        if (names.size) {
          await page.getByTestId('restart').click();
          let state = start;
          for (const shot of route(game)) {
            const next = tables.spawns.filter(s => s.turn > state.turn).sort((a, b) => a.turn - b.turn)[0];
            if (next && names.has(next.enemy)) {
              const text = await page.locator('#forecast').innerText();
              samples.push({ forecast: text, turn: state.turn });
              assert.ok(text.includes(`路来${enemy(tables, next.enemy).name}`));
              names.delete(next.enemy);
            }
            if (!names.size) break;
            state = (await shoot(page, game, tables, state, shot, samples)).next;
            for (const ship of state.enemies) {
              if (!names.has(ship.enemy)) continue;
              const label = await page.getByTestId(`lane-${ship.lane}`).getAttribute('aria-label');
              if (label.includes(`${enemy(tables, ship.enemy).name}，血量${ship.hp}`)) {
                samples.push({ lane: ship.lane, label });
                names.delete(ship.enemy);
              }
            }
          }
        }
        if (names.size) throw new Unverified(`未在预告或航道核对以下敌人名称 ${[...names].join(', ')}`);
      });
    },
  };
}
