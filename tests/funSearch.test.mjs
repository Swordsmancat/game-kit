import { expect, it } from 'vitest';
import { collectFunStudy } from '../scripts/play-evidence/fun-search.mjs';

const plan = (search = {}, variants = []) => ({ game: 'relay', build: 'one', variants, search: {
  scenarios: ['gate'], discovery: [1], holdout: [], seed: 840, maxBranches: 60, maxRuleSteps: 240,
  maxDepth: 4, followUp: 'baseline', ...search,
} });
const rules = { id: 'boost', base: 'one', build: 'two', kind: 'rule', changed: ['charge'],
  heldFixed: ['enemy'], comparableOutcomes: ['score'] };
const choices = [{ action: 'keep', cost: 2, path: 'direct' }, { action: 'skip', cost: 0 },
  { action: 'turn', cost: 2, path: 'relay' }];

// The expensive branch menu is only available after opening the gate. A replay
// that skips the prefix cannot apply a treatment or earn the final reward.
function relay(actions = choices) {
  function start(scenario, seed, variant = 'base', enabled = true) {
    return { scenario, seed, build: variant === 'base' ? 'one' : 'two', variant, enabled,
      conditions: { start: 'east', enemy: 'wall', loadout: ['a', 'a', 'b'], budget: 2 },
      state: { phase: 'gate', seed, boost: variant === rules.id && enabled && seed % 2 === 0 } };
  }
  function policy(action) {
    return ({ offered }) => offered.includes(action) ? action : offered[0];
  }
  return {
    start,
    policies: { baseline: policy('keep'), pursue: policy('turn'), avoid: policy('skip') },
    observe({ phase, seed }) {
      return { phase, checkpoint: phase, visible: { wind: 'east' }, future: seed,
        offered: phase === 'gate' ? ['open'] : phase === 'bridge' ? ['keep', 'turn', 'skip'] : ['take', 'wait'] };
    },
    candidates(state) { return state.phase === 'bridge' ? { complete: true, actions } : null; },
    step(state, action) {
      const { phase, boost } = state;
      if (phase === 'gate') return { accepted: action === 'open', state: { ...state, phase: 'bridge' } };
      if (phase === 'bridge') return { accepted: action !== 'locked', state: { ...state, phase: 'exit', move: action } };
      const score = (state.move === 'skip' ? 0 : 1) + Number(boost) + Number(action === 'take');
      return { accepted: true, end: score > 1 ? 'won' : 'lost', state: { ...state, phase: 'done', score } };
    },
    summarize(before, action, result, detail) {
      const { state } = result;
      const report = { cost: before.phase === 'bridge' && action !== 'skip' ? 2 : 0,
        next: state.phase, outcome: state.score ?? state.phase, eventKey: state.phase };
      if (result.end) {
        report.results = { score: state.score };
        if (state.boost) report.change = 'charge';
        if (detail === 'trace') report.episodes = [{ scope: 'gate', clock: 'simulation', sourceRef: 'gate-finish' }];
      }
      return report;
    },
    variants: { boost: { ...rules, replay: (scenario, seed, enabled) => start(scenario, seed, rules.id, enabled) } },
  };
}
const probes = study => study.runs.filter(run => run.branch);

it('executes all normal policies, forks a shared reachable prefix once and independently proves every small-space outcome', async () => {
  const study = await collectFunStudy(plan({ holdout: [2] }), relay([...choices, choices[0]]));
  const normal = study.runs.filter(run => run.origin === 'normal');
  expect(normal.map(run => run.policy)).toEqual(['baseline', 'pursue', 'avoid', 'baseline', 'pursue', 'avoid']);
  expect(normal.map(run => run.end)).toEqual(['won', 'won', 'lost', 'won', 'won', 'lost']);
  expect(new Set(normal.map(run => run.rootId)).size).toBe(2);
  expect(study.search.used).toEqual({ branches: 18, ruleSteps: 54 });
  for (const row of study.search.coverage) {
    expect(row).toMatchObject({ seq: 1, verified: ['keep', 'skip', 'turn'], exhaustive: true, uncovered: [] });
  }
  expect(probes(study).map(run => [run.split, run.branch.results.score])).toEqual([
    ['discovery', 2], ['discovery', 1], ['discovery', 2], ['holdout', 2], ['holdout', 1], ['holdout', 2],
  ]);
  for (const run of probes(study)) {
    expect(run.steps.map(step => step.action)).toEqual(['open', run.branch.conditions.action, 'take']);
    expect(run.episodes).toEqual([{ runId: run.id, stepSeq: 2, scope: 'gate', clock: 'simulation', sourceRef: 'gate-finish' }]);
    expect(run.branch.conditions.followUp).toBe('baseline');
  }
  expect(JSON.parse(JSON.stringify(study))).toEqual(study);
});

