// Presentation only. Call once per rule step with resolved travel in sprite pixels.
export function walkPhase(phase, travelPx, stridePx, teleported = false) {
  if (!(stridePx > 0) || !Number.isFinite(stridePx)) return null;
  if (!Number.isFinite(travelPx) || travelPx < 0) throw new RangeError('Expected nonnegative travelPx');
  return teleported ? phase : (phase + travelPx / stridePx) % 1;
}

// A whiff follows the same clock. A cancelled swing yields no swing frame.
// Hit effects are dispatched separately by the game's actual hit event.
export function swingTime(move, elapsedMs, durationMs, contactMs, cancelled = false) {
  if (cancelled) return null;
  const contact = move.events?.find(event => event.name === 'contact');
  if (!contact || contactMs == null) return null;
  if (!(contactMs >= 0 && contactMs < durationMs) || (contactMs === 0) !== (contact.timeMs === 0)) {
    throw new RangeError('Cannot align these contact times');
  }
  const time = Math.max(0, Math.min(elapsedMs, durationMs));
  return time < contactMs ? time / contactMs * contact.timeMs
    : contact.timeMs + (time - contactMs) / (durationMs - contactMs) * (move.durationMs - contact.timeMs);
}

export function frameAt(move, ms) {
  if (ms == null) return null;
  const time = move.loop ? Math.max(0, ms) % move.durationMs : Math.max(0, ms);
  let lo = 0, hi = move.frames.length;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1;
    if (move.frames[mid].startMs > time) hi = mid;
    else lo = mid;
  }
  return lo;
}
