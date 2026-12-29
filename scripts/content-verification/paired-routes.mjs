import { isDeepStrictEqual as equal } from 'node:util';

// A route is identified by both policy name and seed. Only the project can replay its inputs.
// Decisions use `level` as the stage ID and `time` as elapsed time. Other numeric values are
// measurements except for `slot`. The remaining fields describe the choice made at this stage.
function indexRoutes(baseline, candidate) {
  const pairs = new Map();
  function add(route, side) {
    const { name, seed } = route;
    const key = JSON.stringify([name, seed]);
    let pair = pairs.get(key);
    if (!pair) {
      pair = { name, seed };
      pairs.set(key, pair);
    }
    if (pair[side]) pair[side] = { duplicate: true };
    else pair[side] = route;
  }
  for (const route of baseline) add(route, 'baseline');
  for (const route of candidate) add(route, 'candidate');
  return pairs.values();
}

function issue(pair, route) {
  if (!route) return 'missing-route';
  if (route.duplicate) return 'duplicate-route';
  if (route.name !== pair.name || route.seed !== pair.seed) return 'route-mismatch';
  if (!Array.isArray(route.decisions) || (!route.decisions.length && !route.stop)) return 'missing-decisions';
  const levels = new Set();
  for (const stage of route.decisions) {
    if (stage.level == null || levels.has(stage.level) || !Number.isFinite(stage.time)) return 'invalid-stage';
    levels.add(stage.level);
    if (!Array.isArray(stage.inputs)) return 'missing-inputs';
  }
  return null;
}

function unavailable(reason, route) {
  const observed = Array.isArray(route?.decisions) && (route.decisions.length > 0 || !!route.stop);
  return { status: reason.startsWith('missing') ? 'missing' : 'incompatible', reason,
    completed: observed ? !route.stop : null, stop: evidence(route?.stop), delta: null };
}

function evidence(stage) {
  if (!stage) return null;
  const { inputs, ...values } = stage;
  if (inputs) values.inputCount = inputs.length;
  return values;
}

function choice(stage) {
  return Object.fromEntries(Object.entries(stage).filter(([key, value]) =>
    key !== 'level' && (key === 'slot' || key === 'choice' || typeof value !== 'number')));
}

function deltas(previous, current) {
  const changes = {};
  for (const key of Object.keys(previous)) {
    if (key !== 'level' && key !== 'slot' && key !== 'choice' && Number.isFinite(previous[key]) && Number.isFinite(current[key])) {
      changes[key] = current[key] - previous[key];
    }
  }
  return changes;
}

// Compare presses at the same ordinal within a stage. Missing presses are distinct from a
// recorded miss (target: null). Keep only the first evidence of each kind, never the full tape.
function compareInputs(result, level, previous, current) {
  if (!previous || !current) return;
  for (let index = 0; index < Math.max(previous.length, current.length); index++) {
    const a = previous[index], b = current[index];
    if (!result.firstInput && !equal(a, b)) {
      result.firstInput = { level, index, previous: a ?? null, current: b ?? null };
      result.firstDifference ??= { kind: 'input', ...result.firstInput };
    }
    if (a && b && Object.hasOwn(a, 'target') && Object.hasOwn(b, 'target') && a.target !== b.target) {
      result.firstTarget = { level, index, previous: a, current: b };
      return;
    }
  }
}

