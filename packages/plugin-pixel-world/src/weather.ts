import type { PixelLight } from './lighting';
import {
  applyPixelWorldLook, validatePixelPondSettings, validatePixelWorldLook,
  type PixelPondSettings, type PixelPondWeather, type PixelWorldLook,
} from './look';
import type { PixelPond } from './pond';
import type { PixelWorld } from './world';

export interface PixelWeather {
  lighting: PixelWorldLook;
  pond: PixelPondSettings;
  wind: number;
}

export const pixelWeatherDaylight = Object.freeze({sun:.97, rain:.36, after:.73, night:0});
const skies = {
  sun:   {rays:.32, wind:.82},
  rain:  {rays:.055,wind:1.53},
  after: {rays:.30, wind:.52},
  night: {rays:.16, wind:1.13},
};

/** Each call returns independently editable settings for a weather cue. */
export function createPixelWeather(weather: PixelPondWeather, style: 'eighth' | 'classic' = 'eighth'): PixelWeather {
  if (typeof weather !== 'string' || !Object.hasOwn(skies,weather)) throw new TypeError('Invalid pond weather');
  if (style !== 'eighth' && style !== 'classic') throw new TypeError('Invalid weather style');
  const daylight = pixelWeatherDaylight[weather], {rays,wind} = skies[weather];
  const eighth = style === 'eighth', night = eighth && weather === 'night';
  const lighting: PixelWorldLook = {
    kind:'pixel-world/v1', daylight, turn:0, height:Math.round(100*(.81+.42*daylight)/(.37+.8*daylight))/100,
    bands:eighth ? 7 : 5, ink:.87, rays:night ? .105 : rays, exposure:1, saturation:1,
    sunTint:night ? '#b8ecff' : '#ffffff', sunPower:night ? 1.06 : 1,
    skyTint:night ? '#cad5ff' : '#ffffff', skyPower:night ? .95 : 1,
    lampTint:'#ffffff', lampPower:eighth ? 1-.57*daylight : 1,
  };
  return {lighting,pond:{weather,enabled:true,reflection:1,wetness:night ? .73 : 1,rain:1},wind};
}

/** Apply an edited preset at a weather change. A dry scene can omit the pond. */
export function applyPixelWeather(world: Pick<PixelWorld,'lighting'>, preset: PixelWeather, pond?: Pick<PixelPond,'apply'>): void {
  const {lighting,wind,pond:settings} = preset;
  if (!Number.isFinite(wind) || wind < 0) throw new RangeError('Invalid weather wind');
  validatePixelPondSettings(settings);
  if (pond) {
    // Validate both halves before changing either. A disposed pond can still reject the change.
    validatePixelWorldLook(lighting);
    pond.apply(settings);
  }
  applyPixelWorldLook(world.lighting,lighting);
  world.lighting.wind = wind;
}

// Spill radius in metres, intensity, halo radius and incident sRGB. Glass is authored separately.
const lamps = {
  path:       [2.48,.89,.66,0xff8432],
  pathWide:   [3.12,.89,.73,0xff9242],
  pathDim:    [2.32,.62,.52,0xff7c42],
  entry:      [2.34,.58,.51,0xff8444],
  entryWarm:  [2.10,.68,.52,0xff8032],
  beacon:     [3.24,.96,1.25,0xffb546],
  hand:       [2.38,1.53,.32,0xff9e2e],
} as const;

export type PixelLampRole = keyof typeof lamps;

export function createPixelLamp(role: PixelLampRole, x: number, y: number, z: number): PixelLight {
  if (typeof role !== 'string' || !Object.hasOwn(lamps,role)) throw new TypeError('Invalid lamp role');
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) throw new RangeError('Invalid lamp position');
  const [radius,intensity,halo,color] = lamps[role];
  return {x,y,z,radius,intensity,halo,color};
}
