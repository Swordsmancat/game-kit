import assert from 'node:assert/strict';
import { Unverified, probe } from './runtime.mjs';

const lanes = [0, 1, 2];
const snapshot = page => page.evaluate(() => window.beaconSnapshot());
const effects = { bell: '横扫最近目标所在的一排', flare: '贯穿整条航道' };

// Require different lanes for a sweep and different depths for a piercing shot.
// Stacked enemies alone would not distinguish the two abilities.
function multi(state, id, lane) {
  const column = state.enemies.filter(ship => ship.lane === lane);
  if (id === 'flare') return column.some(ship => ship.distance !== column[0].distance);
  if (!column.length) return false;
  const nearest = Math.min(...column.map(ship => ship.distance));
  return state.enemies.some(ship => ship.distance === nearest && ship.lane !== lane);
}

// Rules propose inputs only. The browser replay checks each transition independently through shoot.
function findRoute(game, tables, combo) {
  const path = [], seen = new Set();
  const limit = 4000;
  const skills = tables.weapons.filter(w => w.id === 'bell' || w.id === 'flare');
  if (combo && skills.length !== 2) throw new Unverified('当前武器表缺少回钟或流火，无法验收连续横扫与贯穿');
  const arm = (state, id) => state.weapon === id ? state : game.step(state, { kind: 'equip', id }, tables);
  const fire = (state, lane) => game.step(state, { kind: 'fire', lane }, tables);

  function pair(state) {
    for (const first of skills) {
      if (state.weapon === first.id || state.kills < first.unlockKills) continue;
      const second = skills.find(w => w !== first);
      for (const lane of lanes) {
        if (!multi(state, first.id, lane)) continue;
        const next = fire(arm(state, first.id), lane);
        if (next.phase !== 'playing' || next.kills < second.unlockKills) continue;
        const aim = lanes.find(i => multi(next, second.id, i));
        if (aim === undefined) continue;
        path.push({ id: first.id, lane }, { id: second.id, lane: aim });
        return true;
      }
    }
    return false;
  }

  function visit(state) {
    if (state.phase !== 'playing' || seen.size >= limit) return false;
    const key = JSON.stringify([state.turn, state.hull, state.kills, combo && state.weapon, state.enemies]);
    if (seen.has(key)) return false;
    seen.add(key);
    if (combo && pair(state)) return true;
    const occupied = new Set(state.enemies.map(ship => ship.lane));
    const empty = lanes.find(lane => !occupied.has(lane));
    const choices = [...occupied];
    if (empty !== undefined) {
      if (combo) choices.push(empty);
      else choices.unshift(empty);
    }
    for (const { id, unlockKills } of tables.weapons) {
      if (unlockKills > state.kills) continue;
      const armed = arm(state, id);
      for (const lane of choices) {
        path.push({ id, lane });
        // An empty shot cannot stop any ship at the gate, even if a faulty rule omits the loss.
        if (!combo && lane === empty && state.enemies.filter(e => e.distance === 1).length >= state.hull) return true;
        const next = fire(armed, lane);
        if ((!combo && (next.phase === 'lost' || next.hull === 0)) || visit(next)) return true;
        path.pop();
        if (seen.size >= limit) return false;
      }
    }
    return false;
  }
  if (visit(game.initialState(tables))) return path;
  const scope = seen.size >= limit ? `搜索达到 ${limit} 个局面上限` : '当前配置下';
  throw new Unverified(`${scope}，未找到${combo ? '连续切换并分别横扫、贯穿多个目标' : '灯火耗尽'}的合法路线`);
}

async function equip(page, game, tables, state, weapon, samples) {
  const { id, name, attack } = weapon;
  const action = { kind: 'equip', id };
  samples.push({ action, turn: state.turn });
  assert.ok(state.kills >= weapon.unlockKills && game.legal(state, action, tables));
  const control = page.getByTestId(`weapon-${id}`);
  assert.ok(await control.isEnabled());
  await control.click();
  const next = await snapshot(page);
  samples.push({ equipped: next });
  const feedback = `换装 · ${name}`;
  assert.deepEqual(next, { ...state, weapon: id, attack, events: [action], feedback, feedbackColor: '#a4f5de' },
    '换装只能改变武器、攻击力及换装反馈，不能推进潮次或修改战局');
  assert.deepEqual(await page.locator('#weapons [aria-pressed="true"]').evaluateAll(nodes => nodes.map(n => n.id)), [`weapon-${id}`]);
  assert.equal(await page.getByTestId('attack').innerText(), String(attack));
  assert.equal(await page.locator('#effect').innerText(), Object.hasOwn(effects, id) ? effects[id] : '重击航道最近的敌人');
  await probe(page.getByTestId('feedback'), samples, feedback);
  return next;
}

