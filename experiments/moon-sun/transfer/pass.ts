import { createPixelWorld } from '@game-kit/plugin-pixel-world';
import { makeAir, woodlandRamp } from '../daybreak';
import { studyPlanting, studyRamp } from '../paint';
import { createRidge, editSite, stageRidge } from './ridge';

export type Edition = 2 | 3;
export type Shot = {frame: number; night: boolean; side: boolean; height: number; close: boolean; turn: number};
export const opening: Shot = {frame:0, night:false, side:false, height:0, close:false, turn:0};
export { frames, fps } from '../route';
export { editSite };

/** Both the review page and the recording use this clock, route and light rig. */
export function openPass(host: HTMLElement, edition: Edition) {
  const air = edition === 3 ? makeAir() : undefined;
  const world = createPixelWorld({host, atmosphere:air, surfaceRamp:air ? woodlandRamp : studyRamp});
  const plant = studyPlanting(world, edition, air);
  let sample: ReturnType<typeof plant>['root'];
  let height = 0;
  try {
    const ridge = createRidge(world, terrain => {
      const planting = plant(terrain);
      sample = planting.root;
      return planting;
    });
    // The comparison camera must not move up with the edited piece of ground.
    const base = ridge.terrain.heightAt(editSite.x, editSite.z)!;
    function draw(shot: Shot) {
      if (height !== shot.height) {
        ridge.reshape(shot.height);
        // Sampling now uses the new mesh's vertex arrays, not the previous surface.
        air?.bake(sample);
        height = shot.height;
      }
      const {lighting, view} = world;
      lighting.daylight = shot.night ? 0 : .83;
      if (shot.side) lighting.sun.set(1,.74,-.15);
      else lighting.sun.set(-.6,.94,-1);
      lighting.rays = .30;
      const {time,moving,attack} = stageRidge(world,ridge,shot.frame);
      if (shot.close) {
        view.x = editSite.x; view.z = editSite.z; view.y = base+1.28;
        view.yaw = .44; view.elevation = .62; view.pixelsPerMetre = 32;
      }
      view.yaw += shot.turn;
      ridge.ranger.update(time,moving,attack);
      ridge.draw(time);
    }
    return {world, ridge, draw, meadow:air?.uniforms.meadow.value, dispose:world.dispose};
  } catch (error) {
    world.dispose();
    throw error;
  }
}
