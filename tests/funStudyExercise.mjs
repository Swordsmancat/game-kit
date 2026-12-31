// Record the six reachable choices of the bundled Tide Post lesson. The search
// replays this complete one-decision table, never an inferred outcome for an absent cell.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { readJson, saveJson } from '../scripts/play-evidence/evidence.mjs';
import { collectFunStudy } from '../scripts/play-evidence/fun-search.mjs';
import { digest } from '../scripts/play-evidence/measurements.mjs';

const pageUrl = new URL('../.agents/skills/game-design/examples/tide-post.html', import.meta.url);
const build = `post:${digest(readFileSync(pageUrl))}`;
const variant = { id: 'express', kind: 'rule', base: build, build: `express:${digest(readFileSync(new URL(import.meta.url)))}`,
  changed: ['forward'], heldFixed: ['shift', 'opening', 'job'], comparableOutcomes: ['shipped'] };
const actions = ['none', 'sort', 'load'];
const fixed = { kind: 'fixed', actions, budget: 1, costUnit: 'worker', objective: { metric: 'shipped', direction: 'max', threshold: 5 } };
const sorting = { id: 'dispatch', kind: 'choicePayoff', policy: 'baseline', action: 'sort', scope: 'last-round',
  target: '多运出信件', control: 'automatic', readyPredicate: '已派工分拣', opportunityUnit: '末轮仍有待分拣的信堆' };
const plan = {
  game: 'post', build, question: '末班派工有没有看信堆换手的价值？', decision: '保留派工，还是先调整末轮目标？',
  preserve: ['shift'], alternatives: ['不变', '改末轮目标', '改转运规则'], referenceAction: 'none',
  objectives: [{ metric: 'shipped', direction: 'max' }, { metric: 'queued', direction: 'min' }],
  search: { scenarios: ['early', 'late'], discovery: [11], holdout: [29], seed: 41,
    maxBranches: 120, maxRuleSteps: 120, maxDepth: 3, followUp: 'baseline' },
  variants: [variant, { ...variant, id: 'night', build: 'night', kind: 'slice', changed: ['goal'] }],
  checks: [
    { ...fixed, id: 'five' }, { ...fixed, id: 'repeat', split: 'holdout' },
    { ...fixed, id: 'three', objective: { ...fixed.objective, threshold: 3 } },
    { id: 'crew', kind: 'milestone', event: 'reinforced' },
    sorting,
    { id: 'express', kind: 'variant', variant: 'express', metric: 'shipped', direction: 'max' },
    { id: 'notice', kind: 'playerObservation', scope: 'five', criterion: '能否指出瓶颈', outcomes: ['yes', 'no'] },
    { id: 'like', kind: 'playerObservation', scope: 'five', criterion: '是否愿意再派一次', outcomes: ['yes', 'no'] },
  ],
  hypotheses: [
    { id: 'always-sort', scope: 'dispatch', evidenceKind: 'simulation', claim: '派去分拣就能多运信',
      predicted: 'paidOnce', contrary: 'noChance', onSupport: '复查装船上限', onContrary: '核对派工前的待分拣量' },
    { id: 'one', scope: 'five', evidenceKind: 'simulation', claim: '按同一个按钮就能完成两班五封目标', predicted: 'common', contrary: 'noCommon',
      onSupport: '查哪次换手还能节省投入', onContrary: '查玩家能否读出不同瓶颈' },
    { id: 'signal', scope: 'notice', evidenceKind: 'human-playtest', claim: '没有注意到两处信堆', predicted: 'no', contrary: 'yes',
      onSupport: '试一次更清楚的库存变化', onContrary: '保留现有线索' },
    { id: 'goal', scope: 'like', evidenceKind: 'human-playtest', claim: '看懂后仍不愿再派工', predicted: 'no', contrary: 'yes',
      onSupport: '试改目标', onContrary: '保留原派工' },
  ],
  experiments: [{ id: 'watch', requires: ['five'], predictions: { signal: 'miss', goal: 'notice' }, changes: ['shift-order'], cost: 1,
    nextAction: '让参与者自由尝试早晚班，结束后问刚才在看哪里', stopIf: '当事人已经说清两班差别' }],
};
const root = 'test-results/play-diagnostics';
mkdirSync(root, { recursive: true });
const out = mkdtempSync(join(root, 'fun-study-'));
const planPath = join(out, 'plan.json'), study = join(out, 'study.json');
saveJson(planPath, plan);
const channel = process.env.E2E_CHANNEL || 'msedge';
const browser = await chromium.launch(channel === 'bundled' ? {} : { channel });
const shifts = new Map();
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(3500);
  await page.goto(pageUrl.href);
  const read = async () => {
    const [raw, queued, shipped] = await page.locator('.ledger b').evaluateAll(nodes => nodes.map(n => Number(n.innerText)));
    assert.equal(raw + queued + shipped, 6);
    return { raw, queued, shipped };
  };
  for (const shift of plan.search.scenarios) {
    await page.locator(`#${shift}`).click();
    const stock = await read(), cells = new Map();
    for (const job of actions) {
      await page.locator('#reset').click();
      assert.deepEqual(await read(), stock);
      await page.locator(`[data-job=${job}]`).click();
      await page.locator('#outcome', { hasText: '末轮运走' }).waitFor();
      cells.set(job, await read());
    }
    shifts.set(shift, { stock, cells });
  }
} finally { await browser.close(); }

