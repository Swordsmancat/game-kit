// Normal UI routes, automated input only. No bridge, injected game state or commercial project.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { readJson, saveJson } from '../scripts/play-evidence/evidence.mjs';
import { sampleReadability } from '../scripts/play-evidence/readability-sampler.mjs';

const channel = process.env.E2E_CHANNEL || 'msedge';
const examples = new URL('../.agents/skills/game-design/examples/', import.meta.url);
const root = 'test-results/play-diagnostics';
mkdirSync(root, { recursive: true });
const out = mkdtempSync(join(root, 'edge-'));
console.log(out);

// Exercise the same data-only entry available to an independent project.
function diagnose(command, name, input) {
  const path = join(out, name + '.json');
  saveJson(path, input);
  const args = ['scripts/play-evidence/index.mjs', command, path, '--out', out];
  const { file } = JSON.parse(execFileSync(process.execPath, args, { encoding: 'utf8', timeout: 8000 }));
  console.log(file);
  return readJson(file);
}

async function open(page, exercise) {
  const url = new URL(`${exercise}.html`, examples);
  await page.goto(url.href);
  return `${exercise}:${createHash('sha256').update(readFileSync(url)).digest('hex')}`;
}

async function foundry(page) {
  const build = await open(page, 'twin-foundry');
  await page.locator('#sound').click();
  const settings = page.locator('summary');
  await settings.click();
  await page.locator('[name=fault][value=L]').check();
  await settings.click();
  const sides = ['L', 'R'];
  // The promised alarm comes from the selected case and the published time, never from the drawn crack.
  const expected = [{ id: 'fracture', ms: 1000, target: 'L' }];
  const bindings = {
    targets: sides.map(id => ({ id, selector: `#furnace${id} .face` })),
    labels: sides.map(target => ({ id: `crack-${target}`, selector: `#furnace${target} .crack`, target, events: ['fracture'] })),
    blockers: [{ id: 'coin', selector: '#fall use' }, { id: 'latch', selector: '#machines .latch' }],
  };
  const tracks = [];
  for (const [mode, spray, still] of [
    ['normal', 'tray', false], ['replay', 'tray', false], ['crowded', 'wide', false], ['reduced', 'wide', true],
  ]) {
    await settings.click();
    await page.locator(`[name=spray][value=${spray}]`).check();
    await page.locator('#still').setChecked(still);
    await settings.click();
    const startOn = mode === 'normal' ? '#go' : '#replay';
    const observed = await sampleReadability(page, { ...bindings, startOn }, async () => {
      await page.locator(startOn).click();
      await page.locator('#fall use').nth(6).waitFor({ state: 'visible' });
      await page.locator('#floor').screenshot({ path: join(out, `${mode}.png`) });
      if (mode === 'normal') {
        await page.locator('#message', { hasText: '横闩已开' }).waitFor();
        await page.keyboard.press('a');
      }
      await page.locator('#replay').waitFor({ state: 'visible' });
    });
    assert.ok(observed.complete, observed.interruption);
    const message = await page.locator('#message').innerText();
    const receipt = await page.locator('#receipt').innerText();
    assert.equal(message, (mode === 'normal' ? '' : '回放 · ') + '左炉停稳，保住了这一炉。');
    assert.match(receipt, /^\d+ ms 停左炉$/);
    tracks.push({ id: mode, mode, scene: 'left-fracture', outcome: { message: message.replace(/^回放 · /, ''), receipt },
      expected, ...observed });
  }
  const report = diagnose('readability', 'foundry', { build, tracks });
  assert.equal(report.scenes[0].outcome, 'same');
  assert.equal(report.scenes[0].expected, 'same');
  const peaks = {};
  for (const track of report.tracks) {
    const alarm = track.events[0];
    assert.equal(track.summary.sampled, 1);
    assert.ok(alarm.firstMs >= 990 && alarm.firstMs < 1750);
    assert.ok(alarm.frames > 1 && alarm.visibleAfterDueFrames > 0);
    assert.equal(alarm.wrongTarget + alarm.unknownBinding + alarm.missingAnchor, 0);
    const hits = track.risks.blocked;
    const intersects = prefix => hits.some(row => row.blockers.some(id => id.startsWith(prefix)));
    assert.ok(intersects('latch:'));
    if (track.mode === 'crowded') assert.ok(intersects('coin:'));
    peaks[track.mode] = Math.max(...hits.map(row => row.coveredRatio));
  }
  assert.ok(peaks.crowded > Math.max(peaks.normal, peaks.replay, peaks.reduced), JSON.stringify(peaks));
  console.log('Left alarm · peak rectangle coverage:', peaks, report.scenes[0]);
  const capped = await sampleReadability(page, { ...bindings, maxFrames: 1 }, async () => {
    await page.locator('summary').click();
  });
  assert.equal(capped.complete, false);
  assert.equal(capped.interruption, 'frame-limit');
  const idle = await sampleReadability(page, { ...bindings, startOn: '#replay' }, async () => {
    await page.keyboard.press('Escape');
  });
  assert.equal(idle.complete, false);
  assert.equal(idle.interruption, 'not-started');
}

