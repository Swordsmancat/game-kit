import { woodlandTag, type PixelTerrain, type PixelWorld } from '@game-kit/plugin-pixel-world';
import { BoxGeometry, Color, DodecahedronGeometry, InstancedBufferAttribute, InstancedMesh, Object3D } from 'three';

// Old mile markers from the same order as the arch: a brass lozenge held
// between the lips of a split cap. The outermost ones have lost their crowns.
const markers = [
  { x:-4.8, z:-.88, size:1.09, lean:-.13, full:true },
  { x:-5.91, z:-.57, size:.84, lean:.08, full:false },
  { x:2.47, z:-1.11, size:.85, lean:.04, full:true },
  { x:3.56, z:-1.37, size:.79, lean:-.08, full:false },
  { x:1.94, z:4.35, size:.71, lean:-.18, full:false },
  { x:-3.29, z:5.86, size:.83, lean:.08, full:true },
];

export function waystones(world: PixelWorld, ground: PixelTerrain) {
  const blocks = new InstancedMesh(new BoxGeometry(),world.paint({surfaceTag:'attribute', ink:.8, grain:.63}),markers.length*14);
  const moss = new InstancedMesh(new DodecahedronGeometry(1),world.paint({ink:.35,grain:.44}),markers.length*6);
  const tags = new Uint8Array(blocks.count);
  blocks.geometry.setAttribute('surfaceTag',new InstancedBufferAttribute(tags,1));
  blocks.count = moss.count = 0;
  const transform = new Object3D(), root = new Object3D(), tint = new Color();
  root.add(transform);
  const {stone,brass} = woodlandTag;
  for (const {x,z,size,lean,full} of markers) {
    root.position.set(x,ground.heightAt(x,z)!,z);
    root.rotation.set(0,x<0?.38:-.19,lean);
    root.scale.setScalar(size);
    root.updateMatrixWorld();
    function chip(dx:number,y:number,dz:number,w:number,h:number,d:number,hex:number,tag:number,angle=0) {
      const batch = tag === -1 ? moss : blocks;
      transform.position.set(dx,y,dz); transform.rotation.z=angle;
      transform.scale.set(w,h,d); transform.updateMatrixWorld();
      if (batch===blocks) tags[batch.count]=tag;
      batch.setColorAt(batch.count,tint.setHex(hex));
      batch.setMatrixAt(batch.count++,transform.matrixWorld);
    }
    chip(0,.09,0,.95,.37,.84,0x6f7079,stone);
    chip(0,.34,0,.78,.16,.66,0xbba998,stone);
    chip(0,.51,0,.68,.18,.53,0x888394,stone);
    chip(0,.89,0,.62,.58,.48,0xe7dab9,stone);
    chip(0,1.21,0,.66,.07,.56,0xce843a,brass);
    chip(0,.86,.25,.25,.25,.045,0x295257,0,Math.PI/4);
    chip(0,.86,.28,.12,.12,.025,0xeaae59,brass,Math.PI/4);
    if (full) {
      chip(0,1.37,0,.65,.22,.5,0xd9c9aa,stone);
      chip(0,1.53,0,.91,.135,.76,0x2d5758,0);
      for (const side of [-1,1]) chip(side*.26,1.72,0,.18,.39,.32,0xe5d5ac,stone,-side*.35);
      chip(0,1.89,0,.22,.22,.24,0xffc04a,brass,Math.PI/4);
    }
    for (let i=0;i<6;i++) {
      const high = i<3 && !full;
      chip(.22*Math.cos(2.4*i),high?1.29:.28+.06*(i%3),.29*Math.sin(2.4*i),.22,.13+.04*(i%2),.21,
        i%2 ? 0x669445 : 0x9eaf3b,-1,i*.41);
    }
  }
  world.scene.add(blocks,moss);
  return markers;
}
