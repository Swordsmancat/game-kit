import { BoxGeometry, Color, CylinderGeometry, DodecahedronGeometry, InstancedBufferAttribute, InstancedMesh, Object3D, TorusGeometry, type BufferGeometry, type ShaderMaterial } from 'three';
import { woodlandTag, type PixelWorld } from '@game-kit/plugin-pixel-world';

export function stream(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Static parts share a pigment and transform buffer per primitive. Brass and
// limestone are real woodland categories; no material matching by colour.
type Stamp = (tint:number, x:number,y:number,z:number, w:number,h:number,d:number,
  tag?:number, tilt?:number, yaw?:number, pitch?:number) => void;
export interface Palette {
  limestone: number; brass: number;
  box: Stamp; drum: Stamp; bell: Stamp; pebble: Stamp; hoop: Stamp;
  slabs(material:ShaderMaterial): Stamp;
  finish(): void;
}
export function palette(world: PixelWorld): Palette {
  const pigment = world.paint({ surfaceTag:'attribute', grain:.42, ink:.61 });
  const limestone = woodlandTag.stone, brass = woodlandTag.brass;
  const transform = new Object3D(), color = new Color();
  const batches: (()=>void)[] = [];
  function shape(geometry: BufferGeometry, material = pigment) {
    const data: number[] = [], rgb: number[] = [], tags: number[] = [];
    batches.push(() => {
      const mesh = new InstancedMesh(geometry, material, tags.length);
      mesh.instanceMatrix.array.set(data);
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(rgb),3);
      if (material === pigment) geometry.setAttribute('surfaceTag',new InstancedBufferAttribute(new Uint8Array(tags),1));
      world.scene.add(mesh);
    });
    return (tint:number, x:number,y:number,z:number, w:number,h:number,d:number,
      tag=0, tilt=0, yaw=0, pitch=0) => {
      transform.position.set(x,y,z);
      transform.scale.set(w,h,d);
      transform.rotation.set(pitch,yaw,tilt,'YXZ');
      transform.updateMatrix();
      data.push(...transform.matrix.elements);
      color.setHex(tint);
      rgb.push(color.r,color.g,color.b);
      tags.push(tag);
    };
  }
  const box = shape(new BoxGeometry());
  const drum = shape(new CylinderGeometry(.5,.5,1,8));
  const bell = shape(new CylinderGeometry(.17,.5,1,8));
  const pebble = shape(new DodecahedronGeometry(.5));
  const hoop = shape(new TorusGeometry(.45,.052,5,24));
  function slabs(material:ShaderMaterial) { return shape(new BoxGeometry(),material); }
  return {limestone,brass,box,drum,bell,pebble,hoop,slabs,finish:()=>batches.forEach(build=>build())};
}
