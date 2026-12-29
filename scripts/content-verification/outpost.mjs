import assert from 'node:assert/strict';
import { recipes } from '../play-evidence/observation-recipes.mjs';
import { Unverified, probe, viewports } from './runtime.mjs';
import { economyRoutes } from './economyRoutes.mjs';

const merchant = { kind: 'choose_opening', doctrine: 'merchant' };
const buy = itemId => ({ kind: 'buy_item', itemId });
const readShop = recipes['outpost-compass'].read;
const offer = (state, id) => state.shop.find(row => row.id === id);
const button = (page, id) => page.getByTestId(`btn-buy-${id}`);
const click = (page, id) => page.getByTestId(`btn-${id}`).click();
const chain = (rows, row) => {
  const path = [row];
  while (row.requires) {
    row = rows.find(item => item.id === row.requires);
    assert.ok(row && !path.includes(row), '缺少前置或循环依赖');
    path.unshift(row);
  }
  return path;
};

function reject(game, state, id) {
  const expected = structuredClone(state);
  assert.deepEqual(game.applyOutpostAction(state, buy(id)), { state: expected, events: [] }, `应当拒绝购买 ${id}`);
}

function purchase(game, state, row) {
  const { id, cost, scoreBonus } = row;
  const { gold, score, bag } = state;
  reject(game, { ...state, gold: cost - 1 }, id);
  const result = game.applyOutpostAction(state, buy(id));
  assert.equal(result.state.gold, gold - cost, `${id} 扣款`);
  assert.equal(result.state.score, score + scoreBonus, `${id} 积分`);
  assert.deepEqual(result.state.bag, [...bag, id]);
  assert.deepEqual(result.events, [{ kind: 'item_bagged', itemId: id, cost, bagCount: bag.length + 1 }]);
  assert.equal(offer(result.state, id)?.sold, true);
  // Even enough gold for another copy must not permit a repeated purchase.
  reject(game, { ...result.state, gold: Math.max(cost, result.state.gold) }, id);
  return result.state;
}

async function openShop(page, runs, samples, rows) {
  await click(page, 'open-merchant');
  if (runs > 5) throw new Unverified(`实机路线最多连续结算 5 局，目标为 ${runs} 局`);
  for (let n = 0; n <= runs; n++) {
    const actual = JSON.parse(await page.getByTestId('outpost-debug').textContent());
    const ids = await page.getByTestId('shop-row').locator('button').evaluateAll(nodes => nodes.map(node => node.dataset.testid.slice(8)));
    samples.push({ runs: actual.metaCompletedRuns, ids });
    assert.equal(actual.metaCompletedRuns, n);
    assert.equal(actual.gold, 40);
    for (const row of rows) assert.equal(ids.filter(id => id === row.id).length, Number(n >= row.unlockMetaRuns), row.id);
    if (n < runs) {
      await click(page, 'settle');
      await click(page, 'restart');
      await click(page, 'open-merchant');
    }
  }
}

// Observe only. Keep the original destination connection and tap its input in parallel.
function watchAudio() {
  const meters = [], tones = [];
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...args) {
    const result = connect.call(this, dest, ...args);
    if (dest === this.context.destination) {
      const meter = this.context.createAnalyser();
      meter.fftSize = 8192;
      connect.call(this, meter);
      meters.push(meter);
    }
    return result;
  };
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...args) {
    start.apply(this, args);
    tones.push({ wave: this.type, time: performance.now() });
  };
  const data = new Float32Array(8192);
  window.shopAudio = () => {
    let peak = 0;
    for (const meter of meters) {
      meter.getFloatTimeDomainData(data);
      for (const value of data) peak = Math.max(peak, Math.abs(value));
    }
    return { peak, tones, running: meters.some(meter => meter.context.state === 'running') };
  };
}

