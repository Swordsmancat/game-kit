import { Color } from 'three';
import {
  applyPixelWorldLook, type PixelPond, type PixelPondSettings, type PixelPondWeather, type PixelWorld, type PixelWorldLook,
} from '@game-kit/plugin-pixel-world';
import type { PondArt } from '../pond';
import { dressBank } from './bank';
import { paveSteps } from './steps';
import { willowCrown } from './willow';

// Metres of spill, peak, halo and the colour of incident light. Keep the glass
// separate from the spill so the little fixed flames remain visible at a distance.
const lamps: Record<string, [number, number, number, number]> = {
  'arch-west': [2.34,.58,.51,0xff8444],
  'arch-east': [2.10,.68,.52,0xff8032],
  'pond-west': [2.48,.89,.66,0xff8432],
  'pond-north':[3.12,.89,.73,0xff9242],
  'pond-east': [2.32,.62,.52,0xff7c42],
  dial:        [3.24,.96,1.25,0xffb546],
  ranger:      [2.38,1.53,.32,0xff9e2e],
};

export const brokenDial: PondArt = {
  plant(terrain, planting) {
    // Tint the land before planting. The blades, bounce map and ground then
    // inherit the same cold pockets of shadow under the far bank.
    const { position, color, normal } = terrain.mesh.geometry.attributes;
    const tone = new Color(), rock = new Color(0x525373), grass = new Color(0x23645d);
    for (let i=0; i<position!.count; i++) {
      const x=position!.getX(i), z=position!.getZ(i);
      const influence = Math.min(1, (13-Math.abs(x-4.4))*.25, (9-Math.abs(z-1))*.25);
      if (influence<=0) continue;
      const cliff = normal!.getY(i)<.3;
      const mottling = .09*Math.cos(2.3*x+z)*Math.sin(x-.69*z);
      tone.fromBufferAttribute(color!,i).lerp(cliff ? rock : grass, influence*(cliff ? .8 : .69+mottling));
      color!.setXYZ(i,tone.r,tone.g,tone.b);
    }
    return { ...planting, crown:willowCrown(planting.crown!) };
  },
  pave(world, valley, fixtures) {
    const amber = world.paint({color:0xffc272,emissive:.95});
    for (const {id,light,emitters} of fixtures) {
      const [radius,intensity,halo,color] = lamps[id]!;
      Object.assign(light,{radius,intensity,halo,color});
      if (id==='ranger') {
        // The detached lamp mesh is authored in hand space. Bow the glass
        // beyond the cap, leaving both joints and the wick at their old pose.
        for (const pane of emitters!) pane.geometry.scale(1.34,1,1.34);
        continue;
      }
      if (id==='dial') continue;
      for (const pane of emitters!) {
        pane.material = amber;
        pane.scale.x = pane.scale.z = .81;
      }
    }
    dressBank(world,valley.terrain);
    paveSteps(world,valley,fixtures);
  },
};

// Same daylight, clock and wind as the studio at each weather cue.
const skies = { sun:[.97,.32,.82], rain:[.36,.055,1.53], after:[.73,.30,.52], night:[0,.16,1.13] } as const;
export function pondWeather(weather:PixelPondWeather, study:boolean) {
  const [daylight,rays,wind] = skies[weather];
  const night = study && weather==='night';
  const lighting:PixelWorldLook = {
    kind:'pixel-world/v1', daylight, turn:0, height: Math.round(100*(.81+.42*daylight)/(.37+.8*daylight))/100,
    bands:study ? 7 : 5, ink:.87, rays:night ? .105 : rays, exposure:1, saturation:1,
    sunTint:night ? '#b8ecff' : '#ffffff', sunPower:night ? 1.06 : 1,
    skyTint:night ? '#cad5ff' : '#ffffff', skyPower:night ? .95 : 1,
    lampTint:'#ffffff', lampPower:study ? 1-.57*daylight : 1,
  };
  const pond:PixelPondSettings = {weather,enabled:true,reflection:1,wetness:night ? .73 : 1,rain:1};
  return {lighting,pond,wind};
}

export function weatherAt(world:PixelWorld, pond:PixelPond, weather:PixelPondWeather, study:boolean) {
  const preset = pondWeather(weather,study);
  applyPixelWorldLook(world.lighting,preset.lighting);
  world.lighting.wind = preset.wind;
  pond.apply(preset.pond);
}
