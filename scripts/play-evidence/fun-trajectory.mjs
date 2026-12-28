const count = n => Number.isSafeInteger(n) && n >= 0;
const name = value => typeof value === 'string' && value.trim().length > 0;
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const missing = reason => ({ status: 'uncovered', reason });
const conflict = reason => ({ status: 'incomparable', reason });
const inScope = (row, series) => (row.scope === undefined || row.scope === series.scope) &&
  (row.unit === undefined || row.unit === series.unit);

// Fetch one lookahead per stream. A missing tick on an existing row must never
// look like the end of the stream, even when there are no further checkpoints.
function nextTick(rows, i) {
  if (i === rows.length) return Infinity;
  const tick = rows[i]?.tick;
  return count(tick) ? tick : -1;
}

function lifeStatus(life, active, latest, entering) {
  if (!name(life?.id) || !count(life.generation)) return missing('缺少可靠的实体 ID 或生命代次');
  const { id, generation } = life;
  if (entering) {
    if (active.has(id) || latest.get(id) >= generation) return conflict('重复入场、旧代复用或上一代尚未退场');
    latest.set(id, generation);
    active.add(id);
  } else if (latest.get(id) !== generation || !active.delete(id)) {
    return conflict('退场对象或生命代次与当前在场记录不符');
  }
}

function totals() {
  return { entered: 0, exited: 0, born: 0, peak: 0, peakTick: null, firstFullTick: null };
}

function accumulate(flow, event) {
  if (event.kind === 'exit') flow.exited++;
  else {
    flow.entered++;
    if (event.born === undefined) flow.born = null;
    else if (event.born && flow.born !== null) flow.born++;
  }
}

function settle(flow, tick, stock, capacity) {
  flow.end = stock;
  flow.net = stock - flow.initial;
  if (flow.peakTick === null || stock > flow.peak) {
    flow.peak = stock;
    flow.peakTick = tick;
  }
  if (capacity !== null && stock >= capacity) flow.firstFullTick ??= tick;
}

function stockLedger(series, endTick) {
  const { initial, events, samples = [], capacities = [] } = series;
  if (!Array.isArray(initial) || !Array.isArray(events)) return missing('缺少初始生命或进出账本');
  if (!Array.isArray(samples) || !Array.isArray(capacities)) return conflict('存量采样或容量记录格式错误');
  const active = new Set(), latest = new Map();
  for (const life of initial) {
    const error = lifeStatus(life, active, latest, true);
    if (error) return error;
  }
  const report = { status: 'observed', scope: series.scope, unit: series.unit, initial: active.size, endTick,
    ...totals(), segments: [], samples: [], crossCheck: 'missing' };
  let i = 0, s = 0, c = 0, tick = 0, segment, capacity = null;
  for (;;) {
    while (nextTick(capacities, c) === tick) {
      const change = capacities[c++];
      if (!count(change.capacity) || !inScope(change, series)) return conflict('容量单位、范围或数值不符');
      capacity = change.capacity;
    }
    if (!segment || capacity !== segment.capacity) {
      if (segment) segment.toTick = tick - 1;
      segment = { fromTick: tick, toTick: endTick, capacity, initial: active.size, ...totals() };
      report.segments.push(segment);
    }
    // Process in the supplied settlement order. Read stock only after all
    // same-tick removals, revivals and entries, including those at tick zero.
    while (nextTick(events, i) === tick) {
      const event = events[i++];
      const entering = event.kind === 'enter';
      if (!inScope(event, series) || (!entering && event.kind !== 'exit') ||
        (event.born !== undefined && (!entering || typeof event.born !== 'boolean'))) return conflict('进出事件范围、单位、类型或出生标记不符');
      const error = lifeStatus(event.entityLife, active, latest, entering);
      if (error) return error;
      accumulate(report, event);
      accumulate(segment, event);
    }
    const stock = active.size;
    settle(report, tick, stock, capacity);
    settle(segment, tick, stock, capacity);
    if (nextTick(samples, s) === tick) {
      const sample = samples[s++];
      if (!inScope(sample, series) || (sample.frontier !== undefined && !Number.isFinite(sample.frontier))) return conflict('采样范围、单位或前沿位置不符');
      const checked = sample.stock !== undefined;
      if (checked && stock !== sample.stock) return conflict(`第 ${tick} 刻在场数与独立采样不符`);
      if (checked) report.crossCheck = tick === endTick ? 'matched' : 'partial';
      const { entered, exited, born, net } = report;
      const point = { tick, stock, checked, capacity, entered, exited, born, net };
      if (sample.frontier !== undefined) point.frontier = sample.frontier;
      report.samples.push(point);
    }
    const next = Math.min(nextTick(events, i), nextTick(samples, s), nextTick(capacities, c));
    if (next === Infinity) break;
    if (next <= tick || next > endTick) return conflict('进出账、采样或容量时刻倒序、重复采样或越界');
    tick = next;
  }
  return report;
}

