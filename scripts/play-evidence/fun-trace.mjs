// Project events, not estimated attention. IDs identify one occurrence; parents must
// already exist, including events at the same time. Never join by nearest timestamp.
export function check(ok, message) {
  if (!ok) throw new Error(`fun-lab: ${message}`);
}

export function text(value, path) {
  check(typeof value === 'string' && value.trim(), `${path} 应为非空字符串`);
}

const roles = new Set(['ready', 'risk', 'chance', 'blocked', 'trigger', 'step', 'impact', 'defeat']);
const stages = ['early', 'middle', 'late'];
const dimensions = ['carrier', 'target', 'zone', 'phase'];

function readStages(run) {
  if (run.stages === undefined) return [];
  check(Array.isArray(run.stages) && run.stages.length === 3, `${run.id}.stages 需依次给出前中后三个阶段`);
  let last = 0;
  return run.stages.map(({ endMs, shot }, i) => {
    check(Number.isFinite(endMs) && endMs > last && endMs <= run.durationMs, `${run.id}.stages[${i}].endMs 越界或未递增`);
    if (shot !== undefined) {
      text(shot?.name, 'shot.name');
      text(shot.view, 'shot.view');
      check(typeof shot.sha256 === 'string' && /^[a-f0-9]{64}$/.test(shot.sha256) &&
        typeof shot.rgb === 'string' && /^[a-f0-9]{864}$/.test(shot.rgb), 'shot 需要 PNG 摘要和 16×9 RGB 采样');
    }
    const stage = { name: stages[i], startMs: last, endMs, shot, signatures: new Map(), impacts: 0, defeats: 0 };
    last = endMs;
    return stage;
  });
}

function visual(a, b) {
  if (!a || !b) return { status: 'uncovered' };
  if (a.view !== b.view) return { status: 'incomparable' };
  let delta = 0;
  for (let i = 0; i < a.rgb.length; i += 2) {
    delta += Math.abs(parseInt(a.rgb.slice(i, i + 2), 16) - parseInt(b.rgb.slice(i, i + 2), 16));
  }
  return { status: 'sampled', samePng: a.sha256 === b.sha256, meanRgbDelta: delta / (16 * 9 * 3) };
}

function evolution(parts) {
  const transitions = [];
  for (const [i, j] of parts.length ? [[0, 1], [1, 2], [0, 2]] : []) {
    const a = parts[i], b = parts[j];
    const gained = difference(b.signatures, a.signatures), lost = difference(a.signatures, b.signatures);
    transitions.push({ from: a.name, to: b.name, gained, lost, visual: visual(a.shot, b.shot) });
  }
  return { stages: parts.map(({ name, startMs, endMs, impacts, defeats, shot, signatures }) => ({
    name, startMs, endMs, impacts, defeats, behaviors: signatures.size,
    shot: shot ? { name: shot.name, sha256: shot.sha256 } : null,
  })), transitions };
}

function witness(node) {
  const chain = [];
  for (let n = node; n; n = n.parent) {
    const details = dimensions.filter(key => n.event[key] !== undefined).map(key => `${key}=${n.event[key]}`);
    chain.push(details.length ? `${n.event.kind} (${details.join(', ')})` : n.event.kind);
  }
  const { id, ms, carrier, target, zone, phase } = node.event;
  return { id, ms, carrier, target, zone, phase, chain: chain.reverse() };
}

export function difference(left, right) {
  let count = 0, example = null;
  for (const [key, node] of left) {
    if (right.has(key)) continue;
    count++;
    example ??= witness(node);
  }
  return { count, example };
}

// Half-open windows [first, first + windowMs). Only distinct, realized removals count.
function burst(events, { windowMs, minDefeats }) {
  let start = 0, peak = null, firstMs = null;
  for (let i = 0; i < events.length; i++) {
    const end = events[i];
    while (end.ms - events[start].ms >= windowMs) start++;
    const count = i - start + 1;
    if (count >= minDefeats) firstMs ??= end.ms;
    if (!peak || count > peak.count) {
      peak = { count, fromMs: events[start].ms, toMs: end.ms, first: events[start].id, last: end.id };
    }
  }
  return { peak, firstMs };
}

