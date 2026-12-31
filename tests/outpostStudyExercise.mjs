// Use the actual outpost shop, RNG, action transitions and settlement. Only the
// strategies and what we count as a useful opportunity belong to this exercise.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build as bundle } from 'esbuild';
import { discoverWorkspaceAliases } from '../scripts/workspaceAliases.mjs';
import { saveJson } from '../scripts/play-evidence/evidence.mjs';
import { collectFunStudy } from '../scripts/play-evidence/fun-search.mjs';
import { studyHandoff } from '../scripts/play-evidence/handoff.mjs';
import { digest } from '../scripts/play-evidence/measurements.mjs';

const root = resolve(import.meta.dirname, '..');
const gameDir = join(root, 'games/p1-2d-outpost');
const prices = JSON.parse(readFileSync(join(gameDir, 'balance/first-purchase.json'), 'utf8'));
const { outputFiles: [rules] } = await bundle({ entryPoints: [join(gameDir, 'src/core/outpostState.ts')],
  alias: discoverWorkspaceAliases(root), platform: 'node', format: 'esm', write: false, bundle: true });
const { createInitialOutpostState, applyOutpostAction, canPurchaseOffer } = await import(
  `data:text/javascript;base64,${Buffer.from(rules.contents).toString('base64')}`);
const build = digest(Buffer.concat([rules.contents, Buffer.from(JSON.stringify(prices)), readFileSync(new URL(import.meta.url))]));
const compass = 'relic-compass', flask = 'ember-flask', star = 'solar-astrolabe';
const scenarios = new Map(prices.candidates.map(({ id, overrides }) => {
  const p = { ...prices.base, ...overrides };
  return [id, { baseGold: p['opening.baseGold'], merchantBonusGold: p['opening.merchant.bonusGold'],
    shopCostOverrides: { [compass]: p[`shop.${compass}.cost`], [flask]: p[`shop.${flask}.cost`] } }];
}));
const moves = ['harvest', 'fortify'];
const timing = { kind: 'payoffWindow', invest: 'compass', opportunity: 'star-available', payoff: 'star-bought', deadline: 'departure' };
const purchase = { kind: 'choicePayoff', action: compass, scope: 'before-departure', target: '首航前买下星盘',
  control: 'player', readyPredicate: '罗盘入袋', opportunityUnit: '星盘在售且满足金币与前置' };
const checks = [
  { id: 'clock', ...timing, policy: 'pursue' },
  { id: 'spending', ...purchase },
  { id: 'route', kind: 'buildJourney', invest: 'compass', formed: 'star-available', payoff: 'star-bought' },
  { id: 'convoy', kind: 'milestone', event: 'convoy', from: 'departure' },
  { id: 'switch', kind: 'buildTransformation', before: [compass], after: [compass, flask],
    reference: 'fortify', action: 'harvest', metric: 'starByConvoy', direction: 'max', costWeight: 0 },
  { id: 'same', kind: 'fixed', actions: moves, budget: 30, costUnit: 'gold', objective: { metric: 'starByConvoy', direction: 'max', threshold: 1 } },
];
const plan = {
  game: prices.game, build, question: '同样让罗盘和烧瓶合计便宜五金，会让星盘提前到首航前吗？',
  decision: '要保住星盘至少出航一次才能买到的节奏，该改哪件的价格？',
  preserve: ['星盘售价与解锁条件', '第一回合能买烧瓶'], alternatives: ['保留原价', '降罗盘', '降烧瓶'],
  search: { scenarios: [...scenarios.keys()], discovery: prices.seeds.tuning, holdout: prices.seeds.holdout, seed: 7,
    maxBranches: 300, maxRuleSteps: 4000, maxDepth: prices.maxStepsPerRun, followUp: 'pursue', scope: '首航采集或加固，先买烧瓶或保留金币' },
  checks: [...checks, ...checks.map(c => ({ ...c, id: `${c.id}-holdout`, split: 'holdout' }))],
  hypotheses: [
    { id: 'safe', scope: 'clock', evidenceKind: 'simulation', claim: '两种改价都要出航后才买得起星盘',
      predicted: 'lateOpportunity', contrary: 'onTime', onSupport: '比较其他前置商品', onContrary: '排除能在出航前买到星盘的改价' },
    { id: 'paid', scope: 'spending', evidenceKind: 'simulation', claim: '买了罗盘且够钱就会在首航前买星盘',
      predicted: 'paidOnce', contrary: 'unused', onSupport: '核对下次消费', onContrary: '保留烧瓶优先的反例' },
  ],
};

