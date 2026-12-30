import type { Scene, Vector3 } from 'three';

export type Line={a:Vector3;b:Vector3;id:number;part:number;accent:boolean};
export type Rail={id:number;inside:Vector3[];outside:Vector3[];from:number;to:number};
export type Drawing={lines:Line[];rails:Rail[]};
export const drawings=new WeakMap<Scene,Drawing>();

export const feature={regions:1<<14, edges:1<<15, paths:1<<16, detail:1<<17, anchor:1<<18} as const;
// The low four bits of the existing category byte still select the original
// paint ramp. Only rigid study surfaces (tags 0, 1, 2) use the upper bits.
export const region={
  side:1, bevel:2, top:3, bed:4, inner:5, outer:6, hour:7, half:8, minor:9,
  flute:10, roof:11, trim:12, post:13, foot:14,
} as const;
export const constants=[...Object.entries(feature),...Object.entries(region)]
  .map(([key,n])=>`const int S_${key}=${n};`).join('\n');