it('keeps different prefixes apart even when the visible checkpoint, controls and outcomes are identical', async () => {
  const driver = relay();
  const observe = driver.observe, step = driver.step;
  driver.observe = state => state.phase === 'gate' ? { ...observe(state), offered: ['open', 'side'] } : observe(state);
  driver.step = (state, action) => step(state, action === 'side' ? 'open' : action);
  driver.policies.pursue = ({ offered }) => offered.includes('side') ? 'side' : offered[0];
  const study = await collectFunStudy(plan(), driver);
  expect(new Set(probes(study).map(run => run.branch.conditions.start)).size).toBe(2);
  expect(probes(study).map(run => run.steps[0].action)).toEqual(['open', 'side', 'open', 'side', 'open', 'side']);
});

it('uses only detached public views for policies and preserves real permutation inputs separately from treatment labels', async () => {
  const permutations = [['a', 'a', 'b'], ['a', 'b', 'a'], ['b', 'a', 'a']]
    .map(loadout => ({ loadout, action: loadout.join(''), treatment: 'fire' }));
  const driver = relay([...permutations, permutations[0]]);
  const summarize = driver.summarize;
  driver.summarize = (...args) => {
    const report = summarize(...args);
    if (args[0].phase === 'bridge') report.loadout = [...args[2].state.move];
    return report;
  };
  const calls = [];
  driver.policies.pursue = (...args) => {
    const [view] = args;
    calls.push(structuredClone(args));
    view.visible.wind = 'west';
    return view.offered.shift();
  };
  const study = await collectFunStudy(plan({ followUp: 'pursue' }), driver);
  expect(calls[1]).toEqual([{ visible: { wind: 'east' }, offered: ['keep', 'turn', 'skip'] }]);
  expect(probes(study).map(run => run.steps[1].action).sort()).toEqual(['aab', 'aba', 'baa']);
  for (const run of probes(study)) {
    expect(run.branch.conditions).toMatchObject({ followUp: 'pursue', action: 'fire', loadout: [...run.steps[1].action] });
    expect(run.steps[1].visible.wind).toBe('east');
  }
  driver.policies.pursue = () => 'baa';
  const hidden = await collectFunStudy(plan(), driver);
  expect(hidden.runs[1]).toMatchObject({ end: 'error', reason: 'unofferedAction' });
  expect(probes(hidden)).toEqual([]);
});

it('expands a decision exclusive to a verified alternative and verifies its prefix on the held-out start', async () => {
  const driver = relay();
  const observe = driver.observe;
  driver.observe = state => state.phase === 'bridge' ? { ...observe(state), offered: ['keep', 'turn', 'skip', 'detour'] } : observe(state);
  driver.candidates = state => {
    if (state.phase === 'bridge') return { complete: true, actions: [...choices, { action: 'detour' }] };
    if (state.move === 'detour') return { complete: true, actions: [{ action: 'take' }, { action: 'wait' }] };
    return null;
  };
  const study = await collectFunStudy(plan({ holdout: [2] }), driver);
  const later = probes(study).filter(r => r.branch.seq === 2);
  expect(later.map(r => [r.split, r.steps[1].action, r.end])).toEqual([
    ['discovery', 'detour', 'won'], ['discovery', 'detour', 'lost'],
    ['holdout', 'detour', 'won'], ['holdout', 'detour', 'lost'],
  ]);
  expect(study.search.coverage.filter(c => c.seq === 2).every(c => c.exhaustive)).toBe(true);
});

