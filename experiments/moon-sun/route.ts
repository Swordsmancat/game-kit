import type { PixelWorld } from '@game-kit/plugin-pixel-world';
import type { createGrove } from '../../packages/plugin-pixel-world/example/grove';

export type Grove = ReturnType<typeof createGrove>;
export type Version = 0 | 1 | 2 | 3;
export const fps = 24;
export const frames = 6 * fps;
export const strike = 84;

export function setLight(world: PixelWorld, night: boolean) {
  const light = world.lighting;
  const strength = night ? 0 : .83;
  light.daylight = strength;
  light.sun.set(-.89, .37 + strength * .8, .53 - strength * .98);
  light.rays = .30;
}

const ease = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t);

/** Absolute sampling keeps pose, lamps, sun, and camera identical even after a direct seek. */
export function stage(world: PixelWorld, grove: Grove, frame: number) {
  const { view } = world;
  const { ranger, terrain } = grove;
  const p = ranger.root.position;
  const walk = Math.max(0, Math.min(1, (frame-6)/36));
  const turn = ease((frame-42)/36);
  const wide = ease((frame-107)/33);
  p.z = 2.15 - 3.92*walk;
  p.x = -1.3 + 1.85*Math.sin((p.z+2)*.39) - .128* (1-walk);
  if (walk === 0) p.x = .42;
  p.y = terrain.heightAt(p.x,p.z)!;
  ranger.root.rotation.y = .12 - (Math.PI-.12)*ease(frame/8) + .58*walk + 2.31*ease((frame-42)/15);
  view.x = (p.x-.42)*.8 - .32*turn;
  view.y = 1.45 + p.y*.9 + .43*turn;
  view.z = p.z - 2.15 + .86*walk;
  view.yaw = .47 - .77*turn;
  view.elevation = .56 - .14*turn + .16*wide;
  view.pixelsPerMetre = 20 + 6*turn - 10*wide;
  return {time: frame / fps, moving: walk > 0 && walk < 1, attack: (frame-strike)/fps};
}

export function draw(grove: Grove, pose: ReturnType<typeof stage>) {
  const {time, moving, attack} = pose;
  grove.ranger.update(time, moving, attack);
  grove.draw(time);
}
