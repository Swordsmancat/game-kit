import { BoxGeometry, BufferAttribute, Color, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, ShaderMaterial, Vector3, type BufferGeometry } from 'three';
import type { PixelWorld } from '@game-kit/plugin-pixel-world';
import { role } from '../twelfth/roles';
import { bindPlant } from './plant';

// All distances are between fixed points of the undeformed drawing. An
// occluder can hide a tip but cannot change the priority of its neighbours.
function attributes(geometry:BufferGeometry,count:number,instances=false) {
  const Attribute=instances ? InstancedBufferAttribute : BufferAttribute;
  const group=new Attribute(new Float32Array(count*4),4);
  const peer=new Attribute(new Float32Array(count*4),4);
  geometry.setAttribute('plantGroup',group);
  geometry.setAttribute('plantPeer',peer);
  const tips:Vector3[]=[];
  const delta=new Vector3();
  function accent(start:number,end:number,tip:Vector3,width:number) {
    let distance=Infinity;
    for(const earlier of tips) {
      const d=earlier.distanceToSquared(tip);
      if(d<distance) { distance=d; delta.subVectors(tip,earlier); }
    }
    if(tips.length) for(let j=start;j<end;j++) peer.setXYZW(j,delta.x,delta.y,delta.z,width);
    tips.push(tip);
  }
  return {group,tips,accent};
}

function crowns(g:BufferGeometry) {
  const pos=g.getAttribute('position'),norm=g.getAttribute('normal'),sway=g.getAttribute('sway');
  const parts=g.getAttribute('brushPart'),mask=g.getAttribute('crownMask');
  const {group,tips,accent}=attributes(g,pos.count);
  // Both crown generators start a closed fan with its downward pole and
  // raised crest. Its disconnected shoulder sprays and pendants belong to
  // that fan up to the next pole or woody fork. Leave custom autumn paint.
  let id=0;
  for(let i=0;i<pos.count;) {
    if(!mask.getX(i) || !sway.getX(i) || norm.getY(i)>-.999 || parts.getX(i)!==role.leaves) {i++;continue;}
    const base=i,top=i+1,axisX=norm.getX(top),axisZ=norm.getZ(top);
    const rise=pos.getY(top)-pos.getY(base);
    id=id%255+1;
    tips.length=0;
    while(i<pos.count && sway.getX(i)>0 && mask.getX(i) && (i===base || norm.getY(i)>-.999)) {
      const first=i, island=parts.getY(i);
      const spray=first!==base && norm.getY(first)>.59;
      let peak=i;
      do {
        const level=(pos.getY(i)-pos.getY(base))/rise;
        if(pos.getY(i)>pos.getY(peak)) peak=i;
        group.setXYZW(i,id,level+(spray?.25:0),axisX,axisZ);
        ++i;
      } while(i<pos.count && parts.getY(i)===island);
      if(first===base || spray) accent(first,i,new Vector3().fromBufferAttribute(pos,peak),rise*.19);
    }
  }
}

function meadow(g:BufferGeometry) {
  const pos=g.getAttribute('position');
  const {group,accent}=attributes(g,pos.count);
  // Seven blades per planted root. Each blade is a four-corner base and a
  // tip. The local separation rotates and scales with the instance matrix.
  for(let i=0;i<pos.count;i+=5) {
    for(let j=i;j<i+5;j++) group.setXYZW(j,1,pos.getY(j)/pos.getY(i+4),0,0);
    accent(i,i+5,new Vector3().fromBufferAttribute(pos,i+4),.064);
  }
}

function sorrel(g:BufferGeometry) {
  const pos=g.getAttribute('position'),rgb=g.getAttribute('color');
  const {group,accent,tips}=attributes(g,pos.count);
  const paint=new Color();
  let root=-1,id=0;
  // Each folded leaf of the paving batch consists of two triangles, sharing
  // a root and a tip. The flower's separate pink petals are never included.
  for(let i=0;i+5<pos.count;i+=3) {
    const swatch=paint.fromBufferAttribute(rgb,i).getHex();
    if(swatch!==0x95bb65 && swatch!==0x46785d && swatch!==0x395958) continue;
    if(root<0 || pos.getX(i)!==pos.getX(root) || pos.getZ(i)!==pos.getZ(root)) {
      root=i; id=id%255+1; tips.length=0;
    }
    const height=pos.getY(i+1)-pos.getY(i);
    for(let j=i;j<i+6;j++) group.setXYZW(j,id,(pos.getY(j)-pos.getY(i))/height,0,0);
    accent(i,i+6,new Vector3().fromBufferAttribute(pos,i+1),height*.35);
    i+=3;
  }
}