async function tidePost(page) {
  const build = await open(page, 'tide-post');
  const actions = ['none', 'sort', 'load'];
  const counters = () => page.locator('.ledger b').evaluateAll(nodes => nodes.map(node => Number(node.innerText)));
  const situations = [];
  for (const id of ['early', 'late']) {
    await page.locator(`#${id}`).click();
    const stock = await counters();
    assert.deepEqual(stock, id === 'early' ? [4, 0, 2] : [0, 4, 2]);
    const results = [];
    for (const action of actions) {
      await page.locator('#reset').click();
      const shift = await page.locator('.tools [aria-pressed=true]').getAttribute('id');
      const start = JSON.stringify([shift, ...await counters()]);
      await page.locator(`[data-job=${action}]`).click();
      assert.equal(await page.locator('.choices [aria-pressed=true]').getAttribute('data-job'), action);
      await page.locator('#outcome', { hasText: '末轮运走' }).waitFor();
      const [raw, queued, value] = await counters();
      assert.equal(raw + queued + value, 6);
      results.push({ start, action, cost: action === 'none' ? 0 : 1, value });
    }
    situations.push({ id, visible: stock.join('/'), start: JSON.stringify([id, ...stock]), results });
  }
  const samples = [{ id: 'dispatch', cohort: 'ledger', situations }];
  // Counterfactual information control, not a second play or a claim about what a person noticed.
  samples.push({ id: 'shipped-only', cohort: 'control', situations: situations.map(s => ({ ...s, visible: 'shipped:2' })) });
  for (const threshold of [3, 5]) {
    const objective = { metric: 'shipped', direction: 'max', threshold };
    const report = diagnose('decision', `tide-${threshold}`, { build, actions, budget: 1, objective, samples });
    const [full, limited] = report.samples;
    assert.deepEqual(full.visible.choices.map(choice => choice.action), ['sort', 'load']);
    assert.equal(full.visible.met, 2);
    assert.equal(full.visible.totalValue, 10);
    assert.equal(full.fixed.met, threshold === 3 ? 2 : 1);
    assert.equal(full.cheapestCost, threshold === 3 ? 0 : null);
    assert.equal(full.visible.gain.met, threshold === 3 ? 0 : 1);
    assert.equal(limited.visible.gain.met, 0);
    assert.equal(limited.oracle.met, 2);
    console.log(`Ship ${threshold}: fixed ${full.fixed.met}/2, visible ${full.visible.met}/2, shipped-only ${limited.visible.met}/2`);
  }
}

const browser = await chromium.launch(channel === 'bundled' ? {} : { channel });
try {
  const viewport = { width: 1100, height: 900 };
  const page = await browser.newPage({ viewport, recordVideo: { dir: out, size: viewport } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(4500);
  await foundry(page);
  const video = page.video();
  await page.close();
  renameSync(await video.path(), join(out, 'foundry.webm'));
  const post = await browser.newPage({ viewport, reducedMotion: 'reduce' });
  post.setDefaultTimeout(2500);
  post.on('pageerror', error => errors.push(error.message));
  await tidePost(post);
  const handoff = JSON.parse(execFileSync(process.execPath, ['scripts/play-evidence/index.mjs', 'handoff',
    '--readability', join(out, 'foundry.json'), '--decision-samples', join(out, 'tide-3.json'),
    '--decision-samples', join(out, 'tide-5.json'), '--action', '停左炉；早晚两班派工', '--intent', '核对提示遮挡与改派收益',
    '--expect', '拥挤不挡裂口；换班后值得改派', '--counterexample', '战果相同却遮住裂口；固定派工也能达标',
    '--out', out], { encoding: 'utf8' }));
  const [motion, three, five] = readJson(handoff.file).diagnostics;
  assert.ok(motion.tracks.find(t => t.mode === 'crowded').peakBlock.coveredRatio > motion.tracks[0].peakBlock.coveredRatio);
  assert.equal(three.cohorts[0].examples[0].visible.gain.kind, 'value');
  assert.equal(five.cohorts[0].examples[0].visible.gain.kind, 'met');
  assert.match(readFileSync(handoff.markdown, 'utf8'), /停左炉；早晚两班派工/);
  console.log('Handoff:', handoff);
  assert.deepEqual(errors, []);
  console.log(`${channel} ${browser.version()} · automated exercise only`);
} finally {
  await browser.close();
}
