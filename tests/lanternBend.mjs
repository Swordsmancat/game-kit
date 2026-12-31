// Run from the repository root with system Edge and Playwright. Only reads the visible exercise.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const url = new URL('../.agents/skills/game-design/examples/lantern-bend.html', import.meta.url);
const root = 'test-results/lantern-bend';
mkdirSync(root, { recursive: true });
const out = mkdtempSync(join(root, 'edge-'));
console.log(out);
const square = cell => 'ABCDE'[cell % 5] + (1 + Math.floor(cell / 5));
const slots = Array.from({ length: 25 }, (_, i) => i);
const directions = { 左: [-1, 0], 上: [0, -1], 下: [0, 1], 右: [1, 0] };
const keys = { 左: 'ArrowLeft', 上: 'ArrowUp', 下: 'ArrowDown', 右: 'ArrowRight' };

// The published v1 shuffle, using integer arithmetic for the draw and scaling.
function atlas(seed) {
  let n = 13781n * BigInt(seed);
  const cells = slots.slice();
  for (let i = 0; i < 8; i++) {
    n = (1664525n * n + 1013904223n) % (2n ** 32n);
    const j = i + Number(n * BigInt(25 - i) / (2n ** 32n));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  return { at: cells.slice(0, 2), docks: cells.slice(2, 4), rocks: cells.slice(4, 8) };
}
function move(map, from, to) {
  return { ...map, rocks: map.rocks.map(r => r === from ? to : r) };
}
// Advance both lamps a single cell at a time. Entry to a vacated cell is legal.
function wind(map, positions, dir, remove = false) {
  const [dx, dy] = directions[dir];
  const gone = map.docks.map((dock, i) => remove && dock === positions[i]);
  let at = positions;
  for (;;) {
    const next = at.map((cell, i) => {
      const x = cell % 5 + dx, y = Math.floor(cell / 5) + dy;
      if (cell === map.docks[i] || x < 0 || x > 4 || y < 0 || y > 4 || map.rocks.includes(5 * y + x)) return cell;
      return 5 * y + x;
    });
    if (next[0] === next[1] && !gone.includes(true)) return at;
    if (next[0] === at[0] && next[1] === at[1]) return at;
    at = next;
  }
}
function shortest(map, remove = false) {
  const visited = new Set();
  const queue = [[map.at, 0]];
  for (const [pos, n] of queue) {
    if (String(pos) === String(map.docks)) return n;
    if (visited.has(String(pos))) continue;
    visited.add(String(pos));
    for (const dir in directions) queue.push([wind(map, pos, dir, remove), n + 1]);
  }
  return Infinity;
}
function solutions(map, cap) {
  const wins = new Map();
  function walk(at, path, first) {
    if (String(at) === String(map.docks)) wins.set(path, first || '同阵');
    else if (path.length < cap) {
      const arrived = first || (at[0] === map.docks[0] ? '荷先' : at[1] === map.docks[1] ? '鱼先' : '');
      for (const dir in directions) walk(wind(map, at, dir), path + dir, arrived);
    }
  }
  walk(map.at, '', '');
  return wins;
}
function classify(old, map, cap) {
  const wins = solutions(map, cap);
  if (!wins.size) return shortest(map) === Infinity ? '不可达' : '超预算';
  let kept = 0, changed = false;
  for (const [path, order] of old) {
    let at = map.at, n = 0;
    for (const dir of path) {
      n++;
      at = wind(map, at, dir);
      if (String(at) !== String(map.docks)) continue;
      kept++;
      if (n !== path.length || wins.get(path) !== order) changed = true;
      break;
    }
  }
  if (!kept) return '需要新解';
  if (kept !== old.size) return '部分重复';
  return changed ? '同解异果' : '旧解照用';
}

const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(3000);
  const text = id => page.locator(id).innerText();
  const click = id => page.locator(id).click();
  const select = (id, value) => page.locator(id).selectOption(String(value));
  const shot = name => page.screenshot({ path: join(out, `${name}.png`) });
  const stone = cell => `#shoal button[aria-label^="移至 ${square(cell)} "]`;
  const folded = async () => {
    assert.doesNotMatch(await text('body'), /旧解|需要新解|首处分歧|鱼先|荷先|教学重复|查看本湾解法|左上右|上左下/);
    assert.equal(await page.locator('#workshop').getAttribute('open'), null);
    assert.equal(await page.locator('#notes').getAttribute('open'), null);
  };
  const fits = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  async function positions(map, at, night = false) {
    const received = await page.locator('#river').evaluate(svg => {
      const cell = node => {
        const matrix = new DOMMatrix(getComputedStyle(node).transform);
        return (matrix.e - 80) / 100 + (matrix.f - 162) / 20;
      };
      return {
        at: [...svg.querySelectorAll('.lamp')].map(cell), docks: [...svg.querySelectorAll('#berths > g')].map(cell),
        rocks: [...svg.querySelectorAll('#stones use')].map(cell).sort((a, b) => a - b), night: svg.classList.contains('night'),
      };
    });
    assert.deepEqual(received, { ...map, at, rocks: [...map.rocks].sort((a, b) => a - b), night });
  }
  async function sail(map, path, win, night = false) {
    let at = map.at;
    await positions(map, at, night);
    for (const dir of path) {
      await page.keyboard.press(keys[dir]);
      at = wind(map, at, dir);
      await positions(map, at, night);
    }
    assert.equal(await page.locator('.lamp.tied').count() === 2, win);
  }
  async function readSolutions(selector) {
    return page.locator(`${selector} option`).evaluateAll(items => items.filter(i => i.textContent.includes(' · '))
      .map(i => [i.value, i.textContent.split(' · ')[1]]).sort());
  }
  async function routes(before, after, cap) {
    await page.locator('#frames li').first().waitFor();
    assert.deepEqual(await readSolutions('#oldPath'), [...solutions(before, cap)].sort());
    assert.deepEqual(await readSolutions('#newPath'), [...solutions(after, cap)].sort());
    const removed = shortest(after, true);
    assert.ok((await text('#removed')).includes(removed === Infinity ? '不可达' : `最少 ${removed} 阵`));
  }
  await page.goto(url.href);
  await folded();
  await shot('opening');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const bridge = atlas(47), shifted = move(bridge, 0, 10), twins = atlas(4);
  for (const [i, map, path] of [[0, bridge, '左上右'], [1, shifted, '上左下'], [2, twins, '上下左上'], [2, twins, '下左上右'], [3, atlas(63), '左下左上']]) {
    await click(`[data-bay="${i}"]`);
    await sail(map, path, true);
  }
  await click('#workshop > summary');
  await page.locator('#spread').waitFor();
  assert.match(await text('#spread'), /128 张.*不通 22.*入选 72 张/);
  await click('#compare');
  assert.match(await text('#compareText'), /没能送达/);
  await click('#back');
  await click('#check');
  assert.match(await text('#analysis'), /收灯：没有可行风路/);
  await click('[data-bay="0"]');
  await page.keyboard.press('ArrowLeft');
  await click('#variants > summary');
  await click('#roll');
  assert.notEqual(await page.locator('#shoal [aria-pressed=true] small').textContent(), 'B1');
  await click(stone(10));
  assert.equal(await text('#verdict'), '需要新解');
  await click('#evidence > summary');
  await routes(bridge, shifted, 3);
  assert.match(await text('#turning'), /首处分歧在第 2 阵/);
  assert.match(await text('#frames'), /鱼 A3→A4/);
  await click('#keep');
  await page.locator('#variants').scrollIntoViewIfNeeded();
  await shot('shift');
  await select('#limit', 4);
  assert.equal(await text('#verdict'), '部分重复');
  await routes(bridge, shifted, 4);
  await select('#oldPath', '左右上左');
  assert.match(await text('#turning'), /荷先 → 荷先/);
  await select('#newPath', '左右上左');
  assert.match(await text('#solution'), /A2\/C3$/);
  await select('#limit', 6);
  await routes(bridge, shifted, 6);
  assert.match(await text('#overlap'), /旧解 178 条，原串送达 53，提前 11，失效 114/);
  await select('#limit', 3);
  await click(stone(16));
  assert.match(await text('#overlap'), /提前 1/);
  await routes(bridge, move(bridge, 0, 16), 3);
  await click('#trial');
  await folded();
  await sail(move(bridge, 0, 16), '左上', true);
  assert.equal(await text('#remaining'), '余风 1 阵');
  await page.keyboard.press('ArrowRight');
  assert.equal(await text('#remaining'), '余风 1 阵');
  await click('#again');
  await select('#layer', 9);
  await click(stone(10));
  assert.equal(await text('#verdict'), '超预算');
  assert.match(await text('#orders'), /最少 5 阵/);
  assert.ok(await page.locator('#trial').isDisabled());
  await select('#layer', 'peer');
  await select('#peer', 48);
  await click('#evidence > summary');
  await routes(bridge, atlas(48), 3);
  assert.equal(await text('#verdict'), '同解异果');
  assert.match(await text('#turning'), /荷先 → 鱼先/);
  await select('#layer', 'scene');
  assert.equal(await text('#verdict'), '旧解照用');
  await routes(bridge, bridge, 3);
  await select('#purpose', '教学重复');
  await click('#keep');
  assert.ok(await page.locator('#keep').isDisabled());
  assert.match(await text('#selection'), /教学重复/);
  await click('#trial');
  await folded();
  await sail(bridge, '左上右', true, true);
  await click('#again');
  await click('#selection .picker:first-child button:first-of-type');
  await click('#trial');
  await folded();
  await sail(shifted, '左上右', false);
  await click('#undo');
  assert.equal(await text('#remaining'), '余风 1 阵');
  await click('#reset');
  await sail(shifted, '上左下', true);
  await click('#again');
  await click('[data-bay="2"]');
  await click('#pin');
  await select('#layer', 21);
  await click(stone(0));
  assert.equal(await text('#verdict'), '不可达');
  assert.ok(await page.locator('#keep').isDisabled());
  await select('#layer', 18);
  await click(stone(0));
  await click('#evidence > summary');
  await routes(twins, move(twins, 18, 0), 4);
  assert.equal(await text('#verdict'), '部分重复');
  await select('#oldPath', '下左上右');
  assert.match(await text('#turning'), /未送达/);
  await select('#oldPath', '上下左上');
  assert.match(await text('#turning'), /鱼先 → 鱼先/);

  // Fixed held-out charts, excluded from the worked examples and the selection above.
  const counts = {};
  for (const seed of [86, 95, 117]) {
    const map = atlas(seed), cap = shortest(map), old = solutions(map, cap);
    await select('#seed', seed);
    await click('#load');
    await positions(map, map.at);
    await click('#pin');
    let witness;
    for (const from of map.rocks) {
      await select('#layer', from);
      const actual = await page.locator('#shoal button').evaluateAll(nodes => nodes.map(b => b.getAttribute('aria-label')));
      const vacant = slots.filter(c => ![...map.rocks, ...map.at, ...map.docks].includes(c));
      const expected = vacant.map(to => {
        const result = classify(old, move(map, from, to), cap);
        if (!witness && result === '需要新解') witness = { from, to };
        counts[result] = (counts[result] ?? 0) + 1;
        return `移至 ${square(to)} · ${result}`;
      });
      assert.deepEqual(actual, expected, `chart ${seed} from ${square(from)}`);
      assert.match(await text('#tally'), /共 17 图（含失败）/);
      await click(stone(vacant.at(-1)));
      await routes(map, move(map, from, vacant.at(-1)), cap);
    }
    const { from, to } = witness;
    const trial = move(map, from, to), path = solutions(trial, cap).keys().next().value;
    await select('#layer', from);
    await click(stone(to));
    await click('#trial');
    await folded();
    await sail(trial, path, true);
    console.log('Trial', seed, square(from), square(to), path);
    await click('#again');
    await click('#evidence > summary');
  }
  console.log('Held out 86, 95, 117:', counts);
  const link = await page.locator('#selection a').first().evaluate(a => a.href);
  await page.setViewportSize({ width: 360, height: 720 });
  await page.goto(link);
  await folded();
  await fits();
  await positions(shifted, shifted.at);
  await shot('blind-360');
  await page.locator('#again').tap();
  await fits();
  await page.locator('#variants > summary').scrollIntoViewIfNeeded();
  await shot('map-360');
  await page.locator(stone(17)).tap();
  await page.locator(stone(10)).tap();
  await click('#evidence > summary');
  await fits();
  await routes(bridge, shifted, 3);
  await shot('replay-360');
  await page.locator('#trial').tap();
  await folded();
  for (const dir of '上左下') await page.locator(`[data-dir="${dir}"]`).tap();
  assert.equal(await page.locator('.lamp.tied').count(), 2);
  await click('#again');
  await click('#pin');
  await select('#layer', 'scene');
  await click('#keep');
  const night = await page.locator('#selection a').last().evaluate(a => a.href);
  await page.goto(night);
  await folded();
  await sail(shifted, '上左下', true, true);
  await click('#again');
  await click('#evidence > summary');
  await routes(shifted, shifted, 3);
  await click('#selection button:last-of-type');
  assert.ok(await page.locator('#keep').isEnabled());
  await page.goto(link.replace('A3', 'A2'));
  assert.match(await text('#story'), /无法复原/);
  await page.goto(`${link}.broken`);
  assert.match(await text('#story'), /无法复原/);
  await positions(bridge, bridge.at);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
