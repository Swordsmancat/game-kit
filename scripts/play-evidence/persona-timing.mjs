// Observation only: never pause the game or send a rule value to the controller.
// A replay step is an action index, not a clock. Only the selected game field can
// establish how much simulation time passed during a model request.
export function clockObserver(page, clock) {
  if (!clock) return () => null;
  return () => page.evaluate(async ({ time, resource }) => {
    const bridge = window.__GAME_KIT_DEV__;
    if (!bridge?.dispatch || !bridge.replayProgress) return null;
    const generation = bridge.replayProgress().generation;
    const response = await bridge.dispatch({ command: 'query.state', fields: [time, resource] });
    const data = response.data;
    if (!response.ok || !Number.isFinite(data?.[time]) || data[time] < 0 || !Number.isFinite(data[resource]) ||
        generation !== bridge.replayProgress().generation) return null;
    return { generation, gameMs: data[time], resource: data[resource] };
  }, clock);
}

const sum = (list, value) => list.reduce((n, row) => n + value(row), 0);
function stats(values) {
  const n = values.length;
  values.sort((a, b) => a - b);
  return { n, medianMs: n ? (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2 : null,
    p90Ms: n ? values[Math.ceil(0.9 * n) - 1] : null };
}

function metering(records) {
  const result = { requests: records.length };
  for (const field of ['inputTokens', 'outputTokens', 'costUsd']) {
    const supplied = records.filter(r => r?.usage?.[field] != null);
    result[`${field}Reported`] = supplied.length;
    result[field] = supplied.length ? sum(supplied, r => r.usage[field]) : null;
  }
  return result;
}

export function summarizeTimings(report) {
  const { runs, fork, protocol, adjudications = [] } = report;
  const intervals = [], calls = [], reviewers = [];
  let start = Infinity, end = -Infinity;
  const clocks = runs.map(run => {
    const { decisions, samples, startedAt, finishedAt } = run;
    if (startedAt && finishedAt) {
      start = Math.min(start, Date.parse(startedAt));
      end = Math.max(end, Date.parse(finishedAt));
    }
    for (let i = 1; i < decisions.length; i++) {
      const d = decisions[i], prev = decisions[i - 1];
      if (d.stepIndex === prev.stepIndex + 1) intervals.push(d.elapsedMs - prev.elapsedMs);
    }
    if (run.reviewRuntime) reviewers.push({ usage: run.reviewUsage });
    let observed = 0, gameMs = 0, resourceChange = 0, crossings = 0;
    const first = fork?.starts.find(s => s.id === 'first-affordable')?.startMs;
    for (const sample of samples ?? []) {
      calls.push(sample);
      if (sample.finalFrame) continue;
      const { before: a, after: b } = sample;
      if (!a || !b || a.generation !== b.generation || b.gameMs < a.gameMs) continue;
      observed++;
      gameMs += b.gameMs - a.gameMs;
      resourceChange += b.resource - a.resource;
      if (a.gameMs < first && b.gameMs >= first) crossings++;
    }
    return { personaId: run.personaId, durationMs: run.durationMs, waitsMs: run.waitsMs,
      controllerMs: samples ? sum(samples, s => s.finalFrame ? 0 : s.controllerMs) : null,
      finalFrameMs: samples?.find(s => s.finalFrame)?.controllerMs ?? null,
      requests: samples?.filter(s => !s.finalFrame).length ?? null, observed,
      gameMs: observed ? gameMs : null, resourceChange: observed ? resourceChange : null,
      crossedReference: observed && first != null ? crossings : null };
  });
  const audits = adjudications.filter(r => r.kind !== 'unknown');
  const errors = audits.filter(r => r.kind !== 'correct');
  return { clocks, clock: protocol?.clock, captureSpanMs: Number.isFinite(end - start) ? end - start : null,
    inputGap: stats(intervals), response: stats(calls.filter(c => !c.finalFrame).map(c => c.controllerMs)),
    usage: { play: metering(calls), review: metering(reviewers), analysis: metering(report.analysisRuntime ? [{ usage: report.analysisUsage }] : []) },
    failures: runs.filter(r => r.captureError || r.stopReason === 'interrupted').length,
    quality: { actions: sum(runs, r => r.actions), judged: audits.length, unknown: adjudications.length - audits.length,
      misread: errors.filter(r => r.kind === 'misread').length, misclick: errors.filter(r => r.kind === 'misclick').length,
      errorRate: audits.length ? errors.length / audits.length : null },
    ruleReference: fork ? { stepMs: fork.stepMs, budgetMs: fork.budgetMs, resource: fork.resource,
      firstAffordableMs: fork.starts.find(s => s.id === 'first-affordable')?.startMs ?? null } : null };
}