const canBuy = (s, id) => canPurchaseOffer(s, s.shop.find(offer => offer.id === id));
const checkpoint = s => digest(JSON.stringify(s));
const fork = s => s.turn === 1 && s.bag.length === 1 && s.bag[0] === compass && canBuy(s, flask);
// A compound probe has two legal, separately settled inputs. The loadout is
// read back from the bag. The chosen move never changes the purchase price.
const options = moves.flatMap(treatment => [
  { action: treatment, treatment, loadout: [compass] },
  { action: `${flask}+${treatment}`, treatment, loadout: [compass, flask] },
]);
// This study stops shopping when the convoy arrives. Remaining turns still
// play through to settlement. A star in the final bag therefore has a receipt
// before the convoy, which we independently cross-check against the trace.
const select = (...order) => ({ offered, visible }) => order.find(action => offered.includes(action) &&
  (visible.turn <= 2 || ![compass, flask, star].includes(action)));
const driver = {
  start(scenario, seed) {
    const state = createInitialOutpostState(seed, { metaCompletedRuns: 1, overrides: scenarios.get(scenario) });
    return { state, scenario, seed, build, variant: 'base', conditions: { start: scenario, enemy: 'convoy', budget: 30, loadout: [] } };
  },
  policies: {
    baseline: select('merchant', 'decline', compass, flask, star, 'harvest'),
    pursue: select('merchant', 'decline', compass, star, 'harvest'),
    avoid: select('engineer', 'decline', 'fortify'),
  },
  observe(s) {
    const shop = s.shop.filter(o => [compass, flask, star].includes(o.id) && !o.sold);
    const offered = s.phase === 'opening' ? ['merchant', 'engineer', 'alchemist'] : s.activeEvent ? ['accept', 'decline'] :
      [...moves, 'scout', ...shop.filter(o => canPurchaseOffer(s, o)).map(o => o.id),
        ...(fork(s) ? options.filter(o => o.loadout.length > 1).map(o => o.action) : [])];
    return { phase: s.phase, checkpoint: checkpoint(s), offered, visible: { turn: s.turn, gold: s.gold, hull: s.hull, bag: s.bag,
      shop: shop.map(({ id, cost, requires }) => ({ id, cost, requires })) } };
  },
  candidates: s => fork(s) ? { complete: true, actions: options } : null,
  step(s, action) {
    const [first, move] = action.split('+');
    const command = s.phase === 'opening' ? { kind: 'choose_opening', doctrine: first } : s.activeEvent ?
      { kind: 'resolve_event', accept: first === 'accept' } : [compass, flask, star].includes(first) ?
        { kind: 'buy_item', itemId: first } : { kind: 'decide', decision: first };
    const initial = applyOutpostAction(s, command);
    const final = move ? applyOutpostAction(initial.state, { kind: 'decide', decision: move }) : initial;
    const accepted = initial.events.length > 0 && final.events.length > 0;
    return { accepted, state: final.state, events: move ? [...initial.events, ...final.events] : initial.events,
      end: final.state.phase === 'settled' ? 'natural' : undefined };
  },
  summarize(s, _action, { state: next, events }) {
    const milestones = [];
    const purchase = events.find(e => e.kind === 'item_bagged');
    if (purchase?.itemId === compass) milestones.push('compass');
    // Offers unlocked by sailing become actionable at the next shop decision.
    if (purchase?.itemId === compass ? canBuy(next, star) : s.phase === 'playing' && !s.activeEvent && canBuy(s, star)) {
      milestones.push('star-available');
    }
    if (purchase?.itemId === star) milestones.push('star-bought');
    if (events.some(e => e.kind === 'turn_resolved' && e.turn === 1)) milestones.push('departure');
    if (events.some(e => e.kind === 'event_triggered')) milestones.push('convoy');
    return { next: checkpoint(next), cost: purchase?.cost ?? 0, loadout: next.bag, outcome: events.map(e => e.kind).join('+'),
      milestones, results: { turn: next.turn, gold: next.gold, score: next.score, hull: next.hull, starByConvoy: Number(next.bag.includes(star)) } };
  },
};

