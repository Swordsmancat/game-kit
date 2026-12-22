/**
 * Pure, zero-DOM / zero-PixiJS Oklab palette ramp, light-mix ramp, 3D-packed 2D LUT builder,
 * and ordered environment-spread math for `@game-kit/plugin-pixel-stage/pure`.
 *
 * Adapted from `xikhar/pixelcore` (`gfx/palette.js`, `gfx/passes/lut.js`, MIT License)
 * and Björn Ottosson's Oklab colour space (public domain / MIT).
 */

export const DEFAULT_PALETTE_LUT_SIZE = 32;
export const MAX_DITHER_DIST = 0.25;
export const DITHER_CHROMA_WEIGHT = 4;
export const DITHER_DEAD_ZONE = 0.08;
export const SPREAD_LEVELS = 64;

export type LinearRgb = readonly [number, number, number];
export type OklabColor = readonly [number, number, number];

export interface ColorGradeOptions {
  readonly exposure?: number;
  readonly tint?: LinearRgb;
  readonly shoulder?: number;
  readonly contrast?: number;
  readonly saturation?: number;
}

export interface LitRampOptions {
  readonly fill?: LinearRgb;
  readonly steps?: number;
  readonly levels?: number;
  readonly from?: number;
  readonly to?: number;
  readonly litClamp?: number;
  readonly fog?: LinearRgb;
  readonly fogAmount?: number;
  readonly grade?: ColorGradeOptions;
}

export interface BuildPaletteSpec {
  readonly ramps?: readonly (readonly number[])[];
  readonly colors?: readonly number[];
  readonly max?: number;
}

export interface PaletteLutOptions {
  /** LUT cube resolution per channel (`32` = 1024x32 2D strip / 128 KB; `64` = 4096x64 / 1 MB). Default: `32`. */
  readonly size?: number;
  readonly maxDitherDist?: number;
  readonly chromaWeight?: number;
  readonly deadZone?: number;
}

export interface PackedPaletteLut {
  /** Cube edge length N (`32` or `64`). */
  readonly size: number;
  /** 2D strip width (`N * N`), indexed as `x = b * N + r`, `y = g`. */
  readonly stripWidth: number;
  /** 2D strip height (`N`). */
  readonly stripHeight: number;
  /** RGBA8 bytes (`N * N * N * 4`): `R = nearestIdx`, `G = partnerIdx`, `B = round(t * 510)`, `A = 255`. */
  readonly data: Uint8Array;
  /** 256 x 1 RGBA8 palette lookup texture (`256 * 4` bytes, exact sRGB bytes). */
  readonly paletteRgba: Uint8Array;
  readonly count: number;
}

const SPREAD_BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;
const SPREAD_B2 = [0, 2, 3, 1] as const;

