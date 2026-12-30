import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Mesh, type ShaderMaterial } from 'three';
import { woodlandTag } from '@game-kit/plugin-pixel-world';

export type Point = [x:number, z:number];
export type Relief = (x:number,z:number)=>number;
const dark = 0x242037;

// Outlines run clockwise on the map (+Z down). Flat faces preserve the breaks
// between a wet tread, its bevel and the darker course visible at the waterline.
export type FlagGuide = (start:number,end:number,rim:Point[],lip:Point[],height:number)=>void;
export function carving(dryStone = 0, onFlag?:FlagGuide) {
  const xyz:number[]=[], rgb:number[]=[], tags:number[]=[];
  const tint = new Color();
  function vertex([x,z]:Point, y:number, tag:number, gain=1) {
    xyz.push(x,y,z);
    rgb.push(tint.r*gain,tint.g*gain,tint.b*gain);
    tags.push(tag);
  }
  function face(rim:Point[], top:Relief, color:number, tag=0, gains?:readonly number[]) {
    tint.setHex(color);
    const a=rim[0]!, y=top(...a);
    for (let i=1;i<rim.length-1;i++) {
      const b=rim[i]!, c=rim[i+1]!;
      vertex(a,y,tag,gains?.[0]); vertex(c,top(...c),tag,gains?.[i+1]); vertex(b,top(...b),tag,gains?.[i]);
    }
  }
  function sides(rim:Point[], lip:Point[], bottom:Relief, top:Relief, color:number, tag=0) {
    tint.setHex(color);
    for (let i=0;i<rim.length;i++) {
      const j=(i+1)%rim.length, a=rim[i]!, b=rim[j]!, c=lip[j]!, d=lip[i]!;
      vertex(a,bottom(...a),tag); vertex(d,top(...d),tag); vertex(c,top(...c),tag);
      vertex(c,top(...c),tag); vertex(b,bottom(...b),tag); vertex(a,bottom(...a),tag);
    }
  }
  function plate(outline:Point[], top:Relief, thickness:number, color:number, tag=0, edge=dark) {
    face(outline,top,color,tag);
    sides(outline,outline,(x,z)=>top(x,z)-thickness,top,edge);
  }
  function flag(rim:Point[], height:number, color:number, depth:number, wet=true) {
    let x=0,z=0;
    for (const [u,v] of rim) { x+=u; z+=v; }
    x/=rim.length; z/=rim.length;
    const lip:Point[]=rim.map(([u,v])=>[u+(x-u)*.115,v+(z-v)*.115]);
    const bevel=()=>height-.042;
    const start=tags.length;
    sides(rim,rim,()=>height-depth,bevel,0x393753);
    const tag=wet ? woodlandTag.stone : dryStone;
    sides(rim,lip,bevel,()=>height,wet ? 0x989296 : 0x544556,tag);
    face(lip,()=>height,color,tag);
    onFlag?.(start,tags.length,rim,lip,height);
  }
  function mesh(material: ShaderMaterial) {
    const geo=new BufferGeometry();
    geo.setAttribute('position',new Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new Float32BufferAttribute(rgb,3));
    geo.setAttribute('surfaceTag',new BufferAttribute(new Uint8Array(tags),1));
    geo.computeVertexNormals();
    return new Mesh(geo,material);
  }
  return {face,plate,flag,mesh,get count(){return tags.length;}};
}
