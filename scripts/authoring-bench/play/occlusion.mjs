import assert from 'node:assert/strict';
import { checkButton, click, frame, inspect } from './browser.mjs';

const sizes = [[1280, 720], [390, 844], [740, 390], [320, 600], [820, 720], [821, 720], [640, 360], [960, 480]];
const weapons = { tide: 100, flare: 80, bell: 60, dawn: 180 };
const buttons = Object.keys(weapons).map(name => `#weapon-${name}`);
const controls = ['#lane-0', '#lane-1', '#lane-2', '#restart'];
const labels = ['#feedback', '#status', '#effect', '#attack'];
const state = page => page.evaluate(() => window.beaconSnapshot());
const fire = (page, lane) => click(page, `#lane-${lane}`);

function overlap(a, b) {
  return Math.abs(a.x - b.x) < (a.width + b.width) / 2 - 0.5 && Math.abs(a.y - b.y) < (a.height + b.height) / 2 - 0.5;
}

async function layout(page, broken) {
  const parts = buttons.flatMap(button => ['svg', 'span', 'small'].map(tag => `${button} ${tag}`));
  const boxes = await inspect(page, [...buttons, ...parts, ...controls, ...labels, '.report']);
  const report = boxes['.report'];
  assert.ok(report.visible, 'Battle report is off-screen');
  for (const selector of controls) checkButton(selector, boxes[selector]);
  for (const name of buttons) {
    const box = boxes[name];
    assert.equal(box.disabled, name === '#weapon-dawn');
    assert.equal(overlap(box, report), broken, `Battle report vs ${name}`);
    if (broken) assert.notEqual(box.samples[0], name, `Expected blocked ${name}`);
    else checkButton(name, box);
  }
  for (const selector of [...parts, ...labels]) {
    const box = boxes[selector];
    assert.ok(box.visible && (selector.endsWith(' svg') ? box.height >= 16 : box.size >= 12 && box.text), `Unreadable ${selector}`);
    if (!broken) assert.equal(box.samples[0], selector, `Obscured ${selector}`);
  }
  return { report, weapons: Object.fromEntries(buttons.map(name => [name, boxes[name]])) };
}

async function reset(page) {
  await click(page, '#restart');
  const fresh = await state(page);
  assert.equal(fresh.turn, 0);
  assert.equal(fresh.weapon, 'tide');
  assert.equal(fresh.enemies[0].hp, 180);
  assert.ok(await page.locator('#weapon-dawn').isDisabled());
}

async function equip(page, id) {
  const before = await state(page);
  const selector = `#weapon-${id}`;
  const boxes = await inspect(page, ['.report', selector]);
  assert.ok(!overlap(boxes['.report'], boxes[selector]), `Battle report vs ${id} at turn ${before.turn}`);
  await click(page, selector);
  const after = await state(page);
  assert.deepEqual(after.events, [{ kind: 'equip', id }]);
  assert.equal(after.turn, before.turn);
  assert.equal(after.weapon, id);
  assert.equal(after.attack, weapons[id]);
  assert.equal(await page.locator('#attack').innerText(), String(weapons[id]));
  assert.equal(await page.locator(`#weapon-${id}`).getAttribute('aria-pressed'), 'true');
}

async function shots(page, directory, name) {
  const damage = {};
  for (const id of ['flare', 'bell', 'tide']) {
    if (id === 'tide') await equip(page, 'flare');
    await equip(page, id);
    await fire(page, 1);
    const shot = await state(page);
    damage[id] = 180 - shot.enemies[0].hp;
    assert.equal(shot.turn, 1);
    assert.equal(damage[id], weapons[id]);
    assert.equal(await page.locator('#feedback').innerText(), shot.feedback);
    await reset(page);
  }
  // Two kills by turn four, then one horizontal shot takes both children.
  for (const lane of [1, 1, 0, 0]) await fire(page, lane);
  await equip(page, 'bell');
  await fire(page, 1);
  assert.equal((await state(page)).kills, 4);
  assert.ok(await page.locator('#weapon-dawn').isDisabled());
  await fire(page, 2);
  assert.equal((await state(page)).kills, 5);
  await equip(page, 'dawn');
  await fire(page, 1);
  const last = await state(page);
  assert.equal(last.kills, 6);
  assert.equal(last.enemies.length, 0);
  damage.dawn = last.events.find(event => event.kind === 'hit').damage;
  assert.deepEqual(damage, weapons);
  const shot = await frame(page, directory, `${name}-dawn`);
  await reset(page);
  return { damage, shot };
}

export async function occlusion(page, directory, before, prepare = false) {
  const evidence = [];
  for (const [width, height] of sizes) {
    const broken = before && (width <= 820 || height < 580);
    const name = `${before ? 'before' : 'after'}-${width}x${height}`;
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const path = await frame(page, directory, name);
    const geometry = await layout(page, broken);
    const row = { width, height, path, ...geometry };
    if (broken) {
      const button = geometry.weapons['#weapon-flare'];
      await page.mouse.click(button.x, button.y);
      assert.equal((await state(page)).weapon, 'tide');
      row.intercepted = true;
    }
    // Non-target controls must still fire and restart even on the faulty fixture.
    await fire(page, 2);
    assert.equal((await state(page)).feedback, '空过一潮');
    await reset(page);
    if (!broken && !prepare) Object.assign(row, await shots(page, directory, name));
    evidence.push(row);
  }
  return evidence;
}