const dir = 'test-results/play-diagnostics';
mkdirSync(dir, { recursive: true });
const out = mkdtempSync(join(dir, 'outpost-study-'));
const file = name => join(out, name);
saveJson(file('plan.json'), plan);
const study = await collectFunStudy(plan, driver);
assert.deepEqual(study.search.failures, []);
assert.ok(study.search.coverage.every(c => c.exhaustive));
for (const run of study.runs) {
  const find = name => run.steps.findIndex(step => step.milestones.includes(name));
  const bought = find('star-bought'), convoy = find('convoy'), departure = find('departure');
  assert.ok(departure >= 0 && convoy > departure && run.end === 'natural');
  assert.equal(run.steps.at(-1).results.starByConvoy, Number(bought >= 0 && bought < convoy));
  if (run.branch) continue;
  const invest = find('compass');
  if (invest < 0) continue;
  const access = find('star-available');
  const events = [{ id: 'r', kind: '罗盘入袋', role: 'ready', ms: 0 }];
  if (access >= invest && access < departure) events.push({ id: 'c', kind: '可以买星盘', role: 'chance', ms: 0 });
  const paid = bought >= invest && bought < departure;
  if (paid) events.push({ id: 't', parent: 'c', kind: '选星盘', role: 'trigger', ms: 0 },
    { id: 'i', parent: 't', kind: '星盘入袋', role: 'impact', ms: 0 });
  const { scope, target, control, readyPredicate, opportunityUnit } = purchase;
  run.episodes = [{ stepSeq: invest, scope, clock: 'simulation', sourceRef: `${run.id}/shop`,
    lab: { build, target, control, readyPredicate, opportunityUnit, clock: 'simulation', objective: { metric: '首航前入袋', direction: 'max' },
      runs: [{ id: run.id, source: run.origin, cohort: run.scenario, reached: true, complete: true, durationMs: 0, events, value: Number(paid) }] } }];
}
saveJson(file('study.json'), study);
const { report, markdown } = studyHandoff(file('study.json'), { plan: file('plan.json'), focus: { runId: 'run:1', stepSeq: 1 } });
const cases = id => report.checks.find(c => c.id === id).cases;
for (const suffix of ['', '-holdout']) {
  const clock = cases(`clock${suffix}`);
  for (const [scenario, code] of [['discount-compass', 'onTime'], ['discount-flask', 'lateOpportunity']]) {
    const rows = clock.filter(c => c.detail.scenario === scenario);
    assert.equal(rows.length, suffix ? prices.seeds.holdout.length : prices.seeds.tuning.length);
    assert.ok(rows.every(row => row.code === code));
  }
  assert.deepEqual(new Set(cases(`spending${suffix}`).map(c => c.code)), new Set(['paidOnce', 'unused', 'noChance', 'notChosen']));
  assert.deepEqual(new Set(cases(`switch${suffix}`).map(c => c.code)), new Set(['unchanged_action', 'old_action_value_decreased']));
  assert.deepEqual(new Set(cases(`same${suffix}`).map(c => c.code)), new Set(['common', 'noCommon']));
}
assert.match(markdown, /机会太晚/);
assert.equal(report.branches.excluded.length, 0);
saveJson(file('report.json'), report);
writeFileSync(file('handoff.md'), markdown);
console.log(JSON.stringify({ out, compared: report.branches.compared, coverage: study.search.used,
  timing: cases('clock').map(row => [row.detail.scenario, row.code]), payoff: report.checks.find(c => c.id === 'spending').groups }));
