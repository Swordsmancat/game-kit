import { Color } from 'three';
import type { PixelLighting } from './lighting';

/** Precomputed multipliers in the renderer's display RGB space. */
export interface PixelGrade {
  sun: Color;
  sky: Color;
  lamp: Color;
  exposure: number;
  saturation: number;
}

export interface PixelWorldLook {
  kind: 'pixel-world/v1';
  sunTint: string;
  sunPower: number;
  skyTint: string;
  skyPower: number;
  lampTint: string;
  lampPower: number;
  exposure: number;
  saturation: number;
  daylight: number;
  /** Degrees relative to the day/night arc, and multiplier on its vertical component. */
  turn: number;
  height: number;
  bands: number;
  ink: number;
  rays: number;
}

export const pixelWorldLookRanges = {
  daylight: [0, 1], turn: [-180, 180], height: [.1, 3],
  sunPower: [0, 2], skyPower: [0, 2], lampPower: [0, 3],
  exposure: [.25, 2], saturation: [0, 2], bands: [1, 12], ink: [0, 1], rays: [0, 1],
} as const;

export function validatePixelWorldLook(input: unknown): asserts input is PixelWorldLook {
  const look = input as PixelWorldLook;
  if (look?.kind !== 'pixel-world/v1') throw new TypeError('Expected a pixel-world/v1 look');
  for (const key of Object.keys(pixelWorldLookRanges) as (keyof typeof pixelWorldLookRanges)[]) {
    const [min, max] = pixelWorldLookRanges[key];
    const value = look[key];
    if (!Number.isFinite(value) || value < min || value > max || (key === 'bands' && !Number.isInteger(value))) {
      throw new RangeError(`Invalid ${key}`);
    }
  }
  for (const key of ['sunTint', 'skyTint', 'lampTint'] as const) {
    if (typeof look[key] !== 'string' || !/^#[a-f0-9]{6}$/i.test(look[key])) throw new TypeError(`Invalid ${key}`);
  }
}

function tint(hex: string, gain: number) {
  const rgb = parseInt(hex.slice(1), 16);
  return new Color((rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255).multiplyScalar(gain);
}

/** Apply when a look changes, not every frame. Leaves light positions, motion and materials alone. */
export function applyPixelWorldLook(lighting: PixelLighting, look: unknown): void {
  validatePixelWorldLook(look);
  const { daylight, bands, ink, rays, turn, height, exposure, saturation } = look;
  const grade = {
    sun: tint(look.sunTint, look.sunPower), sky: tint(look.skyTint, look.skyPower),
    lamp: tint(look.lampTint, look.lampPower), exposure, saturation,
  };
  const a = turn * Math.PI / 180, x = -.89, z = .53 - daylight * .98;
  lighting.sun.set(x * Math.cos(a) + z * Math.sin(a), (.37 + daylight * .8) * height, z * Math.cos(a) - x * Math.sin(a));
  Object.assign(lighting, { daylight, bands, ink, rays, grade });
}
