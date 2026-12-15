/**
 * Pure 2D stagger & highlight layout solvers for overhead unit banners, nameplates, or map pins.
 * Zero PixiJS/DOM dependencies.
 */

export interface StaggerAnchor {
  /** Stable deterministic ordering key (keeps stagger priority independent of frame-to-frame motion). */
  readonly key: number;
  /** Horizontal centre of the anchor in art pixels. */
  readonly x: number;
  /** Top edge of the subject being labelled (feet/head clearance is applied above this). */
  readonly topY: number;
}

export interface StaggerSlot {
  readonly left: number;
  readonly top: number;
  readonly preferredTop: number;
  readonly footY: number;
}

export interface StaggerLayoutOptions {
  readonly boxWidth: number;
  readonly boxHeight: number;
  readonly gap?: number;
  readonly poleStub?: number;
  readonly footClearance?: number;
  /** Extra horizontal separation needed before two previously staggered boxes unstack (prevents flicker). */
  readonly hysteresis?: number;
}

export interface BannerStaggerSolver {
  place(anchors: readonly StaggerAnchor[], topLimit: number): ReadonlyMap<number, StaggerSlot>;
}

/**
 * Resolves vertical stacking of overhead boxes sharing horizontal columns with hysteresis anti-jitter.
 * Blocked boxes stack upward; if crossing `topLimit`, they fall back downward below the blocker.
 */
export function createBannerStagger(options: StaggerLayoutOptions): BannerStaggerSolver {
  const boxW = options.boxWidth;
  const boxH = options.boxHeight;
  const gap = options.gap ?? 1;
  const step = boxH + gap;
  const poleStub = options.poleStub ?? 6;
  const footClearance = options.footClearance ?? 2;
  const hysteresis = options.hysteresis ?? 4;

  let stackedPairs = new Set<string>();
  const pairKey = (a: number, b: number): string => (a < b ? `${a}:${b}` : `${b}:${a}`);

  return {
    place(anchors, topLimit): ReadonlyMap<number, StaggerSlot> {
      const order = [...anchors].sort((a, b) => a.key - b.key);
      const placed: StaggerSlot[] = [];
      const placedKeys: number[] = [];
      const out = new Map<number, StaggerSlot>();
      const nextPairs = new Set<string>();
      const limit = Math.round(topLimit);

      for (const a of order) {
        const left = Math.round(a.x) - boxW / 2;
        const footY = Math.round(a.topY) - footClearance;
        const preferredTop = Math.max(limit, footY - poleStub - boxH);

        const blockerAt = (top: number): number => {
          for (let i = 0; i < placed.length; i++) {
            const p = placed[i]!;
            const pair = pairKey(placedKeys[i]!, a.key);
            const margin = stackedPairs.has(pair) ? hysteresis : 0;
            if (left - margin >= p.left + boxW || p.left - margin >= left + boxW) continue;
            if (top >= p.top + boxH + gap || p.top >= top + boxH + gap) continue;
            return i;
          }
          return -1;
        };

        let top = preferredTop;
        let hit = blockerAt(top);
        while (hit >= 0 && top >= limit) {
          nextPairs.add(pairKey(placedKeys[hit]!, a.key));
          top = placed[hit]!.top - step;
          hit = blockerAt(top);
        }
        if (top < limit) {
          top = preferredTop;
          hit = blockerAt(top);
          while (hit >= 0) {
            nextPairs.add(pairKey(placedKeys[hit]!, a.key));
            top = placed[hit]!.top + step;
            hit = blockerAt(top);
          }
        }

        const slot: StaggerSlot = { left, top, preferredTop, footY };
        placed.push(slot);
        placedKeys.push(a.key);
        out.set(a.key, slot);
      }

      stackedPairs = nextPairs;
      return out;
    },
  };
}

export interface HighlightTracker {
  start(key: number, now: number, durationMs: number): void;
  progress(key: number, now: number): number | null;
  any(now: number): boolean;
  clear(): void;
}

/** Tracks timed highlight flashes (0..1 progress) per entity key with zero per-frame allocation when idle. */
export function createHighlightTracker(): HighlightTracker {
  const running = new Map<number, { readonly startedAt: number; readonly durationMs: number }>();
  return {
    start(key, now, durationMs) {
      if (durationMs <= 0) {
        running.delete(key);
        return;
      }
      running.set(key, { startedAt: now, durationMs });
    },
    progress(key, now) {
      const h = running.get(key);
      if (!h) return null;
      const p = (now - h.startedAt) / h.durationMs;
      if (p >= 1) {
        running.delete(key);
        return null;
      }
      return Math.max(0, p);
    },
    any(now) {
      for (const [key, h] of running) {
        if (now - h.startedAt < h.durationMs) return true;
        running.delete(key);
      }
      return false;
    },
    clear() {
      running.clear();
    },
  };
}
