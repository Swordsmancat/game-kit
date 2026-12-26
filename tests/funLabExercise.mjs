// A runnable rule experiment and an independent real-browser observation. The
// laboratory never loads game code from the input or treats a drill as normal play.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { readJson, saveJson } from '../scripts/play-evidence/evidence.mjs';
import { collectFunLab } from '../scripts/play-evidence/fun-runner.mjs';
import { sampleFunShot } from '../scripts/play-evidence/fun-shot.mjs';
import { digest } from '../scripts/play-evidence/measurements.mjs';

const root = 'test-results/play-diagnostics';
mkdirSync(root, { recursive: true });
const out = mkdtempSync(join(root, 'fun-lab-'));
const cli = (...args) => JSON.parse(execFileSync(process.execPath,
  ['scripts/play-evidence/index.mjs', ...args, '--out', out], { encoding: 'utf8' }));

// Trial parameters, not calibration. Every contact consumes one target. A fork
// sends two side shots; a piercer travels one rank further along each live ray.
function volley({ loadout, action }) {
  const events = [], standing = new Set(['0:0', '1:0', '2:0', '0:1', '1:1', '2:1']);
  function emit(ms, kind, role, parent, facts) {
    const id = String(events.length);
    events.push({ id, ms, kind, role, parent, ...facts });
    return id;
  }
  emit(0, 'armed', 'ready');
  const chance = emit(10, 'opening', 'chance');
  const launch = emit(20, 'fire', 'trigger', chance);
  let rays = [{ lane: action === 'center' ? 1 : 0, rank: 0, parent: launch }];
  let ms = 30;
  function strike(ray) {
    const entity = `${ray.lane}:${ray.rank}`;
    if (!standing.delete(entity)) return;
    ray.parent = emit(ms, 'contact', 'impact', ray.parent, { zone: ray.rank ? 'rear' : 'front', target: 'reef' });
    emit(ms, 'break', 'defeat', ray.parent, { entity });
  }
  rays.forEach(strike);
  for (const part of loadout) {
    ms += 40;
    const next = [];
    for (const ray of rays) {
      const parent = emit(ms, part, 'step', ray.parent);
      if (part === 'fork') next.push({ ...ray, parent });
      for (const offset of part === 'fork' ? [-1, 1] : [0]) {
        const child = { lane: ray.lane + offset, rank: ray.rank + Number(part === 'pierce'), parent };
        if (child.lane < 0 || child.lane > 2 || child.rank > 1) continue;
        strike(child);
        next.push(child);
      }
    }
    rays = next;
  }
  return { conditions: { start: 'one-volley', enemy: 'two-ranks', seed: 0, loadout, action },
    events, reached: true, complete: true, durationMs: 150, value: standing.size, won: !standing.size,
    stages: [40, 80, 150].map(endMs => ({ endMs })) };
}

const probes = await collectFunLab({ build: `reef:${digest(readFileSync(new URL(import.meta.url)))}`,
  target: '一轮破礁', clock: 'simulation', windowMs: 100, minDefeats: 5,
  objective: { metric: 'remaining', direction: 'min' }, probes: [{ id: 'coral', cohort: 'drill',
    start: 'one-volley', enemy: 'two-ranks', seed: 0, opening: [], built: ['fork', 'pierce'], actions: ['north', 'center'] }] }, volley);
const reef = join(out, 'reef.json');
saveJson(reef, probes);
const report = readJson(cli('fun-lab', reef).file);
assert.equal(report.growth.pairs[0].delta.defeats, 3);
assert.equal(report.combo.pairs.find(row => row.control === 'reorder').behavior, 'changed');
assert.equal(report.contribution.pairs[0].outcome, 'rescue');
assert.equal(report.contribution.pairs[0].gain, 2);
assert.equal(report.cohorts[0].withAttributedBurst, 1);

// First normal early shift: waiting mail → actual loading → delivery. Three
// real frames with no HUD in the crop. Never advance the animation by script.
const channel = process.env.E2E_CHANNEL || 'msedge';
const browser = await chromium.launch(channel === 'bundled' ? {} : { channel });
const post = join(out, 'post.json');
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, reducedMotion: 'no-preference' });
  page.setDefaultTimeout(4000);
  const url = new URL('../.agents/skills/game-design/examples/tide-post.html', import.meta.url);
  await page.goto(url.href);
  const rect = await page.locator('svg:has(#inbox)').boundingBox();
  const clip = Object.fromEntries(Object.entries(rect).map(([key, value]) => [key, Math.floor(value)]));
  const origin = await page.evaluate(() => performance.now());
  const time = () => page.evaluate(start => performance.now() - start, origin);
  const stages = [];
  async function sample(name) {
    const shot = await sampleFunShot(page, { name, dir: out, clip, view: 'harbor' });
    assert.equal(shot.sha256, digest(readFileSync(join(out, `${name}.png`))));
    stages.push({ endMs: await time(), shot });
  }
  assert.equal(await page.locator('#inbox use').count(), 4);
  await sample('before');
  await page.locator('[data-job=sort]').click();
  const started = await time();
  await page.locator('#outcome', { hasText: '正在装船' }).waitFor();
  const loading = await time();
  assert.equal(await page.locator('#transit use').count(), 3);
  await sample('loading');
  assert.match(await page.locator('#outcome').innerText(), /正在装船/);
  await page.locator('#outcome', { hasText: '末轮运走' }).waitFor();
  const delivered = await time();
  assert.equal(await page.locator('#sent use').count(), 5);
  await sample('arrived');
  saveJson(post, { build: `post:${digest(readFileSync(url))}`, target: '增援并发运', clock: 'presentation',
    runs: [{ id: 'early', source: 'normal', cohort: 'scripted', reached: true, complete: true, durationMs: stages.at(-1).endMs, stages,
      events: [
        { id: 'a', ms: 0, kind: 'helper', role: 'ready' }, { id: 'b', ms: 0, kind: 'waiting', role: 'chance' },
        { id: 'c', ms: started, kind: 'sort', role: 'trigger', parent: 'b' },
        { id: 'd', ms: loading, kind: 'load', role: 'impact', parent: 'c', carrier: 'dock' },
        { id: 'e', ms: delivered, kind: 'ship', role: 'impact', parent: 'd', carrier: 'boat' },
      ] }] });
  const sampleReport = readJson(cli('fun-lab', post).file);
  const [run] = sampleReport.runs;
  assert.equal(run.payoff.paid, 1);
  assert.equal(run.payoff.firstPayoff.ms, loading);
  assert.ok(run.evolution.transitions.every(t => t.visual.status === 'sampled' && t.visual.meanRgbDelta > 0));
  assert.equal(run.evolution.transitions[1].gained.example.carrier, 'boat');
  console.log(channel, browser.version(), '·', run.evolution.transitions.map(t => t.visual.meanRgbDelta));
} finally { await browser.close(); }
const brief = cli('handoff', '--fun-lab', reef, '--fun-lab', post, '--intent', '区分规则连锁与正常入口阶段变化');
assert.match(readFileSync(brief.markdown, 'utf8'), /战果 rescue/);
assert.equal(readJson(brief.file).diagnostics[1].cohorts[0].visual, 1);
console.log(JSON.stringify({ reef, post, ...brief }));