async function listen(page, target, row, samples) {
  const quiet = await page.waitForFunction(() => {
    const sample = window.shopAudio();
    return sample.peak === 0 && sample;
  }, null, { timeout: 1500 });
  const before = await quiet.jsonValue();
  await target.click();
  const sample = await page.evaluate(async count => {
    const deadline = performance.now() + 500;
    let peak = 0, signal;
    do {
      await new Promise(resolve => requestAnimationFrame(resolve));
      signal = window.shopAudio();
      peak = Math.max(peak, signal.peak);
    } while (performance.now() < deadline);
    return { ...signal, peak, tones: signal.tones.slice(count) };
  }, before.tones.length);
  samples.push({ item: row.id, cue: row.sfx, quietPeak: before.peak, ...sample });
  if (!sample.running) throw new Unverified('未取得运行中 Web Audio 输出总线');
  const waves = { 'audio/trade-coin.aud': ['sine', 'sine'], 'audio/pickup-chime.aud': ['triangle'] };
  assert.deepEqual(sample.tones.map(tone => tone.wave), waves[row.sfx], '购买触发的合成音不符');
  assert.ok(sample.peak > 0.0001 && sample.peak <= 1, '购买后总线无信号或削波');
}

async function purchaseInShop(page, rows, target, samples, audio, resumed = false) {
  if (!resumed) await openShop(page, target.unlockMetaRuns, samples, [target]);
  if (target.requires) assert.ok(await button(page, target.id).isDisabled());
  const path = chain(rows, target);
  const cost = path.reduce((sum, row) => sum + row.cost, 0);
  for (let i = 0; i < 3 && (await page.evaluate(readShop)).state.gold < cost; i++) {
    await click(page, 'harvest');
    if (i === 1) await click(page, 'event-accept');
  }
  if ((await page.evaluate(readShop)).state.gold < cost) throw new Unverified(`种子 101 无法筹齐 ${cost} 金币`);
  for (const row of path) {
    const { state } = await page.evaluate(readShop);
    const control = button(page, row.id);
    assert.equal((await control.innerText()).trim(), `${row.nameZh} (${row.cost}g)`);
    assert.ok(await control.isEnabled());
    if (audio && row === target) await listen(page, control, row, samples);
    else await control.click();
    const result = await page.evaluate(readShop);
    samples.push({ item: row.id, goldBefore: state.gold, ...result });
    assert.equal(result.state.gold, state.gold - row.cost);
    assert.equal(result.state.score, state.score + row.scoreBonus);
    assert.deepEqual(result.state.bag, [...state.bag, row.id]);
    assert.deepEqual(result.events, [{ kind: 'item_bagged', itemId: row.id, cost: row.cost, bagCount: state.bag.length + 1 }]);
    assert.equal(await page.getByTestId('stat-gold').innerText(), `Gold ${state.gold - row.cost}`);
    assert.ok(await control.isDisabled());
  }
}

