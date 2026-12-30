import type { Scene, Texture, Vector3 } from 'three';
import type { PixelPaint } from '@game-kit/plugin-pixel-world';

// In metres. The main view looks down the creek towards -Z. Water is y=0.
export const tags = { ground:1, rock:2, bark:3, leaves:4, grass:5, petals:6, timber:7, roof:8, person:9, metal:10, water:11, lantern:12 } as const;
export interface Site {
  scene: Scene;
  paint: PixelPaint;
  height(x:number,z:number):number;
  /** Signed distance across the bank. Positive on dry ground. */
  shore(x:number,z:number):number;
  obstacles: {x:number;z:number;r:number}[];
  textures: Set<Texture>;
}
export interface Walker {
  tip: Vector3;
  pose(x:number,y:number,z:number,yaw:number,elevation:number,side:number,stride:number,moving:boolean,time:number):void;
}
export interface Camp {
  flame:Vector3;
  lamp:Vector3;
  wall:{x:number;y:number;z:number;halfWidth:number;height:number};
  roof:{front:number;ridge:number;peak:number;slope:number;halfDepth:number;halfWidth:number};
}
export function stream(z:number) { return -1.15 + 1.22*Math.sin(.39*z+.5) - .45*Math.cos(.67*z); }
export function width(z:number) { return 1.5+.33*Math.cos(z*.55)+.16*Math.sin(z*.91); }
export function random(seed:number) {
  return () => { seed=(Math.imul(1664525,seed)+1013904223)>>>0; return seed/4294967296; };
}