// Isolated what-if: an idle sorting worker may escort one queued letter.
// This outcome belongs to the new rule only. It is never written to the page.
function start(scenario, seed, version = 'base', enabled = true) {
  const { stock } = shifts.get(scenario);
  return { scenario, seed, variant: version, enabled, build: version === 'base' ? build : variant.build,
    conditions: { start: scenario, enemy: 'last-boat', loadout: [], budget: 1 },
    state: { scenario, stock, express: version === 'express' && enabled } };
}
const driver = {
  start, variants: { express: { ...variant, replay: (scenario, seed, enabled) => start(scenario, seed, 'express', enabled) } },
  policies: { baseline: () => 'sort', pursue: ({ visible }) => visible.raw ? 'sort' : 'load', avoid: () => 'none' },
  observe: ({ stock, scenario }) => ({ phase: 'dispatch', checkpoint: scenario, visible: stock, offered: actions }),
  candidates: () => ({ complete: true, actions: actions.map(action => ({ action, cost: Number(action !== 'none'), category: action })) }),
  step(state, action) {
    const observed = shifts.get(state.scenario).cells.get(action);
    if (!observed) return { state, accepted: false };
    const forward = state.express && action === 'sort' && !state.stock.raw && observed.queued > 0;
    const stock = forward ? { ...observed, queued: observed.queued - 1, shipped: observed.shipped + 1 } : observed;
    return { accepted: true, end: 'natural', state: { ...state, stock }, forward };
  },
  summarize(_before, action, result) {
    const stock = result.state.stock;
    return { next: JSON.stringify(stock), cost: Number(action !== 'none'), outcome: 'closed', results: stock,
      milestones: action === 'none' ? [] : ['reinforced'], ...(result.forward && { change: 'forward' }) };
  },
};
const raw = await collectFunStudy(plan, driver);
// The page settles in one step. Use the observed no-help control, with no
// invented animation timing and no measurements borrowed from the variant.
for (const run of raw.runs) {
  if (run.origin !== 'normal' || run.steps[0]?.action !== 'sort') continue;
  const { stock, cells } = shifts.get(run.scenario);
  const extra = run.steps[0].results.shipped - cells.get('none').shipped;
  const events = [{ id: 'r', ms: 0, kind: '派工', role: 'ready' }];
  if (stock.raw) events.push({ id: 'c', ms: 0, kind: '待分拣', role: 'chance' });
  if (run.steps[0].results.raw < cells.get('none').raw) events.push({ id: 't', ms: 0, kind: '多分拣', role: 'trigger', parent: 'c' });
  if (extra > 0) events.push({ id: 'i', ms: 0, kind: '多装船', role: 'impact', parent: 't' });
  const { target, control, readyPredicate, opportunityUnit, scope } = sorting;
  run.episodes = [{ stepSeq: 0, scope, clock: 'simulation', sourceRef: `${run.scenario}/sort-vs-none`,
    lab: { build, target, control, readyPredicate, opportunityUnit, clock: 'simulation', objective: { metric: '多运封数', direction: 'max' },
      runs: [{ id: run.id, source: run.origin, cohort: run.scenario, reached: true, complete: true, durationMs: 0, events, value: extra }] } }];
}
saveJson(study, raw);
const { file, markdown } = JSON.parse(execFileSync(process.execPath, ['scripts/play-evidence/index.mjs', 'fun-study', study,
  '--plan', planPath, '--out', out], { encoding: 'utf8' }));
const report = readJson(file);
const cases = id => report.checks.find(c => c.id === id).cases;
for (const id of ['five', 'repeat']) {
  assert.equal(cases(id)[0].code, 'noCommon');
  assert.equal(cases(id)[0].detail.fixed.met, 1);
  assert.equal(cases(id)[0].detail.visible.met, 2);
}
assert.equal(cases('three')[0].code, 'common');
assert.deepEqual(cases('dispatch').map(c => [c.detail.scenario, c.code, c.detail.value]), [['early', 'paidOnce', 2], ['late', 'noChance', 0]]);
assert.match(readFileSync(markdown, 'utf8'), /反例 dispatch:1 .*无机会/);
assert.deepEqual(cases('express').map(c => c.code).sort(), ['improved', 'unchanged']);
assert.equal(report.search.variants.find(v => v.id === 'night').status, 'designOnly');
assert.equal(report.next.decisionId, 'watch');
assert.ok(report.gaps.some(gap => gap.includes('真人')));
assert.match(readFileSync(markdown, 'utf8'), /早晚班/);
console.log(JSON.stringify({ plan: planPath, study, file, markdown, coverage: report.search.used }));
