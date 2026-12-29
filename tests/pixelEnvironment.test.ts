import { describe, expect, it } from 'vitest';
import { Pool } from '../packages/plugin-pixel-stage/src/environment/pool';
import { validatePixelEnvironmentScene, validatePixelEnvironmentLook,
  type PixelEnvironmentLook, type PixelEnvironmentScene } from '@game-kit/plugin-pixel-stage/pure';

const look: PixelEnvironmentLook = { kind: 'pixel-b/environment-look-v1', sky: 'night', off: 0,
  wind: 1, direction: 1, wave: 1, speed: 1, breakup: 1, sway: 1, rain: true, plants: true, water: true, reflection: true };
const files = Object.fromEntries(['surface', 'sun', 'rain', 'after', 'night'].map(name => [name, name+'.png']));
const room: PixelEnvironmentScene = { kind: 'pixel-b/environment-v1', id: 'loft', title: 'Loft',
  width: 144, height: 88, ppm: 16, level: 0, lamps: [], reflections: [], aprons: [], petals: [], eaves: [], files, look };

describe('Pixel B scene interchange', () => {
  it('rejects a disabled lamp that does not exist at the destination', () => {
    const dark = { ...look, off: 2 };
    validatePixelEnvironmentLook(dark, 2);
    expect(() => validatePixelEnvironmentLook(dark, 1)).toThrow(/lamp/);
    expect(() => validatePixelEnvironmentScene({ ...room, look: { ...look, off: 1 } })).toThrow(/lamp/);
  });

  it('refuses stale versions, unknown settings, and invalid playback multipliers', () => {
    for (const patch of [{kind: 'pixel-world/v1'}, {sky:'fog'}, {direction:0}, {rain:1}, {speed:-1},
      {wind:NaN}, {wave:2.001}, {sway:Infinity}, {breakup:null}, {playback:1}]) {
      expect(() => validatePixelEnvironmentLook({ ...look, ...patch })).toThrow(TypeError);
    }
  });

  it('requires the exact local PNG roster before starting image loads', () => {
    validatePixelEnvironmentScene(room);
    for (const patch of [{surface:'../surface.png'}, {sun:'https://invalid.test/sun.png'},
      {sun:'night.png'}, {stale:'stale.png'}, {night:null}]) {
      expect(() => validatePixelEnvironmentScene({...room, files:{...files, ...patch}})).toThrow(/layer/);
    }
    expect(() => validatePixelEnvironmentScene({...room, lamps:[[40,20]]})).toThrow(/layer/);
  });

  it('keeps overlapping quay light when a window is extinguished for one sky', () => {
    const black = Array<number>(24).fill(0);
    const pool: NonNullable<PixelEnvironmentScene['pool']> = { top:0, drops:[0,0,0], leaves:[], glassBySky:true,
      palette:{sun:black,night:black,rain:black,after:black} };
    const art = new Map(['surface','pool-bed','pool-lamps','pool-glass','pool-night','pool-sun','pool-after','pool-rain']
      .map(key => [key,new Uint8ClampedArray(4)] as const));
    art.set('pool-waves',new Uint8ClampedArray(512*256*4).fill(128));
    art.get('pool-bed')!.set([120,0,128]);
    art.get('pool-lamps')!.set([60,0,0]);
    art.get('pool-glass')!.set([0,175,85]);
    const water = new Pool(1,pool,art);
    function red(sky: PixelEnvironmentLook['sky'], off: number) {
      const dst = new Uint8ClampedArray(4);
      water.paint(dst,dst,0,{...look,sky,off,wave:0});
      return dst[0]!;
    }
    expect(red('night',1)).toBe(0);
    expect(red('night',0)).toBeGreaterThan(0);
    expect(red('after',1)).toBeGreaterThan(0);
    expect(red('rain',1)).toBeGreaterThan(red('after',1));
    expect(red('sun',0)).toBe(0);
    expect(() => validatePixelEnvironmentScene({...room,pool:{...pool,glassBySky:1}})).toThrow(/glassBySky/);
  });

  it('rejects a floating group on a cropped-out row before the water is sampled', () => {
    const palette = Array.from({length:24}, (_, i) => 10*i);
    const pool = { top:40, drops:[40,48,4], leaves:[[20,39,26,50]], palette:{sun:palette,rain:palette,after:palette,night:palette} };
    expect(() => validatePixelEnvironmentScene({...room, pool})).toThrow(/floating group bounds/);
  });
});