function srgbByteToLinear(byte: number): number {
  const v = byte / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function linearToSrgbUnit(v: number): number {
  const c = Math.max(0, Math.min(1, v));
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

function linearToOklab(r: number, g: number, b: number): [number, number, number] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function parseColorHex(value: number | string): number {
  if (typeof value === 'number') return value & 0xffffff;
  const clean = value.trim().replace(/^#/, '');
  return parseInt(clean, 16) & 0xffffff;
}

export function hexToLinear(hex: number | string): LinearRgb {
  const c = parseColorHex(hex);
  return [srgbByteToLinear((c >> 16) & 255), srgbByteToLinear((c >> 8) & 255), srgbByteToLinear(c & 255)];
}

export function hexToOklab(hex: number | string): OklabColor {
  const [r, g, b] = hexToLinear(hex);
  return linearToOklab(r, g, b);
}

export function oklabToHex(L: number, A: number, B: number): number {
  const l_ = L + 0.3963377774 * A + 0.2158037573 * B;
  const m_ = L - 0.1055613458 * A - 0.0638541728 * B;
  const s_ = L - 0.0894841775 * A - 1.291485548 * B;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const b = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  const rb = Math.max(0, Math.min(255, Math.round(linearToSrgbUnit(r) * 255)));
  const gb = Math.max(0, Math.min(255, Math.round(linearToSrgbUnit(g) * 255)));
  const bb = Math.max(0, Math.min(255, Math.round(linearToSrgbUnit(b) * 255)));
  return (rb << 16) | (gb << 8) | bb;
}

/** Builds a hue-shifted material colour ramp by interpolating `anchors` evenly in Oklab. */
export function rampFrom(anchors: readonly (number | string)[], steps: number): number[] {
  if (anchors.length === 0) throw new Error('[paletteLut] rampFrom requires at least 1 anchor colour.');
  const n = Math.max(2, Math.round(steps));
  if (anchors.length === 1) return Array.from({ length: n }, () => parseColorHex(anchors[0]!));
  const labs = anchors.map((c) => hexToOklab(c));
  const out: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const pos = (i / (n - 1)) * (labs.length - 1);
    const k = Math.min(labs.length - 2, Math.floor(pos));
    const u = pos - k;
    const a = labs[k]!;
    const b = labs[k + 1]!;
    out.push(oklabToHex(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u));
  }
  return out;
}

/** CPU twin of linear-to-sRGB grading (exposure -> soft shoulder -> sRGB -> contrast -> saturation). */
export function gradeColor(rgb: LinearRgb, grade: ColorGradeOptions = {}): number {
  const ex = grade.exposure ?? 1;
  const tn = grade.tint ?? [1, 1, 1];
  const sh = grade.shoulder ?? 0.6;
  const ct = grade.contrast ?? 1;
  const sa = grade.saturation ?? 1;
  const s: [number, number, number] = [0, 0, 0];
  for (let k = 0; k < 3; k += 1) {
    let c = Math.max(0, rgb[k]! * ex * tn[k]!);
    if (sh < 0.999 && c > sh) c = sh + (1 - sh) * (1 - Math.exp(-(c - sh) / (1 - sh)));
    c = Math.min(1, c);
    s[k] = (linearToSrgbUnit(c) - 0.5) * ct + 0.5;
  }
  const y = 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
  const rb = Math.max(0, Math.min(255, Math.round((y + (s[0] - y) * sa) * 255)));
  const gb = Math.max(0, Math.min(255, Math.round((y + (s[1] - y) * sa) * 255)));
  const bb = Math.max(0, Math.min(255, Math.round((y + (s[2] - y) * sa) * 255)));
  return (rb << 16) | (gb << 8) | bb;
}

/**
 * Generates the intermediate palette ramp a material takes under a specific coloured light
 * (e.g. warm amber torch on cool stone), preventing grey/khaki snap rings when palette snapping is enabled.
 */
export function litRamp(
  ramp: readonly (number | string)[],
  light: LinearRgb,
  options: LitRampOptions = {},
): number[] {
  if (ramp.length === 0) return [];
  const fill = options.fill ?? [0.1, 0.1, 0.1];
  const steps = Math.max(2, options.steps ?? 6);
  const levels = Math.max(2, options.levels ?? 12);
  const cap = options.litClamp ?? 0.7;
  const n = ramp.length;
  const i0 = Math.round((options.from ?? 0.15) * (n - 1));
  const i1 = Math.round((options.to ?? 0.85) * (n - 1));

  const pts: Array<[number, number]> = [];
  for (let i = Math.min(i0, i1); i <= Math.max(i0, i1); i += 1) {
    const a = hexToLinear(ramp[i]!);
    for (let j = 0; j < levels; j += 1) {
      const u = j / (levels - 1);
      const c: [number, number, number] = [
        a[0] * (fill[0] + light[0] * u),
        a[1] * (fill[1] + light[1] * u),
        a[2] * (fill[2] + light[2] * u),
      ];
      const m = Math.max(c[0], c[1], c[2]);
      if (m > cap && m > 0) {
        const s = cap / m;
        c[0] *= s;
        c[1] *= s;
        c[2] *= s;
      }
      if (options.fog && options.fogAmount) {
        const f = options.fogAmount;
        c[0] += (options.fog[0] - c[0]) * f;
        c[1] += (options.fog[1] - c[1]) * f;
        c[2] += (options.fog[2] - c[2]) * f;
      }
      const hex = gradeColor(c, options.grade);
      pts.push([hexToOklab(hex)[0], hex]);
    }
  }
  if (pts.length === 0) return [];
  pts.sort((p, q) => p[0] - q[0]);
  const lo = pts[0]![0];
  const hi = pts[pts.length - 1]![0];
  const out: number[] = [];

  for (let s = 0; s < steps; s += 1) {
    const a = lo + ((hi - lo) * s) / steps;
    const b = lo + ((hi - lo) * (s + 1)) / steps;
    let L = 0;
    let A = 0;
    let B = 0;
    let count = 0;
    for (const [l, hex] of pts) {
      if (l < a || (s < steps - 1 ? l >= b : l > hi)) continue;
      const q = hexToOklab(hex);
      L += q[0];
      A += q[1];
      B += q[2];
      count += 1;
    }
    if (count > 0) {
      const h = oklabToHex(L / count, A / count, B / count);
      if (out[out.length - 1] !== h) out.push(h);
    }
  }
  return out;
}

/** Generates `litRamp` for every material ramp x light colour combination. */
export function mixRamps(
  ramps: readonly (readonly (number | string)[])[],
  lights: readonly LinearRgb[],
  options: LitRampOptions = {},
): number[][] {
  const out: number[][] = [];
  for (const r of ramps) {
    for (const l of lights) out.push(litRamp(r, l, options));
  }
  return out;
}

/** Deduplicates material ramps and standalone colours into a <= 256 colour master palette. */
export function buildPalette(spec: BuildPaletteSpec): number[] {
  const max = Math.min(256, Math.max(1, spec.max ?? 256));
  const seen = new Set<number>();
  const out: number[] = [];
  const push = (c: number) => {
    const clean = c & 0xffffff;
    if (seen.has(clean) || out.length >= max) return;
    seen.add(clean);
    out.push(clean);
  };
  for (const r of spec.ramps ?? []) {
    for (const c of r) push(c);
  }
  for (const c of spec.colors ?? []) push(c);
  return out;
}

/** Extracts a deduplicated 0xRRGGBB palette array directly from a `visual-bible.json` object. */
export function extractVisualBibleColors(bible: {
  readonly palette_tokens?: Readonly<Record<string, { readonly hex?: readonly string[] }>>;
}): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const tok of Object.values(bible.palette_tokens ?? {})) {
    for (const h of tok?.hex ?? []) {
      const c = parseColorHex(h);
      if (!seen.has(c) && out.length < 256) {
        seen.add(c);
        out.push(c);
      }
    }
  }
  return out;
}

