import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyPixelWeather, createPixelLamp, createPixelWeather, emberLook,
  type PixelLighting, type PixelPondSettings,
} from '@game-kit/plugin-pixel-world';

function scene() {
  const lighting: PixelLighting = {
    sun:new Vector3(0,1,0), daylight:.1, bands:5, ink:1, rays:.2, mistFloor:0, mistCeiling:6, wind:1,
    lights:[createPixelLamp('hand',1,2,3)],
  };
  return {lighting};
}

describe('Pixel World weather', () => {
  it('keeps edits local to one scene, including the night grade and wet stones', () => {
    const preset = createPixelWeather('night');
    preset.lighting.skyTint = '#abcdef';
    preset.pond.wetness = 0;
    const next = createPixelWeather('night');
    expect(next.lighting.skyTint).toBe('#cad5ff');
    expect(next.pond.wetness).toBe(.73);
    const classic = createPixelWeather('night','classic');
    expect(classic.lighting.skyTint).toBe('#ffffff');
    expect(classic.pond.wetness).toBe(1);
  });

  it('accepts a custom grade and calm air without a pond or replacing local lights', () => {
    const world = scene(), {lights} = world.lighting;
    const preset = createPixelWeather('after');
    preset.lighting = {...emberLook};
    preset.wind = 0;
    applyPixelWeather(world,preset);
    expect(world.lighting.wind).toBe(0);
    expect(world.lighting.daylight).toBe(emberLook.daylight);
    expect(world.lighting.grade!.lamp.b).toBe(216/255*emberLook.lampPower);
    expect(world.lighting.lights).toBe(lights);
  });

  it('rejects invalid changes before touching the water or the sky', () => {
    const world = scene(), rain = createPixelWeather('rain');
    const applied: PixelPondSettings[] = [];
    const pond = {apply(settings: PixelPondSettings) { applied.push(settings); }};
    for (const invalid of [
      {...rain,lighting:{...rain.lighting,sunTint:'invalid'}},
      {...rain,pond:{...rain.pond,wetness:2.01}},
      ...[-1,NaN,Infinity].map(wind => ({...rain,wind})),
    ]) {
      expect(() => applyPixelWeather(world,invalid,pond)).toThrow();
      expect(() => applyPixelWeather(world,invalid)).toThrow();
    }
    expect(applied).toEqual([]);
    expect(world).toEqual(scene());
    applyPixelWeather(world,rain,pond);
    expect(applied).toEqual([rain.pond]);
    expect(world.lighting.wind).toBe(1.53);
    expect(world.lighting.daylight).toBe(.36);
  });

  it('rejects unknown keys including prototype properties', () => {
    expect(() => createPixelWeather('constructor' as never)).toThrow(TypeError);
    expect(() => createPixelWeather('sun','hd' as never)).toThrow(TypeError);
    expect(() => createPixelLamp('__proto__' as never,0,0,0)).toThrow(TypeError);
    expect(() => createPixelLamp('path',0,NaN,0)).toThrow(RangeError);
  });

  it('keeps mobile lights independent and preserves the different spill radii', () => {
    const first = createPixelLamp('hand',0,1,2);
    const second = createPixelLamp('hand',-2,1,0);
    first.x = 8;
    first.intensity = 0;
    expect(second.x).toBe(-2);
    expect(second.intensity).toBe(1.53);
    expect(createPixelLamp('pathWide',0,0,0).radius).toBeGreaterThan(createPixelLamp('path',0,0,0).radius);
    expect(createPixelLamp('beacon',0,0,0).halo).toBeGreaterThan(second.halo!);
  });
});
