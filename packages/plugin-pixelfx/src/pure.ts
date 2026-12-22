/**
 * Pure, zero-DOM / zero-PixiJS / deterministic layer for `@game-kit/plugin-pixelfx`.
 *
 * Includes:
 * - Upstream MIT `pixelfx` pure core (`createFrame`, `createFx`, `composite`, `PAL`, `actTiming`).
 * - Dual-plane RGBA extractors (`extractColorRgba`, `extractLightRgba`) so `frame.color` and
 *   `frame.light` stay cleanly separated for HD-Pixel multiply lighting + additive bloom.
 * - `visual-bible.json` palette ramp extraction for zero-stitching color unification.
 * - Deterministic `actTiming` hit dispatcher for syncing combat windows and `@game-kit/plugin-feel`.
 */
import {
  PAL,
  RAMP,
  actTiming,
  clearFrame,
  composite,
  createFrame,
  createFx,
  fit,
  hex,
  luma,
  resolveOptions,
  rgb,
  toHex,
} from '../vendor/src/core/index.js';
import type {
  PixelfxActHit,
  PixelfxActTiming,
  PixelfxColorRamp,
  PixelfxFrame,
  PixelfxModule,
  PixelfxPlayOptions,
  VisualBibleLike,
} from './types';

export {
  PAL,
  RAMP,
  actTiming,
  clearFrame,
  composite,
  createFrame,
  createFx,
  fit,
  hex,
  luma,
  resolveOptions,
  rgb,
  toHex,
};

export * from './catalog';
export type * from './types';

/**
 * Extracts `frame.color` (`Uint32Array`, ABGR little-endian) into a straight RGBA byte buffer
 * WITHOUT baking `frame.light` in — ideal for rendering the diffuse pixel sprite under scene lighting.
 */
export function extractColorRgba(
  frame: PixelfxFrame,
  out: Uint8ClampedArray = new Uint8ClampedArray(frame.w * frame.h * 4),
): Uint8ClampedArray {
  const n = frame.w * frame.h;
  const C = frame.color;
  for (let i = 0; i < n; i += 1) {
    const c = C[i] ?? 0;
    const j = i * 4;
    out[j] = c & 255;
    out[j + 1] = (c >>> 8) & 255;
    out[j + 2] = (c >>> 16) & 255;
    out[j + 3] = c >>> 24;
  }
  return out;
}

/**
 * Extracts `frame.light` (`Uint32Array`, 0x00BBGGRR) into an additive RGBA byte buffer
 * suitable for mounting directly onto `PixelStage` `emissiveOverlay` (`glowRoot` / `bloomRoot`)
 * or any `blendMode = 'add'` sprite.
 */
export function extractLightRgba(
  frame: PixelfxFrame,
  out: Uint8ClampedArray = new Uint8ClampedArray(frame.w * frame.h * 4),
  lightK = 1,
): Uint8ClampedArray {
  const n = frame.w * frame.h;
  const L = frame.light;
  const k = Math.max(0, lightK);
  for (let i = 0; i < n; i += 1) {
    const l = (L[i] ?? 0) & 0xffffff;
    const j = i * 4;
    if (l === 0 || k === 0) {
      out[j] = 0;
      out[j + 1] = 0;
      out[j + 2] = 0;
      out[j + 3] = 0;
      continue;
    }
    const r = Math.min(255, Math.round((l & 255) * k));
    const g = Math.min(255, Math.round(((l >>> 8) & 255) * k));
    const b = Math.min(255, Math.round(((l >>> 16) & 255) * k));
    const a = Math.max(r, g, b);
    if (a <= 0) {
      out[j] = 0;
      out[j + 1] = 0;
      out[j + 2] = 0;
      out[j + 3] = 0;
    } else {
      // Un-premultiply color by alpha so standard alpha blending & additive bloom preserve full hue.
      out[j] = Math.min(255, Math.round((r * 255) / a));
      out[j + 1] = Math.min(255, Math.round((g * 255) / a));
      out[j + 2] = Math.min(255, Math.round((b * 255) / a));
      out[j + 3] = a;
    }
  }
  return out;
}

/** Returns true if an RGBA buffer contains at least one pixel with alpha > 0. */
export function hasVisiblePixels(rgba: Uint8ClampedArray | Uint8Array): boolean {
  for (let i = 3; i < rgba.length; i += 4) {
    if ((rgba[i] ?? 0) > 0) return true;
  }
  return false;
}