export function outpostChecks({ tables, changes, affected = [], runtime, before, plan, direct }) {
  const rows = tables.items;
  const ids = new Set(changes.filter(c => c.table === 'items').map(c => c.id));
  const smoke = direct?.files.length ? 'relic-compass' : undefined;
  if (smoke) ids.add(smoke);
  const targets = rows.filter(row => ids.has(row.id));
  const removed = before.tables.items.filter(row => ids.has(row.id) && !targets.some(r => r.id === row.id));
  const changed = (row, key) => row.id === smoke || changes.some(c => c.id === row.id && c.after?.[key] !== c.before?.[key]);
  const impacted = rows.filter(row => ids.has(row.id) || affected.some(a => a.table === 'items' && a.id === row.id));
  const start = (game, runs) => game.applyOutpostAction(game.createInitialOutpostState(101, { metaCompletedRuns: runs }), merchant).state;
  const maxRuns = Math.max(...targets.concat(removed).map(row => row.unlockMetaRuns));
  // Only the matching opening can be reused. All later purchases require fresh private storage.
  const sharedTarget = plan.includes('shop.purchase') && plan.includes('ui.viewports')
    ? targets.find(row => row.unlockMetaRuns === maxRuns) : undefined;
  const opening = [];
  async function inspectShop(samples, keep, run) {
    await runtime.visit(samples, async (page, resumed) => {
      if (!resumed) {
        opening.length = 0;
        try { await openShop(page, maxRuns, opening, targets); }
        finally { samples.push(...opening); }
      } else {
        samples.push(...opening, { reusedOpening: true });
        const state = await page.evaluate(readShop);
        assert.equal(state.state.gold, 40);
        assert.deepEqual(state.state.bag, []);
      }
      await run(page);
    }, { reuse: true, keep });
  }

  return {
    ...economyRoutes({ tables, changes, before, runtime, affected, click }),
    async 'shop.old-save'(samples) {
      const [old, game] = await Promise.all([runtime.oldRules(), runtime.rules()]);
      assert.deepEqual(old.SHOP_ROWS, before.tables.items);
      assert.deepEqual(game.SHOP_ROWS, rows);
      const runs = Math.max(maxRuns, ...before.tables.items.filter(row => ids.has(row.id)).map(row => row.unlockMetaRuns));
      const previous = start(old, runs);
      const storage = old.createMemoryStorage();
      const getStorage = () => storage;
      assert.ok(old.createOutpostSaveStore({ getStorage }).save(previous));
      const resumed = game.createOutpostSaveStore({ getStorage }).load().state;
      assert.deepEqual(resumed, previous, '加载旧档时重写了旧报价或进度');
      const restart = game.applyOutpostAction(resumed, { kind: 'restart', metaCompletedRuns: runs }).state;
      for (const id of ids) {
        const prior = before.tables.items.find(row => row.id === id);
        const current = rows.find(row => row.id === id);
        samples.push({ id, saved: offer(resumed, id), restarted: offer(restart, id) });
        assert.equal(offer(resumed, id)?.cost, prior?.cost);
        assert.equal(offer(restart, id)?.cost, current?.cost);
        assert.equal(offer(resumed, id)?.scoreBonus, prior?.scoreBonus);
        assert.equal(offer(restart, id)?.scoreBonus, current?.scoreBonus);
        if (prior) {
          let state = { ...resumed, gold: game.MAX_SHOP_GOLD };
          for (const row of chain(before.tables.items, prior)) state = purchase(game, state, row);
        }
      }
    },
    async 'shop.unlock'(samples) {
      const game = await runtime.rules();
      for (const row of impacted) {
        const runs = row.unlockMetaRuns;
        if (runs) {
          const locked = start(game, runs - 1);
          assert.ok(!offer(locked, row.id));
          reject(game, locked, row.id);
        }
        let unlocked = { ...start(game, runs), gold: game.MAX_SHOP_GOLD };
        const entry = offer(unlocked, row.id);
        samples.push({ runs, entry });
        assert.deepEqual(entry?.requires, row.requires ? [row.requires] : []);
        if (row.requires) reject(game, unlocked, row.id);
        for (const item of chain(rows, row)) unlocked = purchase(game, unlocked, item);
      }
      for (const row of removed) assert.ok(!offer(start(game, row.unlockMetaRuns), row.id));
    },
    async 'shop.purchase'(samples) {
      const game = await runtime.rules();
      for (const row of targets) {
        if (['relic-compass', 'ember-flask'].includes(row.id)) {
          const parameter = game.OUTPOST_PARAMETER_SCHEMA.parameters.find(p => p.id === `shop.${row.id}.cost`);
          assert.equal(parameter?.defaultValue, row.cost, '调参默认值与报价不符');
        }
        let state = { ...start(game, row.unlockMetaRuns), gold: game.MAX_SHOP_GOLD };
        for (const item of chain(rows, row)) state = purchase(game, state, item);
        samples.push({ pure: { id: row.id, gold: state.gold, score: state.score, bag: state.bag } });
        await runtime.visit(samples, async (page, resumed) => {
          if (resumed) {
            const { state } = await page.evaluate(readShop);
            assert.equal(state.gold, 40);
            assert.deepEqual(state.bag, []);
            samples.push({ reusedOpening: true, runs: row.unlockMetaRuns });
          }
          await purchaseInShop(page, rows, row, samples, false, resumed);
          await runtime.shot(page, samples);
          const { state } = await page.evaluate(readShop);
          await click(page, 'save-exit');
          await page.reload();
          await button(page, row.id).waitFor();
          const { state: restored } = await page.evaluate(readShop);
          assert.equal(restored.gold, state.gold);
          assert.deepEqual(restored.bag, state.bag);
          assert.ok(await button(page, row.id).isDisabled());
          if (row.id === 'relic-compass') {
            await page.goto(new URL('/?repro=outpost-buy', page.url()).href);
            const replay = JSON.parse(await page.getByTestId('repro-summary').textContent());
            samples.push({ replay: 'outpost-buy', ok: replay.ok });
            assert.equal(replay.ok, true, '原有购买回放与新报价不符');
          }
        }, { reuse: row === sharedTarget, keep: false });
      }
    },
    async 'shop.audio'(samples) {
      const game = await runtime.rules();
      for (const row of targets.filter(r => changed(r, 'sfx'))) {
        assert.ok(game.OUTPOST_ASSET_MANIFEST.assets.some(a => a.outputPath === row.sfx && a.selectedInBuild && a.kind === 'audio'));
        await runtime.visit(samples, page => purchaseInShop(page, rows, row, samples, true), { init: watchAudio });
      }
    },
    async 'shop.icon'(samples) {
      const game = await runtime.rules();
      await inspectShop(samples, plan.includes('ui.viewports'), async page => {
        for (const row of targets.filter(r => changed(r, 'icon'))) {
          assert.ok(game.OUTPOST_ASSET_MANIFEST.assets.some(a => a.outputPath === row.icon && a.selectedInBuild && a.kind === '2d-sprite'));
          const icon = await button(page, row.id).locator('img').evaluate(async image => {
            await image.decode();
            const svg = new DOMParser().parseFromString(decodeURIComponent(image.currentSrc.split(',')[1]), 'image/svg+xml');
            const width = image.naturalWidth, height = image.naturalHeight;
            const context = new OffscreenCanvas(width, height).getContext('2d');
            context.drawImage(image, 0, 0);
            const pixels = context.getImageData(0, 0, width, height).data;
            let opaquePixels = 0, edgePixels = 0, transparentEdges = 0;
            for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
              const alpha = pixels[(y * width + x) * 4 + 3];
              if (alpha === 255) opaquePixels++;
              if (!x || !y || x === width - 1 || y === height - 1) {
                edgePixels++;
                if (alpha === 0) transparentEdges++;
              }
            }
            return { circles: svg.querySelectorAll('circle').length, paths: svg.querySelectorAll('path').length,
              width, height, opaquePixels, edgePixels, transparentEdges,
              visible: image.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && image.width > 0 && image.height > 0 };
          });
          samples.push({ id: row.id, asset: row.icon, icon });
          assert.deepEqual([icon.circles, icon.paths], row.icon === 'sprites/outpost-hull.png' ? [0, 3] : [2, 2]);
          assert.ok(icon.visible && icon.opaquePixels > 0, '图标不可见或没有实色像素');
          assert.ok(icon.transparentEdges >= icon.edgePixels * .9, '图标的透明边缘不足');
        }
        await runtime.shot(page, samples);
      });
    },
    async 'ui.viewports'(samples) {
      await inspectShop(samples, Boolean(sharedTarget), async page => {
        // Completing a prior settlement replaces the shop DOM, including any button being measured.
        if (maxRuns > 0) await page.waitForFunction(() =>
          JSON.parse(document.querySelector('[data-testid="outpost-debug"]').textContent).pendingAnimCount === 0);
        for (const row of removed) assert.equal(await button(page, row.id).count(), 0);
        for (const key of ['nameZh', 'nameEn']) {
          if (key === 'nameEn') await click(page, 'lang');
          for (const viewport of viewports) {
            await page.setViewportSize(viewport);
            for (const row of targets) {
              const control = button(page, row.id);
              await control.scrollIntoViewIfNeeded();
              const status = await probe(control, samples, `${row[key]} (${row.cost}g)`);
              assert.equal(status.disabled, Boolean(row.requires) || row.cost > 40);
            }
            await runtime.shot(page, samples);
          }
        }
        if (sharedTarget) {
          await page.setViewportSize(viewports[0]);
          await click(page, 'lang');
        }
      });
    },
  };
}