export function nearestPaletteColor(colors: readonly number[], hex: number): number {
  const [L, A, B] = hexToOklab(hex);
  let best = colors[0] ?? 0;
  let bestDist = Infinity;
  for (let i = 0; i < colors.length; i += 1) {
    const c = colors[i]!;
    const [pL, pA, pB] = hexToOklab(c);
    const dL = L - pL;
    const dA = A - pA;
    const dB = B - pB;
    const d = dL * dL + dA * dA + dB * dB;
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

/**
 * Builds an Oklab nearest + chroma-weighted dither-partner LUT packed into a 2D strip
 * (`width = N * N`, `height = N`, indexed as `x = b * N + r`, `y = g`) so standard WebGL
 * `sampler2D` shaders can perform palette snapping + ordered dithering on any GPU backend.
 */
export function buildPaletteLUT(
  colors: readonly (number | string)[],
  options: PaletteLutOptions = {},
): PackedPaletteLut {
  const N = Math.max(8, Math.min(64, Math.round(options.size ?? DEFAULT_PALETTE_LUT_SIZE)));
  const maxD = options.maxDitherDist ?? MAX_DITHER_DIST;
  const dead = options.deadZone ?? DITHER_DEAD_ZONE;
  const cwt = options.chromaWeight ?? DITHER_CHROMA_WEIGHT;
  const P = Math.min(256, colors.length);
  if (P < 1) throw new Error('[paletteLut] Palette must contain at least 1 colour.');

  const paletteRgba = new Uint8Array(256 * 4);
  const pl = new Float64Array(P * 3);
  const hexes = new Int32Array(P);

  for (let i = 0; i < P; i += 1) {
    const c = parseColorHex(colors[i]!);
    hexes[i] = c;
    const r = (c >> 16) & 255;
    const g = (c >> 8) & 255;
    const b = c & 255;
    paletteRgba[i * 4] = r;
    paletteRgba[i * 4 + 1] = g;
    paletteRgba[i * 4 + 2] = b;
    paletteRgba[i * 4 + 3] = 255;
    const lab = linearToOklab(srgbByteToLinear(r), srgbByteToLinear(g), srgbByteToLinear(b));
    pl[i * 3] = lab[0];
    pl[i * 3 + 1] = lab[1];
    pl[i * 3 + 2] = lab[2];
  }

  // Sort by Oklab L for fast bounded nearest-colour search
  const order = Array.from({ length: P }, (_, i) => i).sort((a, b) => pl[a * 3]! - pl[b * 3]!);
  const sL = new Float64Array(P);
  const sA = new Float64Array(P);
  const sB = new Float64Array(P);
  const sI = new Int32Array(P);
  for (let i = 0; i < P; i += 1) {
    const k = order[i]!;
    sL[i] = pl[k * 3]!;
    sA[i] = pl[k * 3 + 1]!;
    sB[i] = pl[k * 3 + 2]!;
    sI[i] = k;
  }

  // Precompute chroma-weighted dither partners per palette index (keeps dithering within the same hue ramp)
  const first = new Int32Array(P + 1);
  const pj: number[] = [];
  const pe: number[] = [];
  for (let i = 0; i < P; i += 1) {
    first[i] = pj.length;
    for (let j = 0; j < P; j += 1) {
      if (j === i) continue;
      const dx = pl[i * 3]! - pl[j * 3]!;
      const dy = (pl[i * 3 + 1]! - pl[j * 3 + 1]!) * cwt;
      const dz = (pl[i * 3 + 2]! - pl[j * 3 + 2]!) * cwt;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 1e-10 && d2 <= maxD * maxD) {
        const ex = pl[j * 3]! - pl[i * 3]!;
        const ey = pl[j * 3 + 1]! - pl[i * 3 + 1]!;
        const ez = pl[j * 3 + 2]! - pl[i * 3 + 2]!;
        pj.push(j);
        pe.push(ex, ey, ez, ex * ex + ey * ey + ez * ez);
      }
    }
  }
  first[P] = pj.length;
  const segJ = Int32Array.from(pj);
  const segE = Float64Array.from(pe);

  const lin = new Float64Array(N);
  for (let i = 0; i < N; i += 1) {
    const v = (i + 0.5) / N;
    lin[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  // Pack directly as a 2D strip of width (N * N) and height N: x = b * N + r, y = g.
  const stripWidth = N * N;
  const data = new Uint8Array(stripWidth * N * 4);

  for (let b = 0; b < N; b += 1) {
    const lb = lin[b]!;
    for (let g = 0; g < N; g += 1) {
      const lg = lin[g]!;
      let prev = -1;
      for (let r = 0; r < N; r += 1) {
        const lr = lin[r]!;
        const [L, A, B] = linearToOklab(lr, lg, lb);

        let lo = 0;
        let hi = P;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (sL[mid]! < L) lo = mid + 1;
          else hi = mid;
        }
        let up = lo;
        let dn = lo - 1;
        let i1 = 0;
        let d1 = Infinity;
        if (prev >= 0) {
          const x = pl[prev * 3]! - L;
          const y = A - pl[prev * 3 + 1]!;
          const z = B - pl[prev * 3 + 2]!;
          d1 = (x * x + y * y + z * z) * (1 + 1e-12) + 1e-300;
          i1 = prev;
        }
        for (;;) {
          let moved = false;
          if (up < P) {
            const dl = sL[up]! - L;
            if (dl * dl < d1) {
              const y = A - sA[up]!;
              const z = B - sB[up]!;
              const d = dl * dl + y * y + z * z;
              if (d < d1) {
                d1 = d;
                i1 = sI[up]!;
              }
              up += 1;
              moved = true;
            } else {
              up = P;
            }
          }
          if (dn >= 0) {
            const dl = sL[dn]! - L;
            if (dl * dl < d1) {
              const y = A - sA[dn]!;
              const z = B - sB[dn]!;
              const d = dl * dl + y * y + z * z;
              if (d < d1) {
                d1 = d;
                i1 = sI[dn]!;
              }
              dn -= 1;
              moved = true;
            } else {
              dn = -1;
            }
          }
          if (!moved) break;
        }
        prev = i1;

        let i2 = i1;
        let t2 = 0;
        let best = d1;
        const bx = pl[i1 * 3]!;
        const by = pl[i1 * 3 + 1]!;
        const bz = pl[i1 * 3 + 2]!;
        const qx = L - bx;
        const qy = A - by;
        const qz = B - bz;
        for (let c = first[i1]!, ce = first[i1 + 1]!; c < ce; c += 1) {
          const e = c * 4;
          const ex = segE[e]!;
          const ey = segE[e + 1]!;
          const ez = segE[e + 2]!;
          const dot = qx * ex + qy * ey + qz * ez;
          if (dot <= 0) continue;
          let t = dot / segE[e + 3]!;
          if (t > 0.5) t = 0.5;
          const x = bx + ex * t - L;
          const y = by + ey * t - A;
          const z = bz + ez * t - B;
          const d = x * x + y * y + z * z;
          if (d < best) {
            best = d;
            i2 = segJ[c]!;
            t2 = t;
          }
        }
        if (t2 < dead) {
          i2 = i1;
          t2 = 0;
        }

        const outIdx = (g * stripWidth + b * N + r) * 4;
        data[outIdx] = i1;
        data[outIdx + 1] = i2;
        data[outIdx + 2] = Math.min(255, Math.round(t2 * 510));
        data[outIdx + 3] = 255;
      }
    }
  }

  // Pin every exact palette entry's own LUT cell so exact palette pixels never dither away.
  for (let i = 0; i < P; i += 1) {
    const c = hexes[i]!;
    const rx = Math.min(N - 1, Math.floor((((c >> 16) & 255) / 256) * N));
    const gx = Math.min(N - 1, Math.floor((((c >> 8) & 255) / 256) * N));
    const bx = Math.min(N - 1, Math.floor(((c & 255) / 256) * N));
    const outIdx = (gx * stripWidth + bx * N + rx) * 4;
    data[outIdx] = i;
    data[outIdx + 1] = i;
    data[outIdx + 2] = 0;
    data[outIdx + 3] = 255;
  }

  return {
    size: N,
    stripWidth,
    stripHeight: N,
    data,
    paletteRgba,
    count: P,
  };
}

/**
 * Deterministic 8x8 Bayer ordered spread threshold in `(0, 1)` for flicker-free palette/environment
 * transitions (e.g. day -> dusk -> blood moon). A pixel has crossed to the new palette once
 * `spreadThreshold(lx, ly, cell, turn) < spreadLevel`.
 */
export function spreadThreshold(lx: number, ly: number, cell = 2, turn = 0): number {
  const c = Math.max(1, cell);
  const qx = Math.floor((lx + 0.5) / c);
  const qy = Math.floor((ly + 0.5) / c);
  const i =
    SPREAD_BAYER4[(qy & 3) * 4 + (qx & 3)]! * 4 +
    SPREAD_B2[((qy >> 2) & 1) * 2 + ((qx >> 2) & 1)]!;
  return (((i + (turn | 0)) & 63) + 0.5) / SPREAD_LEVELS;
}
