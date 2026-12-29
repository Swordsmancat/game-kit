import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Mesh, type ShaderMaterial } from 'three';
import { woodlandTag } from '@game-kit/plugin-pixel-world';

export type Point = [x:number, z:number];
export type Relief = (x:number,z:number)=>number;
const dark = 0x242037;

// Outlines run clockwise on the map (+Z down). Flat faces preserve the breaks
// between a wet tread, its bevel and the darker course visible at the waterline.
export function carving() {
  const xyz:number[]=[], rgb:number[]=[], tags:number[]=[];
  const tint = new Color();
  function vertex([x,z]:Point, y:number, tag:number) {
    xyz.push(x,y,z);
    rgb.push(tint.r,tint.g,tint.b);
    tags.push(tag);
  }
  function face(rim:Point[], top:Relief, color:number, tag=0) {
    tint.setHex(color);
    const a=rim[0]!, y=top(...a);
    for (let i=1;i<rim.length-1;i++) {
      const b=rim[i]!, c=rim[i+1]!;
      vertex(a,y,tag); vertex(c,top(...c),tag); vertex(b,top(...b),tag);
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
    sides(rim,rim,()=>height-depth,bevel,0x393753);
    sides(rim,lip,bevel,()=>height,wet ? 0x989296 : 0x544556,wet ? woodlandTag.stone : 0);
    face(lip,()=>height,color,wet ? woodlandTag.stone : 0);
  }
  function mesh(material: ShaderMaterial) {
    const geo=new BufferGeometry();
    geo.setAttribute('position',new Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new Float32BufferAttribute(rgb,3));
    geo.setAttribute('surfaceTag',new BufferAttribute(new Uint8Array(tags),1));
    geo.computeVertexNormals();
    return new Mesh(geo,material);
  }
  return {face,plate,flag,mesh};
}
