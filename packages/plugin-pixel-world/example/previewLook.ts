import { applyPixelWorldLook, emberLook, type PixelWorld } from '@game-kit/plugin-pixel-world';

const params = new URLSearchParams(location.search);
const scene = params.get('style');
export const ember = params.get('look') === 'ember';
export const previewScene = scene === 'pond' || scene === 'passage' || scene === 'woodland' ? scene : ember ? 'passage' : 'classic';

export function updateDaylight(world: PixelWorld, level: number, rays: boolean) {
  const { lighting } = world;
  if (world.woodland?.style==='ember') {
    if (!lighting.grade || lighting.daylight !== level) applyPixelWorldLook(lighting, { ...emberLook, daylight:level });
    lighting.rays = rays ? emberLook.rays : 0;
  } else {
    if (lighting.grade) {
      lighting.grade=undefined;
      lighting.bands=5;
      lighting.ink=.87;
    }
    lighting.daylight = level;
    lighting.sun.set(-.89, .37+level*.8, .53-level*.98);
    lighting.rays = rays ? .30 : 0;
  }
}