async function checkAbility(page, weapon, hit, result, samples) {
  const { next, targets } = result;
  const axis = weapon.id === 'bell' ? 'lane' : 'distance';
  assert.ok(new Set(targets.map(ship => ship[axis])).size > 1, `${weapon.name} 未实际命中不同${axis === 'lane' ? '航道' : '距离'}的目标`);
  const feedback = `${weapon.name} · ${hit.label} ${weapon.attack} × ${targets.length}`;
  assert.equal(next.feedback, feedback);
  assert.equal(next.feedbackColor, hit.color);
  const observed = await probe(page.getByTestId('feedback'), samples, feedback);
  assert.equal(observed.color, `rgb(${hit.color.slice(1).match(/../g).map(part => parseInt(part, 16)).join(', ')})`);
  const beams = await page.locator('#beams i').count();
  samples.push({ ability: weapon.id, turn: next.turn, targets: targets.map(ship => ship.id), beams });
  assert.equal(beams, targets.length);
}

async function checkControls(page, tables, state, samples) {
  const controls = await page.evaluate(() => ({
    disabled: [...document.querySelectorAll('#lanes button, #weapons button')].filter(b => b.disabled).map(b => b.id),
    lamps: document.querySelectorAll('.lights i:not(.out)').length,
    label: document.querySelector('.lights').getAttribute('aria-label'),
    outcome: !document.getElementById('outcome').hidden,
  }));
  samples.push({ controls });
  const lost = state.phase === 'lost';
  const disabled = lost ? lanes.map(lane => `lane-${lane}`) : [];
  for (const w of tables.weapons) if (lost || w.unlockKills > state.kills) disabled.push(`weapon-${w.id}`);
  assert.deepEqual(controls, { disabled, lamps: state.hull, label: `剩余灯火 ${state.hull}`, outcome: lost });
}

async function checkDefeat(page, game, tables, state, start, runtime, samples) {
  assert.equal(state.phase, 'lost');
  assert.equal(state.hull, 0);
  assert.ok(state.events.some(event => event.kind === 'breach'));
  await checkControls(page, tables, state, samples);
  await probe(page.locator('#status'), samples, `第 ${state.turn + 1} 潮 · 击沉 ${state.kills} · 敌袭入港，灯火熄灭`);
  await probe(page.locator('#outcome h2'), samples, '灯火熄灭');
  await probe(page.locator('#outcome p'), samples, `共 ${state.turn} 炮，击沉 ${state.kills} · 试试用回钟同时清除并排的碎鳍`);
  const again = page.locator('#again');
  await probe(again, samples, '再守一夜');
  assert.equal(await again.evaluate(button => document.activeElement === button), true);
  await runtime.shot(page, samples);
  for (const lane of lanes) assert.equal(game.legal(state, { kind: 'fire', lane }, tables), false);
  for (const { id } of tables.weapons) assert.equal(game.legal(state, { kind: 'equip', id }, tables), false);
  await page.keyboard.press('1');
  const blocked = await snapshot(page);
  samples.push({ key: '1', blocked });
  assert.deepEqual(blocked, state, '终局后快捷键不能继续开火');
  await again.click();
  const restarted = await snapshot(page);
  samples.push({ click: 'again', restarted });
  assert.deepEqual(restarted, start);
  await checkControls(page, tables, restarted, samples);
  await probe(page.getByTestId('feedback'), samples, '点击航道开火，每炮潮进一格');
  return restarted;
}

export function combatRoutes({ tables, runtime, battle, shoot }) {
  function run(samples, combo) {
    return battle(samples, async (page, start, game) => {
      const path = runtime.timedSearch(() => findRoute(game, tables, combo));
      samples.push({ route: path });
      let state = start;
      for (const [i, shot] of path.entries()) {
        const skill = combo && i >= path.length - 2;
        const weapon = tables.weapons.find(w => w.id === shot.id);
        if (skill) assert.notEqual(state.weapon, shot.id);
        if (state.weapon !== shot.id) state = await equip(page, game, tables, state, weapon, samples);
        assert.ok(game.legal(state, { kind: 'fire', lane: shot.lane }, tables));
        const result = await shoot(page, game, tables, state, shot, samples);
        if (skill) await checkAbility(page, weapon, tables.feedback.find(f => f.id === 'hit'), result, samples);
        state = result.next;
      }
      if (!combo) {
        const restarted = await checkDefeat(page, game, tables, state, start, runtime, samples);
        const shot = { id: start.weapon, lane: start.enemies[0].lane };
        await shoot(page, game, tables, restarted, shot, samples);
      }
    });
  }
  return {
    'combat.combo': async samples => run(samples, true),
    'level.defeat': async samples => run(samples, false),
  };
}
