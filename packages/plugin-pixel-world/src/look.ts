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

/** Starting light for the ember material/atmosphere variant. Independent of the scene and camera. */
export const emberLook: Readonly<PixelWorldLook> = Object.freeze({
  kind:'pixel-world/v1', daylight:.62, turn:-61, height:.58, bands:7, ink:.47, rays:.48,
  sunTint:'#ffbb72', sunPower:1.48, skyTint:'#86b6e6', skyPower:.85,
  lampTint:'#fff0d8', lampPower:1.05, exposure:1, saturation:1,
});

/** Lighting stays a complete v1 look. Camera, clock and scene tags are not serialized. */
interface WoodlandSettings {
  style?: 'ember';
  lighting: PixelWorldLook;
  brassHighlight: number;
}

export interface PixelWoodlandLook extends WoodlandSettings {
  kind: 'pixel-world/woodland-v1';
}

export interface PixelWoodlandLookV2 extends WoodlandSettings {
  kind: 'pixel-world/woodland-v2';
  crownCutout: boolean;
  wideRing: boolean;
}

export type PixelPondWeather = 'sun' | 'rain' | 'after' | 'night';

export interface PixelPondSettings {
  weather: PixelPondWeather;
  enabled: boolean;
  /** Multipliers on the selected weather, 0–2. */
  reflection: number;
  wetness: number;
  rain: number;
}

export interface PixelPondLook extends WoodlandSettings {
  kind: 'pixel-world/pond-v1';
  /** Both use the refined shore. Only 'hd' enables all nine brushes. Omit for the original scenery. */
  art?: 'eighth' | 'hd';
  pond: PixelPondSettings;
}

const pondLevels = ['reflection','wetness','rain'] as const;
const pondKeys = new Set<string>(['weather','enabled',...pondLevels]);

export function validatePixelPondSettings(input: unknown): asserts input is PixelPondSettings {
  const pond = input as PixelPondSettings;
  if (!['sun','rain','after','night'].includes(pond?.weather)) throw new TypeError('Invalid pond weather');
  if (typeof pond.enabled !== 'boolean') throw new TypeError('Invalid pond enabled');
  for (const key of Object.keys(pond)) if (!pondKeys.has(key)) throw new TypeError(`Unknown pond property: ${key}`);
  for (const key of pondLevels) {
    const value = pond[key];
    if (!Number.isFinite(value) || value < 0 || value > 2) throw new RangeError(`Invalid pond ${key}`);
  }
}

export function validatePixelPondLook(input: unknown): asserts input is PixelPondLook {
  const look = input as PixelPondLook;
  if (look?.kind !== 'pixel-world/pond-v1') throw new TypeError('Expected a pixel-world/pond-v1 look');
  for (const key of Object.keys(look)) {
    if (key !== 'kind' && key !== 'lighting' && key !== 'brassHighlight' && key !== 'style' && key !== 'pond' && key !== 'art') {
      throw new TypeError(`Unknown pond look property: ${key}`);
    }
  }
  if (look.art !== undefined && look.art !== 'eighth' && look.art !== 'hd') throw new TypeError('Invalid pond art');
  validateWoodlandSettings(look);
  validatePixelPondSettings(look.pond);
}

export const pixelWorldLookRanges = {
  daylight: [0, 1], turn: [-180, 180], height: [.1, 3],
  sunPower: [0, 2], skyPower: [0, 2], lampPower: [0, 3],
  exposure: [.25, 2], saturation: [0, 2], bands: [1, 12], ink: [0, 1], rays: [0, 1],
} as const;

const rangeKeys = Object.keys(pixelWorldLookRanges) as (keyof typeof pixelWorldLookRanges)[];
const tintKeys = ['sunTint', 'skyTint', 'lampTint'] as const;
const lightingKeys = new Set<string>(['kind', ...rangeKeys, ...tintKeys]);

export function validatePixelWorldLook(input: unknown): asserts input is PixelWorldLook {
  const look = input as PixelWorldLook;
  if (look?.kind !== 'pixel-world/v1') throw new TypeError('Expected a pixel-world/v1 look');
  for (const key of Object.keys(look)) {
    if (!lightingKeys.has(key)) throw new TypeError(`Unknown pixel-world/v1 property: ${key}`);
  }
  for (const key of rangeKeys) {
    const [min, max] = pixelWorldLookRanges[key];
    const value = look[key];
    if (!Number.isFinite(value) || value < min || value > max || (key === 'bands' && !Number.isInteger(value))) {
      throw new RangeError(`Invalid ${key}`);
    }
  }
  for (const key of tintKeys) {
    if (typeof look[key] !== 'string' || !/^#[a-f0-9]{6}$/i.test(look[key])) throw new TypeError(`Invalid ${key}`);
  }
}

export function validateBrassHighlight(value: number) {
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new RangeError('Invalid brassHighlight');
}

export function validateWoodlandStyle(style: unknown) {
  if (style !== undefined && style !== 'ember') throw new TypeError('Invalid woodland style');
}

function validateWoodlandSettings(look: WoodlandSettings) {
  validateWoodlandStyle(look.style);
  validatePixelWorldLook(look.lighting);
  validateBrassHighlight(look.brassHighlight);
}

export function validatePixelWoodlandLook(input: unknown): asserts input is PixelWoodlandLook {
  const look = input as PixelWoodlandLook;
  if (look?.kind !== 'pixel-world/woodland-v1') throw new TypeError('Expected a pixel-world/woodland-v1 look');
  for (const key of Object.keys(look)) {
    if (key !== 'kind' && key !== 'lighting' && key !== 'brassHighlight' && key !== 'style') throw new TypeError(`Unknown woodland property: ${key}`);
  }
  validateWoodlandSettings(look);
}

export function validatePixelWoodlandLookV2(input: unknown): asserts input is PixelWoodlandLookV2 {
  const look = input as PixelWoodlandLookV2;
  if (look?.kind !== 'pixel-world/woodland-v2') throw new TypeError('Expected a pixel-world/woodland-v2 look');
  for (const key of Object.keys(look)) {
    if (key !== 'kind' && key !== 'lighting' && key !== 'brassHighlight' && key !== 'style' && key !== 'crownCutout' && key !== 'wideRing') {
      throw new TypeError(`Unknown woodland-v2 property: ${key}`);
    }
  }
  validateWoodlandSettings(look);
  if (typeof look.crownCutout !== 'boolean') throw new TypeError('Invalid crownCutout');
  if (typeof look.wideRing !== 'boolean') throw new TypeError('Invalid wideRing');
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