// The shelf builder splits normals at every edge. Recover shared stone IDs
// by welding the touching corners of adjacent cut faces, not by proximity.
function ledges(g:BufferGeometry) {
  const pos=g.getAttribute('position'),parts=g.getAttribute('brushPart');
  const {group}=attributes(g,pos.count);
  const corners=new Map<string,number>(),ids=new Map<number,number>();
  const parents=new Uint32Array(pos.count),index=g.getIndex()!;
  function root(id:number) {
    while(parents[id]!==id) id=parents[id]!;
    return id;
  }
  for(let i=0;i<pos.count;i++) {
    if(parts.getX(i)!==role.stone) continue;
    const key=`${pos.getX(i)},${pos.getY(i)},${pos.getZ(i)}`;
    parents[i]=corners.get(key)??i;
    corners.set(key,parents[i]!);
  }
  for(let i=0;i<index.count;i+=3) {
    const v=index.getX(i);
    if(parts.getX(v)!==role.stone) continue;
    const a=root(v);
    parents[root(index.getX(i+1))]=a;
    parents[root(index.getX(i+2))]=a;
  }
  for(let i=0;i<pos.count;i++) {
    if(parts.getX(i)!==role.stone) continue;
    const id=root(i);
    if(!ids.has(id)) ids.set(id,1+ids.size%255);
    group.setX(i,ids.get(id)!);
  }
}

function reeds(mesh:InstancedMesh) {
  const g=mesh.geometry,parts=g.getAttribute('brushPart');
  const matrix=new Matrix4(), centre=new Vector3(),foot=new Vector3();
  const {group,accent,tips}=attributes(g,mesh.count,true);
  // The first blade is planted on the clump axis. Later blades spiral out
  // to radius .526 m. The separate cylindrical stems and seed heads stay intact.
  let id=192;
  for(let i=0;i<mesh.count;i++) {
    if(parts.getX(i)!==role.reed) continue;
    mesh.getMatrixAt(i,matrix);
    foot.setFromMatrixPosition(matrix);
    if(!tips.length || Math.hypot(foot.x-centre.x,foot.z-centre.z)>.54) {
      centre.copy(foot); tips.length=0; id++;
    }
    group.setXYZW(i,id,0,foot.x-centre.x,foot.z-centre.z);
    accent(i,i+1,new Vector3(0,.5,0).applyMatrix4(matrix),.07);
  }
}

export function groupSurfaces(world:PixelWorld) {
  const materials=new Set<ShaderMaterial>();
  world.scene.traverse(node=>{
    if(!(node instanceof Mesh) || !(node.material instanceof ShaderMaterial)) return;
    const g=node.geometry;
    if(g.hasAttribute('crownMask')) crowns(g);
    else if(g.hasAttribute('rootSlope')) meadow(g);
    else if(g.hasAttribute('drawing') && !(node instanceof InstancedMesh)) sorrel(g);
    else if(node instanceof InstancedMesh && g instanceof BoxGeometry && g.hasAttribute('brushPart')) reeds(node);
    else if(!(node instanceof InstancedMesh) && g.index && g.hasAttribute('brushPart') && node.material.side===DoubleSide && !node.material.defines.BREEZE && !node.material.defines.SURFACE_TAG && !g.hasAttribute('skinIndex')) ledges(g);
    else return;
    materials.add(node.material);
  });
  // The shared masonry and shoreline materials also draw unmarked instances.
  // Supply real zero attributes so their VAOs never inherit a constant value.
  world.scene.traverse(node=>{
    if(!(node instanceof Mesh) || !materials.has(node.material) || node.geometry.hasAttribute('plantGroup')) return;
    const g=node.geometry;
    const count=node instanceof InstancedMesh ? node.count : g.getAttribute('position').count;
    const zero=new (node instanceof InstancedMesh ? InstancedBufferAttribute : BufferAttribute)(new Uint8Array(count*4),4);
    g.setAttribute('plantGroup',zero);
    g.setAttribute('plantPeer',zero);
  });
  for(const material of materials) bindPlant(material,world);
}
