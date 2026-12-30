import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

interface Piece {
  name:string; id:number; material:number; vertices:number[]; faces:number[];
}
type Triple=[number,number,number];
interface LampSource {
  width:number; height:number; ppm:number; crop:[number,number]; origin:[number,number];
  sun:Triple; lamp:Triple; camera:Triple; pieces:Piece[]; hues:string[];
  day:Record<string,number[][]>; night:Record<string,number[][]>;
  on:string; off:string;
}

// esbuild embeds the output of export.py. Neither live renderer loads reference images.
declare const __QUAY__: LampSource;
export const source=__QUAY__;
export type View={yaw:number; elevation:number; powered:boolean};
const {camera,origin,crop,width,height,ppm}=source;
export const initial:View={yaw:Math.atan2(camera[0],camera[2]),elevation:Math.asin(camera[1]),powered:true};
const u=(crop[0]+width/2-origin[0])/ppm;
const v=(crop[1]+height/2-origin[1])/ppm;
export const focus=new Vector3((u+2*v)/Math.SQRT2,0,(2*v-u)/Math.SQRT2);

export function geometry(part:Piece) {
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(part.vertices,3));
  g.setIndex(part.faces);
  const flat=g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}