it('excludes a legal input whose actual equipment receipt differs from the requested permutation', async () => {
  const driver = relay([{ action: 'equip', loadout: ['a', 'b'], treatment: 'fire' }]);
  const summarize = driver.summarize;
  driver.summarize = (...args) => ({ ...summarize(...args), loadout: ['b', 'a'] });
  const study = await collectFunStudy(plan(), driver);
  expect(study.search.failures).toMatchObject([{ reason: 'loadoutMismatch' }]);
  expect(study.search.coverage[0].uncovered).toEqual(['equip']);
  expect(probes(study)).toEqual([]);
});

it('reserves independent replay, rotates strata, and freezes discovery choices before testing holdout', async () => {
  const many = [...choices, ...Array.from({ length: 32 }, (_, i) => ({ action: `move${i}`, cost: 3,
    category: i % 2 ? 'left' : 'right', recipient: i % 3 ? 'cat' : 'dog' }))];
  const driver = relay(many);
  const original = driver.candidates;
  driver.candidates = state => state.seed === 2 && state.phase === 'bridge' ?
    { complete: true, actions: [...many, { action: 'holdoutOnly', cost: 0 }] } : original(state);
  const settings = plan({ maxBranches: 30, holdout: [2] });
  const study = await collectFunStudy(settings, driver);
  expect(await collectFunStudy(settings, driver)).toEqual(study);
  const [seen, held] = study.search.coverage;
  expect(seen.verified.slice(0, 3)).toEqual(['keep', 'skip', 'turn']);
  const rows = seen.verified.slice(3).map(id => many.find(row => row.action === id));
  expect(new Set(rows.map(row => `${row.category}/${row.recipient}`)).size).toBe(3);
  expect(held.verified).toEqual(seen.verified);
  expect(held.uncovered).toContain('holdoutOnly');
  expect(seen.exhaustive).toBe(false);
  expect(study.search.used.branches).toBe(30);
  expect(study.search.exhausted).toContain('maxBranches');
  await expect(collectFunStudy(plan({ holdout: [1] }), driver)).rejects.toThrow(/种子/);
});

it('charges rejected actions, driver failures and changed trace events without publishing those branches', async () => {
  const driver = relay([...choices, { action: 'locked' }, { action: 'broken' }]);
  const step = driver.step, summarize = driver.summarize;
  let charged = 0;
  driver.step = (state, action) => {
    charged++;
    if (action === 'broken') throw new Error('private path');
    return step(state, action);
  };
  driver.summarize = (...args) => {
    const report = summarize(...args);
    if (args[3] === 'trace' && args[0].move === 'turn') report.eventKey = 'different';
    return report;
  };
  const study = await collectFunStudy(plan(), driver);
  expect(study.search.used.ruleSteps).toBe(charged);
  expect(study.search.failures.map(row => row.reason).sort()).toEqual(['illegalAction', 'replayMismatch', 'stepError']);
  expect(JSON.stringify(study)).not.toContain('private path');
  expect(probes(study).map(run => run.branch.conditions.action)).toEqual(['keep', 'skip']);
  expect(study.search.coverage[0].uncovered).toEqual(['turn', 'locked', 'broken']);
});

it('separates rule step exhaustion, depth cutoffs, and genuinely unreached states', async () => {
  const tight = await collectFunStudy(plan({ maxRuleSteps: 15 }), relay());
  expect(tight.search.used.ruleSteps).toBe(15);
  expect(tight.search.exhausted).toContain('maxRuleSteps');
  expect(tight.search.coverage[0].verified).toEqual(['keep']);
  const short = await collectFunStudy(plan({ maxDepth: 1 }), relay());
  expect(short.runs.map(run => run.reason)).toEqual(['maxDepth', 'maxDepth', 'maxDepth']);
  expect(short.search.coverage).toEqual([]);
  const driver = relay();
  driver.candidates = () => null;
  const missed = await collectFunStudy(plan(), driver);
  expect(missed.search.unreached).toEqual(missed.runs.map(run => run.id));
  delete driver.candidates;
  expect((await collectFunStudy(plan(), driver)).runs.map(run => run.end)).toEqual(['won', 'won', 'lost']);
});

