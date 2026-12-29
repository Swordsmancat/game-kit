import type { PixelEnvironmentLook, Pixels } from './model';

export function blend(dst: Pixels, p: number, r: number, g: number, b: number, a: number): void {
  dst[p] = dst[p]! + (r - dst[p]!) * a;
  dst[p + 1] = dst[p + 1]! + (g - dst[p + 1]!) * a;
  dst[p + 2] = dst[p + 2]! + (b - dst[p + 2]!) * a;
}

export function glow(dst: Pixels, p: number, r: number, g: number, b: number): void {
  dst[p] = dst[p]! + r;
  dst[p + 1] = dst[p + 1]! + g;
  dst[p + 2] = dst[p + 2]! + b;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// G=3 shelters paving, G=7 shelters open water. B=255 protects the air under a roof.
export function sheltered(mask: Pixels, p: number): boolean {
  return mask[p + 1] === 3 || mask[p + 1] === 7 || mask[p + 2] === 255;
}

const strength = { sun: .66, after: .47, rain: 1, night: .92 };

function pulse(t: number): number {
  if (t <= 0 || t >= 1) return 0;
  const f = 4 * t * (1 - t);
  return f * f;
}

// Local pressure, including the brief rebound behind the front. Reverse the
// travel delay here and the horizontal displacement at each receiver.
export function gust(time: number, x: number, width: number, look: PixelEnvironmentLook): number {
  if (!look.wind) return 0;
  const t = time - (look.direction === 1 ? width - x : x) * .00218;
  const cycle = Math.floor(t / 5.6), local = t - cycle * 5.6;
  const start = .42 + .32 * Math.sin(cycle * 7.4);
  const spread = 1.94 + .32 * Math.sin(cycle * 2.3);
  const surge = pulse((local - start) / spread) - .21 * pulse((local - start - spread + .16) / .95);
  const wake = .34 * pulse((local - 3.35) / 1.64);
  return look.wind * strength[look.sky] * ((.83 + .17 * Math.cos(cycle * 4.1)) * surge + wake);
}
