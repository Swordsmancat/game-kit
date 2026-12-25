// Development-only tap for a project's existing render loop. No ticker, scene traversal or game imports.
function box({ id, x, y, width, height }) {
  return { id, x, y, width, height };
}

function label(item) {
  const { generation, target, events, freezeOnPause } = item;
  if (!Number.isSafeInteger(generation) || generation < 0) throw new Error('Invalid label.generation');
  const sample = { ...box(item), generation, target, events: events.slice() };
  if (freezeOnPause !== undefined) sample.freezeOnPause = freezeOnPause;
  return sample;
}

function playback({ event, elapsedMs, paused, speed, reducedMotion, skipped }) {
  const cursor = { event, elapsedMs, paused, speed };
  if (reducedMotion !== undefined) cursor.reducedMotion = reducedMotion;
  if (skipped !== undefined) cursor.skipped = skipped.slice();
  return cursor;
}

/**
 * All calls take timestamps from ONE monotonic display clock, not the queue's elapsedMs.
 * Supply anchorMs only when the recording's timestamp() at originMs is known. Expected
 * events remain independent of visibility: use time(dueTimestamp) for their track ms.
 * Call layout at actual decisions, sample after projection, and stop in a finally block.
 */
export function createProjectionSampler({ viewport, originMs = 0, intervalMs = 0, maxFrames = 600,
  maxDecisions = 4096, anchorMs }) {
  for (const [key, value] of Object.entries({ originMs, intervalMs, anchorMs })) {
    if (key === 'anchorMs' && value === undefined) continue;
    if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid ${key}`);
  }
  for (const [key, value] of Object.entries({ maxFrames, maxDecisions })) {
    if (!Number.isSafeInteger(value) || value < 1) throw new Error(`Invalid ${key}`);
  }
  const { width, height } = viewport;
  if (![width, height].every(n => Number.isFinite(n) && n > 0)) throw new Error('Invalid viewport');
  const frames = [], layout = [], sampling = { intervalMs, skipped: 0 };
  const controller = new AbortController();
  const { signal } = controller;
  let lastMs = 0, result;

  function finish(interruption) {
    if (result) return result;
    controller.abort();
    result = { viewport: { width, height }, frames, layout, sampling, complete: !interruption };
    if (interruption) result.interruption = interruption;
    if (anchorMs !== undefined) result.anchorMs = anchorMs;
    return result;
  }

  // A hidden tab may stop rendering entirely. Do not rely on another render to notice it.
  const hidden = () => finish('visibility-changed');
  globalThis.document?.addEventListener('visibilitychange', hidden, { signal });
  globalThis.window?.addEventListener('pagehide', hidden, { signal });
  globalThis.window?.addEventListener('resize', () => finish('viewport-changed'), { signal });
  if (globalThis.document?.hidden) hidden();

  const time = timestamp => timestamp - originMs;
  function advance(timestamp) {
    if (result) return false;
    const ms = Number.isFinite(timestamp) ? time(timestamp) : NaN;
    if (!Number.isFinite(ms) || ms < lastMs) {
      finish('invalid-clock');
      return false;
    }
    lastMs = ms;
    return true;
  }

  return {
    time,
    layout(timestamp, decision) {
      if (!advance(timestamp)) return;
      const { event, kind, reason, label, generation } = decision;
      if (kind === 'refused') layout.push({ ms: lastMs, event, kind, reason });
      else if (kind === 'merged') layout.push({ ms: lastMs, event, kind, label, generation });
      else {
        finish('invalid-layout');
        throw new Error('Invalid layout.kind');
      }
      if (layout.length === maxDecisions) finish('decision-limit');
    },
    sample(timestamp, read) {
      if (!advance(timestamp)) return;
      const ms = lastMs, previous = frames.at(-1);
      if (previous && (ms === previous.ms || ms - previous.ms < intervalMs)) {
        sampling.skipped++;
        return;
      }
      try {
        const { targets, labels, blockers = [], cursor } = read();
        frames.push({ ms, cursor: playback(cursor), targets: targets.map(({ id, x, y }) => ({ id, x, y })),
          labels: labels.map(label), blockers: blockers.map(box) });
      } catch (error) {
        finish('projection-error');
        throw error;
      }
      if (frames.length === maxFrames) finish('frame-limit');
    },
    stop({ complete = false } = {}) {
      return finish(complete === true && frames.length ? undefined : frames.length ? 'stopped' : 'no-frames');
    },
  };
}