function requestLedger(series, endTick) {
  if (series.requests === undefined) return missing('未记录请求与结算');
  if (!Array.isArray(series.requests)) return conflict('请求账本格式错误');
  const ids = new Set(), reasons = new Map();
  let requested = 0, realized = 0, pending = 0, unexplained = 0, last = 0;
  for (const row of series.requests) {
    if (!count(row?.tick) || row.tick < last || row.tick > endTick || !inScope(row, series) || !name(row.id) || ids.has(row.id)) {
      return conflict('请求重复、时间、单位或范围不符');
    }
    ids.add(row.id);
    last = row.tick;
    if (row.requested == null || row.realized == null || row.pending == null) return missing('缺少请求量、实际量或待结算量');
    const { blockedByReason = {} } = row;
    if (![row.requested, row.realized, row.pending].every(count) || !record(blockedByReason)) return conflict('请求量或阻止记录格式错误');
    let gap = row.requested - row.realized - row.pending;
    for (const [reason, value] of Object.entries(blockedByReason)) {
      if (!name(reason) || !count(value)) return conflict('阻止原因或数量不符');
      gap -= value;
      reasons.set(reason, (reasons.get(reason) ?? 0) + value);
    }
    if (gap < 0) return conflict('单次结算超过请求量');
    requested += row.requested;
    if (!count(requested)) return conflict('累计请求量超出精确范围');
    realized += row.realized;
    pending += row.pending;
    unexplained += gap;
  }
  const result = unexplained ? missing('存在未说明的请求差额') : { status: 'observed' };
  return { ...result, requested, realized, pending, blockedByReason: Object.fromEntries(reasons), unexplained };
}

function effectLedger(series, endTick) {
  if (series.effects === undefined) return missing('未记录独立作用');
  if (!Array.isArray(series.effects)) return conflict('作用记录格式错误');
  const records = [];
  let last = 0;
  for (const row of series.effects) {
    if (!count(row?.tick) || row.tick < last || row.tick > endTick || !name(row.kind) ||
      (row.scope !== undefined && row.scope !== series.scope) || (row.target !== undefined && !name(row.target)) ||
      (row.value !== undefined && !Number.isFinite(row.value)) || (row.unit !== undefined && !name(row.unit))) {
      return conflict('作用记录的时刻、范围、类型、对象或数值不符');
    }
    last = row.tick;
    const effect = { tick: row.tick, kind: row.kind };
    for (const key of ['target', 'value', 'unit']) if (row[key] !== undefined) effect[key] = row[key];
    records.push(effect);
  }
  return { status: 'observed', records };
}

function resourceLedger(row, scope, endTick) {
  if (!name(row?.unit) || !count(row.initial) || !Array.isArray(row.events) || !Array.isArray(row.samples) || !row.samples.length) {
    return missing('缺少资源单位、期初、流水或独立采样');
  }
  if (row.scope !== undefined && row.scope !== scope) return conflict('资源范围不符');
  const context = { scope, unit: row.unit };
  let i = 0, s = 0, stock = row.initial, last = -1, credited = 0, debited = 0;
  while (i < row.events.length || s < row.samples.length) {
    const tick = Math.min(nextTick(row.events, i), nextTick(row.samples, s));
    if (tick <= last || tick > endTick) return conflict('资源时刻倒序、重复采样或越界');
    last = tick;
    while (nextTick(row.events, i) === tick) {
      const event = row.events[i++];
      if (!inScope(event, context) || !Number.isSafeInteger(event.delta)) return conflict('资源范围、单位或增减量不符');
      stock += event.delta;
      if (event.delta > 0) credited += event.delta;
      else debited -= event.delta;
      if (!count(stock) || !count(credited) || !count(debited)) return conflict('资源不足或数值超出精确范围');
    }
    if (nextTick(row.samples, s) === tick) {
      const sample = row.samples[s++];
      if (!inScope(sample, context) || sample.stock !== stock) return conflict(`第 ${tick} 刻资源账与独立采样不符`);
    }
  }
  return { status: 'observed', initial: row.initial, credited, debited, net: stock - row.initial, end: stock,
    crossCheck: row.samples.at(-1).tick === endTick ? 'matched' : 'partial' };
}

/** Reconstruct one scope without interpolating observations between ledger ticks.
 * The top-level status covers stock. Other ledgers have independent coverage. */
export function analyzeStockFlow(series) {
  if (!name(series?.scope) || !name(series.unit)) return { ...missing('缺少范围或单位'), end: null };
  if (series.unit !== 'entityLife') return { ...conflict('存量单位须为 entityLife'), end: null };
  const endTick = series.endTick === undefined && Array.isArray(series.samples) ? series.samples.at(-1)?.tick : series.endTick;
  if (!count(endTick)) return { ...(endTick == null ? missing('缺少截止时刻') : conflict('截止时刻无效')), end: null };
  const result = stockLedger(series, endTick);
  if (result.status !== 'observed') result.end = null;
  result.requests = requestLedger(series, endTick);
  result.effects = effectLedger(series, endTick);
  if (series.resources !== undefined) {
    result.resources = Array.isArray(series.resources) ? series.resources.map(row => ({
      unit: name(row?.unit) ? row.unit : null, ...resourceLedger(row, series.scope, endTick),
    })) : [conflict('资源记录格式错误')];
  }
  return result;
}
