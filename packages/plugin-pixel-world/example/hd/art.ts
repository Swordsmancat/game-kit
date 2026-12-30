import { createPixelLamp, tintPixelGround, type PixelLampRole } from '@game-kit/plugin-pixel-world';
import type { PondArt } from '../pond';
import { dressBank } from './bank';
import { paveSteps } from './steps';
import { willowCrown } from './willow';

const lamps: Record<string, PixelLampRole> = {
  'arch-west':'entry', 'arch-east':'entryWarm',
  'pond-west':'path', 'pond-north':'pathWide', 'pond-east':'pathDim',
  dial:'beacon', ranger:'hand',
};

export const brokenDial: PondArt = {
  plant(terrain, planting) {
    tintPixelGround(terrain.mesh.geometry, {
      mask: (x,z) => Math.min((13-Math.abs(x-4.4))*.25, (9-Math.abs(z-1))*.25),
    });
    return { ...planting, crown:willowCrown(planting.crown!) };
  },
  pave(world, valley, fixtures) {
    const amber = world.paint({color:0xffc272,emissive:.95});
    for (const {id,light,emitters} of fixtures) {
      Object.assign(light,createPixelLamp(lamps[id]!,light.x,light.y,light.z));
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