function hexLuminance(h: string): number {
  const c = hex(h);
  const r = c & 255;
  const g = (c >>> 8) & 255;
  const b = (c >>> 16) & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function darkenHex(h: string, factor: number): string {
  const c = hex(h);
  const r = Math.max(0, Math.min(255, Math.round((c & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((c >>> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(((c >>> 16) & 255) * factor)));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function brightenTowardWhite(h: string, mix: number): string {
  const c = hex(h);
  const r = Math.round((c & 255) * (1 - mix) + 255 * mix);
  const g = Math.round(((c >>> 8) & 255) * (1 - mix) + 255 * mix);
  const b = Math.round(((c >>> 16) & 255) * (1 - mix) + 255 * mix);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export interface ExtractVisualBibleRampOptions {
  /** Exact token key in `palette_tokens` (e.g. `'accent_amber'`, `'fx_teal'`) or semantic role (`'accent'`, `'fx'`, `'alert'`). */
  readonly tokenOrRole?: string;
  /** Target step count for the returned dark-to-bright ramp (default: 5). */
  readonly steps?: number;
  /** Include a near-white hot core step at the top of the ramp (default: true). */
  readonly includeHotCore?: boolean;
}

/**
 * Extracts a dark-to-bright hex ramp from a `visual-bible.json` object for passing directly
 * into `pixelfx` `options.palette` (which automatically resamples via `fit()`).
 */
export function extractVisualBibleRamp(
  bible: VisualBibleLike,
  options: ExtractVisualBibleRampOptions = {},
): readonly string[] | null {
  const tokens = bible.palette_tokens;
  if (!tokens) return null;

  const target = options.tokenOrRole?.trim();
  const collected: string[] = [];

  if (target && tokens[target]?.hex?.length) {
    collected.push(...tokens[target]!.hex);
  } else if (target) {
    for (const token of Object.values(tokens)) {
      if (token.role === target && token.hex.length > 0) {
        collected.push(...token.hex);
      }
    }
  } else {
    // Default to accent / fx tokens from 60-30-10 accent layer, falling back to role === 'accent' | 'fx'.
    const preferredKeys = bible.layers_60_30_10?.accent_alert_10 ?? [];
    for (const key of preferredKeys) {
      const tok = tokens[key];
      if (tok?.hex?.length) {
        collected.push(...tok.hex);
        break;
      }
    }
    if (collected.length === 0) {
      for (const tok of Object.values(tokens)) {
        if ((tok.role === 'accent' || tok.role === 'fx') && tok.hex.length > 0) {
          collected.push(...tok.hex);
          break;
        }
      }
    }
  }

  const unique = Array.from(new Set(collected.map((s) => s.trim()).filter(Boolean)));
  if (unique.length === 0) return null;

  unique.sort((a, b) => hexLuminance(a) - hexLuminance(b));

  // Ensure a dark shadow anchor at the bottom and optional hot core at the top so 1x VFX reads sharply.
  const baseDark = unique[0]!;
  const baseBright = unique[unique.length - 1]!;
  const expanded = [...unique];
  if (hexLuminance(baseDark) > 55) {
    expanded.unshift(darkenHex(baseDark, 0.42));
  }
  if (options.includeHotCore !== false && hexLuminance(baseBright) < 238) {
    expanded.push(brightenTowardWhite(baseBright, 0.72));
  }

  const targetSteps = Math.max(2, options.steps ?? 5);
  return fit(expanded, targetSteps).map(toHex);
}

/** Merges a `visual-bible.json` ramp into `PixelfxPlayOptions` unless caller already passed an explicit `palette`. */
export function applyVisualBiblePalette(
  options: PixelfxPlayOptions,
  bible: VisualBibleLike | null | undefined,
  rampOptions?: ExtractVisualBibleRampOptions,
): PixelfxPlayOptions {
  if (!bible || options.palette) return options;
  const palette = extractVisualBibleRamp(bible, rampOptions);
  if (!palette) return options;
  return { ...options, palette };
}

/**
 * Extracts normalized, typed `actTiming` metadata (`windup`, `recovery`, `hits[]`) from an
 * effect module so `src/core/` combat logic and `@game-kit/plugin-feel` stay frame-synced.
 */
export function extractActTiming(mod: PixelfxModule): PixelfxActTiming | null {
  if (!mod.act) return null;
  const raw = actTiming(mod);
  if (!raw) return null;
  const hits: PixelfxActHit[] = (raw.hits ?? []).map((h, index) => ({
    t: Number(h.t ?? 0),
    freeze: Number(h.freeze ?? 0),
    index,
  }));
  return {
    windup: Number(raw.windup ?? 0),
    recovery: Number(raw.recovery ?? 0),
    hits,
    duration: Number(mod.meta?.duration ?? 1),
  };
}

export interface ActHitDispatcher {
  /** Advances to `elapsedSec` and returns all newly crossed hit moments in order. */
  advanceTo(elapsedSec: number): readonly PixelfxActHit[];
  reset(): void;
}

/**
 * Deterministic hit-moment tracker for `actTiming.hits`.
 * Safe in both `src/core/` simulation and presentation layers (zero wall-clock / zero DOM).
 */
export function createActHitDispatcher(
  timing: PixelfxActTiming | null | undefined,
): ActHitDispatcher {
  const sortedHits = timing ? [...timing.hits].sort((a, b) => a.t - b.t) : [];
  let cursor = 0;

  return {
    advanceTo(elapsedSec) {
      if (cursor >= sortedHits.length) return [];
      const fired: PixelfxActHit[] = [];
      while (cursor < sortedHits.length && sortedHits[cursor]!.t <= elapsedSec + 1e-6) {
        fired.push(sortedHits[cursor]!);
        cursor += 1;
      }
      return fired;
    },
    reset() {
      cursor = 0;
    },
  };
}

export function normalizeColorRamp(ramp: PixelfxColorRamp, steps: number): readonly string[] {
  return fit(ramp, Math.max(2, steps)).map(toHex);
}
