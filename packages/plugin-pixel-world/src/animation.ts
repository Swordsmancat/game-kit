/** Seconds are clip-local. A hold delays the transition out of this pose. */
export interface PoseKey<T> {
  readonly at: number;
  readonly pose: T;
  readonly hold?: number;
  readonly interpolation?: 'linear' | 'smooth' | 'step';
}

export interface PoseTrackOptions {
  readonly loop?: boolean;
  /** Quantize transitions only. Off-grid keys and their holds still land on time. */
  readonly fps?: number;
}

export interface PoseSample<T> {
  index: number;
  from: T;
  to: T;
  alpha: number;
}

/**
 * Keys start at zero. The final key's hold extends the clip. For a seamless
 * loop end on a copy of the opening pose, or hold a distinct last drawing.
 * Pose data is borrowed. Supply a previous result as `out` to sample in place.
 */
export function createPoseTrack<T>(keys: readonly PoseKey<T>[], options: PoseTrackOptions = {}) {
  const { fps, loop = false } = options;
  if (fps !== undefined && !(Number.isFinite(fps) && fps > 0)) {
    throw new RangeError('Pose fps must be finite and positive');
  }
  if (keys[0]?.at !== 0) throw new RangeError('A pose track needs a key at zero');
  for (let i = 0; i < keys.length; i++) {
    const { at, hold = 0 } = keys[i]!;
    const next = keys[i + 1];
    if (!Number.isFinite(at + hold) || hold < 0 || (next && (next.at <= at || at + hold > next.at + Number.EPSILON * next.at))) {
      throw new RangeError('Pose keys must increase, with finite non-overlapping holds');
    }
  }
  const last = keys[keys.length - 1]!;
  const duration = last.at + (last.hold ?? 0);
  if (loop && duration === 0) throw new RangeError('A looping pose track needs a positive duration');

  function sample(timeSeconds: number, out?: PoseSample<T>): PoseSample<T> {
    if (!Number.isFinite(timeSeconds)) throw new RangeError('Pose time must be finite');
    // Restore decimal boundaries lost to subtraction, e.g. 1.2 % 1 just below .2.
    const epsilon = Number.EPSILON * Math.max(duration, loop ? Math.abs(timeSeconds) : 0) * 2;
    let time = Math.max(0, Math.min(duration, timeSeconds));
    if (loop) {
      time = timeSeconds % duration;
      if (time < 0) time += duration;
      if (duration - time <= epsilon) time = 0;
    }
    let low = 0;
    let high = keys.length;
    while (high - low > 1) {
      const mid = (low + high) >>> 1;
      if (keys[mid]!.at <= time + epsilon) low = mid;
      else high = mid;
    }
    const key = keys[low]!;
    const next = keys[high];
    const start = key.at + (key.hold ?? 0);
    let alpha = 0;
    if (next && key.interpolation !== 'step' && time > start) {
      const elapsed = time - start;
      const sampled = fps === undefined ? elapsed : Math.floor((elapsed + epsilon) * fps) / fps;
      alpha = Math.min(1, sampled / (next.at - start));
      if (key.interpolation === 'smooth') alpha *= alpha * (3 - 2 * alpha);
    }
    const to = next ? next.pose : key.pose;
    if (!out) return { index: low, from: key.pose, to, alpha };
    out.index = low;
    out.from = key.pose;
    out.to = to;
    out.alpha = alpha;
    return out;
  }

  return { duration, sample };
}