it('rejects a changed seed, reused state and a forged receipt before assigning a branch outcome', async () => {
  for (const reason of ['invalidStart', 'sharedState', 'startMismatch']) {
    const driver = relay();
    const start = driver.start, initial = start('gate', 1);
    let count = 0;
    driver.start = (...args) => {
      if (reason === 'sharedState') return initial;
      const opened = start(...args);
      if (++count > 3) {
        if (reason === 'invalidStart') opened.seed++;
        else opened.conditions.enemy = 'other';
      }
      return opened;
    };
    const study = await collectFunStudy(plan(), driver);
    expect(probes(study)).toEqual([]);
    expect(study.search.failures.some(row => row.reason === reason)).toBe(true);
  }
});

it('rejects protected changes before spending any rule budget', async () => {
  const driver = relay();
  let started = false;
  driver.start = () => { started = true; };
  await expect(collectFunStudy({ ...plan({}, [rules]), preserve: ['charge'] }, driver)).rejects.toThrow(/preserve/);
  expect(started).toBe(false);
});
it('replays both switch positions and a non-trigger control, with no claims for missing, numeric or substituted implementations', async () => {
  const driver = relay();
  delete driver.candidates;
  const variants = [rules, { ...rules, id: 'absent', kind: 'slice' }, { ...rules, id: 'number', kind: 'numeric' },
    { ...rules, id: 'other', changed: ['cost'] }];
  driver.variants.other = { ...driver.variants.boost, id: 'other' };
  const study = await collectFunStudy(plan({ discovery: [1, 2] }, variants), driver);
  expect(study.search.variants.map(item => item.status)).toEqual(['verified', 'designOnly', 'simCompare', 'failed']);
  const [control, change] = study.search.variants[0].cases;
  expect(control.status).toBe('unchanged');
  expect(change.firstDivergence).toMatchObject({ seq: 2, change: 'charge' });
  const trials = study.runs.filter(run => run.variant);
  expect(trials.map(run => run.enabled)).toEqual([false, true, false, true]);
  for (const run of trials) {
    expect(run).toMatchObject({ build: 'two', variant: rules.id, origin: 'probe' });
    const base = study.runs.find(row => row.id === run.baseRunId);
    expect(run.steps.map(step => step.action)).toEqual(base.steps.map(step => step.action));
  }
});

it('stops at the first illegal continuation and rejects disabled drift or an undeclared change', async () => {
  for (const mode of ['fork', 'off', 'wrong']) {
    const driver = relay();
    delete driver.candidates;
    const { observe, summarize } = driver;
    const registered = driver.variants.boost, replay = registered.replay;
    registered.replay = (...args) => {
      const start = replay(...args);
      if (mode === 'off') start.state.boost = true;
      return start;
    };
    driver.observe = state => mode === 'fork' && state.boost && state.phase === 'exit' ?
      { ...observe(state), offered: ['wait'] } : observe(state);
    driver.summarize = (...args) => {
      const row = summarize(...args);
      if (mode === 'fork' && args[0].boost && args[0].phase === 'bridge') Object.assign(row, { outcome: 'charged', change: 'charge' });
      if (mode === 'wrong' && row.change) row.change = 'cost';
      return row;
    };
    const study = await collectFunStudy(plan({ discovery: [2] }, [rules]), driver);
    const row = study.search.variants[0].cases[0];
    if (mode === 'fork') {
      expect(row).toMatchObject({ status: 'forked', illegalAt: 2 });
      expect(study.runs.find(run => run.id === row.on).steps.map(step => step.action)).toEqual(['open', 'keep']);
    } else {
      expect(row.reason).toBe(mode === 'off' ? 'offMismatch' : 'undeclaredDivergence');
      expect(study.runs.some(run => run.enabled)).toBe(false);
    }
  }
});