export function analyzeTrace(run, policy, paths) {
  const { id, durationMs, events, complete } = run;
  check(Number.isFinite(durationMs) && durationMs >= 0 && typeof complete === 'boolean' && Array.isArray(events),
    `${id} 需要 durationMs、complete 与 events`);
  const reached = run.reached;
  check(typeof reached === 'boolean', `${id}.reached 需要明确是否抵达`);
  if (!complete || !reached) text(run.reason, `${id}.reason`);
  if (run.anchorMs !== undefined) check(policy.clock === 'presentation' && Number.isFinite(run.anchorMs) && run.anchorMs >= 0,
    `${id}.anchorMs 只能用于同速实录时间，不能从模拟刻推断`);
  const parts = readStages(run);
  const nodes = new Map(), signatures = new Map(), removed = new Set(), paid = new Set(), used = new Set();
  const clears = [], attributed = [], chances = [], chanceEvents = [], blocked = new Set();
  let readyMs = null, triggers = 0, impacts = 0, strongest = null, lastMs = 0;
  let risk = 0, firstBlocked = null;
  let firstPayoff = null, lastPayoffMs = 0, longestGap = { fromMs: 0, toMs: 0 };
  function gap(end) {
    if (end - lastPayoffMs > longestGap.toMs - longestGap.fromMs) longestGap = { fromMs: lastPayoffMs, toMs: end };
  }
  for (const [i, event] of events.entries()) {
    const at = `${id}.events[${i}]`;
    text(event?.id, `${at}.id`);
    text(event.kind, `${at}.kind`);
    const { ms, role = 'step', parent } = event;
    check(roles.has(role) && !nodes.has(event.id), `${at} 未知 role 或重复事件 ID`);
    check(Number.isFinite(ms) && ms >= lastMs && ms <= durationMs, `${at}.ms 越界或倒序`);
    lastMs = ms;
    for (const field of dimensions) if (event[field] !== undefined) text(event[field], `${at}.${field}`);
    const prev = nodes.get(parent);
    check(parent === undefined || prev, `${at}.parent 必须指向前面的事件`);
    check(prev?.event.role !== 'blocked', `${at} 被阻止的请求不能产生后果`);
    if (event.control !== undefined) check(event.control === (policy.control ?? 'unknown'), `${at}.control 不同，需拆分目标`);
    if (event.actionable !== undefined) {
      check(role === 'chance' && typeof event.actionable === 'boolean' && (!event.actionable || policy.control === 'player'),
        `${at}.actionable 只能确认玩家可执行的机会`);
    }
    const node = { event, parent: prev, chance: prev?.chance, trigger: prev?.trigger };
    nodes.set(event.id, node);
    if (role === 'ready') {
      check(readyMs === null && !prev, `${at} 重复成型或成型不是根`);
      readyMs = ms;
      continue;
    }
    if (role === 'risk') {
      check(reached && !prev, `${at} 风险集合须在抵达后独立记录`);
      risk++;
      continue;
    }
    if (role === 'chance') {
      check(reached && readyMs !== null && !prev, `${at} 机会必须在抵达和成型后独立记录`);
      node.chance = event.id;
      chances.push(event.id);
      chanceEvents.push({ id: event.id, ms, actionable: event.actionable === true });
      continue;
    }
    if (role === 'blocked') {
      check(prev?.event.role === 'chance' && !used.has(node.chance) && !blocked.has(node.chance),
        `${at} blocked 须指向未结算的机会`);
      if (event.reason !== undefined) text(event.reason, `${at}.reason`);
      blocked.add(node.chance);
      firstBlocked ??= { id: event.id, ms, chance: node.chance, reason: event.reason ?? null };
      continue;
    }
    if (role === 'trigger') {
      check(node.chance && !node.trigger && !blocked.has(node.chance), `${at} 触发缺少机会、机会已被阻止或嵌套触发`);
      node.trigger = event.id;
      used.add(node.chance);
      triggers++;
    }
    // Intern full causal paths without copying every prefix. No damage, ID, raw clock
    // or kill count in a behavior key. Compare semantic timing (phase), not jitter.
    const key = JSON.stringify([prev?.path ?? 0, role, event.kind, event.carrier, event.target, event.zone, event.phase]);
    if (!paths.has(key)) paths.set(key, paths.size + 1);
    node.path = paths.get(key);
    node.depth = (prev?.depth ?? 0) + 1;
    if (role !== 'impact' && role !== 'defeat') continue;
    const stage = parts.find(p => ms <= p.endMs);
    if (role === 'defeat') {
      text(event.entity, `${at}.entity`);
      check(!removed.has(event.entity), `${at} 重复结算同一生命，重新生成须换 entity`);
      removed.add(event.entity);
      if (stage) stage.defeats++;
      if (policy.windowMs && reached && readyMs !== null) clears.push(event);
      if (policy.windowMs && node.trigger) attributed.push(event);
    } else {
      impacts++;
      if (!signatures.has(node.path)) signatures.set(node.path, node);
      if (stage) {
        stage.impacts++;
        if (!stage.signatures.has(node.path)) stage.signatures.set(node.path, node);
      }
    }
    if (!node.trigger) continue;
    if (!strongest || node.depth > strongest.depth) strongest = node;
    if (paid.has(node.chance)) continue;
    paid.add(node.chance);
    firstPayoff ??= { ...witness(node), chance: node.chance, trigger: node.trigger,
      delayMs: ms - nodes.get(node.chance).event.ms };
    gap(ms);
    lastPayoffMs = ms;
  }
  gap(durationMs);
  const postPayoffEvents = firstPayoff ? chanceEvents.filter(chance => chance.ms > firstPayoff.ms) : null;
  const postPayoff = postPayoffEvents && {
    opportunities: postPayoffEvents.length,
    used: postPayoffEvents.filter(chance => used.has(chance.id)).length,
    paid: postPayoffEvents.filter(chance => paid.has(chance.id)).length,
    actionable: postPayoffEvents.filter(chance => chance.actionable).length,
    actionableUnused: postPayoffEvents.filter(chance => chance.actionable && !used.has(chance.id) && !blocked.has(chance.id)).length,
    first: postPayoffEvents[0] ?? null,
  };
  // A chance is the denominator, even if several triggers descend from it.
  const payoff = { readyMs, risk, chances: chances.length, used: used.size, triggers, paid: paid.size, firstPayoff, postPayoff, longestGap,
    actionable: 0, actionableUnused: 0, firstActionableUnused: null, blocked: blocked.size, firstBlocked,
    untriggered: chances.length - used.size - blocked.size, noImpact: used.size - paid.size, unused: null, ineffective: null };
  for (const id of chances) {
    const { ms, actionable } = nodes.get(id).event;
    if (actionable) payoff.actionable++;
    if (used.has(id)) {
      if (!paid.has(id)) payoff.ineffective ??= { id, ms };
    } else if (!blocked.has(id)) {
      payoff.unused ??= { id, ms };
      if (actionable) {
        payoff.actionableUnused++;
        payoff.firstActionableUnused ??= { id, ms };
      }
    }
  }
  const domination = policy.windowMs ? { afterReady: burst(clears, policy), attributed: burst(attributed, policy) } : null;
  const summary = { id, source: run.source, cohort: run.cohort, durationMs, complete, reached, anchorMs: run.anchorMs,
    reason: complete && reached ? undefined : run.reason,
    won: run.won ?? null, value: run.value ?? null, impacts, defeats: removed.size, behaviors: signatures.size,
    longestChain: strongest ? witness(strongest) : null, payoff, domination, evolution: evolution(parts) };
  return { run, signatures, summary };
}