function compare(pair, route) {
  const previous = pair.baseline;
  const problem = issue(pair, route);
  if (problem) return unavailable(problem, route);
  const stopped = !!(previous.stop || route.stop);
  const result = {
    status: stopped ? 'stopped' : 'unchanged', completed: !route.stop, stop: evidence(route.stop),
    firstDifference: null, firstInput: null, firstTarget: null, firstChoice: null, firstSlot: null,
    stages: [], delta: null,
  };
  const before = previous.decisions, after = route.decisions;
  for (let i = 0; i < Math.max(before.length, after.length); i++) {
    const a = before[i], b = after[i];
    if (a && b ? a.level !== b.level : !(a ? route.stop : previous.stop)) {
      return unavailable('stage-mismatch', route);
    }
    const level = (a ?? b).level;
    const oldInputs = a ?? previous.stop, newInputs = b ?? route.stop;
    if (!result.firstTarget && oldInputs.level === level && newInputs.level === level) {
      compareInputs(result, level, oldInputs.inputs, newInputs.inputs);
    }
    const from = evidence(a), to = evidence(b);
    result.stages.push({ level, previous: from, current: to, delta: a && b ? deltas(from, to) : null });
    if (equal(from, to)) continue;
    if (!result.firstDifference) result.firstDifference = { kind: a && b ? 'stage' : 'stop', level,
      previous: from ?? evidence(previous.stop), current: to ?? result.stop };
    if (a && b) {
      if (a.slot !== b.slot) result.firstSlot ??= { level, previous: a.slot ?? null, current: b.slot ?? null };
      if (!result.firstChoice) {
        const left = choice(from), right = choice(to);
        if (!equal(left, right)) result.firstChoice = { level, previous: left, current: right };
      }
    }
  }
  if (stopped) {
    if (!result.firstTarget && previous.stop && route.stop && previous.stop.level === route.stop.level) {
      compareInputs(result, previous.stop.level, previous.stop.inputs, route.stop.inputs);
    }
    const oldStop = evidence(previous.stop);
    if (!equal(oldStop, result.stop)) result.firstDifference ??= { kind: 'stop', previous: oldStop, current: result.stop };
  } else {
    if (result.firstDifference) result.status = 'changed';
    result.delta = result.stages.at(-1).delta;
  }
  return result;
}

function outcomes(routes, mode) {
  const counts = { unchanged: 0, changed: 0, stopped: 0, missing: 0, incompatible: 0 };
  const directions = Object.create(null);
  for (const route of routes) {
    const { status, delta } = route[mode];
    counts[status]++;
    if (!delta) continue;
    for (const [metric, change] of Object.entries(delta)) {
      const tally = directions[metric] ??= { increase: 0, decrease: 0, unchanged: 0, unavailable: routes.length, divergent: false };
      tally[change > 0 ? 'increase' : change < 0 ? 'decrease' : 'unchanged']++;
      tally.unavailable--;
      tally.divergent = tally.increase > 0 && tally.decrease > 0;
    }
  }
  return { completePairs: counts.unchanged + counts.changed, counts, directions };
}

function brief(result, baseline) {
  const reason = result.reason ?? result.stop?.reason ?? baseline.stop?.reason;
  return { status: result.status, timeDelta: result.delta?.time ?? null, ...(reason && { reason }) };
}

function summary(routes) {
  const fixed = outcomes(routes, 'fixed'), adaptive = outcomes(routes, 'adaptive');
  const status = routes.length ? ['incompatible', 'missing', 'stopped', 'changed', 'unchanged']
    .find(key => fixed.counts[key] || adaptive.counts[key]) : 'missing';
  return { status, noOp: status === 'unchanged', total: routes.length, fixed, adaptive,
    routes: routes.map(route => ({ name: route.name, seed: route.seed,
      fixed: brief(route.fixed, route.baseline), adaptive: brief(route.adaptive, route.baseline) })) };
}

// Replay errors (including project assertions) must propagate. Only explicit stops are observations.
export function compareRoutes({ baseline, candidate, replay }) {
  const routes = [];
  for (const pair of indexRoutes(baseline, candidate)) {
    const { name, seed, baseline: previous } = pair;
    const problem = issue(pair, previous);
    if (problem) {
      routes.push({ name, seed, baseline: unavailable(problem, previous), fixed: unavailable(problem),
        adaptive: unavailable(problem, pair.candidate) });
      continue;
    }
    routes.push({ name, seed, baseline: { completed: !previous.stop, stop: evidence(previous.stop) },
      fixed: compare(pair, replay(previous)), adaptive: compare(pair, pair.candidate) });
  }
  return { routes, summary: summary(routes) };
}
