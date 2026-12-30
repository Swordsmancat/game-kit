import { BufferAttribute, Color, DoubleSide, InstancedBufferAttribute, InstancedMesh, Mesh, SkinnedMesh,
  type BufferGeometry, type ShaderMaterial } from 'three';
import { role } from '../../src/brush/roles';

// Piece IDs only need to distinguish neighbours in a draw. The third byte is
// the piece's shared pigment value, in display space, before point lighting.
const piece=(id:number)=>1+id%255;
const tint=new Color();
function costume(mesh:SkinnedMesh) {
  const g=mesh.geometry;
  const colors=g.getAttribute('color'), joints=g.getAttribute('skinIndex');
  const bytes=new Uint8Array(colors.count*3);
  const parts=new BufferAttribute(bytes,3);
  // The face inset and the hood share a joint. The eyes and brow are attached
  // to its parent. The pigment keys below belong to the authored costume batch.
  const paints=new Uint32Array(colors.count);
  let hood=-1;
  for(let i=0;i<colors.count;i++) {
    paints[i]=tint.fromBufferAttribute(colors,i).getHex();
    if(paints[i]===0xffb276) hood=joints.getX(i);
  }
  const head=mesh.skeleton.bones[hood]?.parent;
  for(let i=0;i<colors.count;i++) {
    const joint=joints.getX(i), paint=paints[i]!;
    const r=hood<0 ? role.sword : mesh.skeleton.bones[joint]===head ? (paint===0x102338 || paint===0xffebaf ? role.eyes : role.face)
      : paint===0xffb276 ? role.face : paint===0x462331 ? role.lining
      : paint===0xd68835 ? role.metal : paint===0xffebaf || paint===0xffc448 ? role.trim
      : joint===hood ? (paint===0x102338 ? role.lining : role.hood)
      : paint===0x72362a || paint===0x102338 ? role.body : role.cloth;
    parts.setXYZ(i,r,piece(joint),0);
  }
  g.setAttribute('brushPart',parts);
}

function instances(mesh:InstancedMesh) {
  const g=mesh.geometry, tags=g.getAttribute('surfaceTag');
  if(!tags) return;
  const attr=new InstancedBufferAttribute(new Uint8Array(mesh.count*3),3);
  for(let i=0;i<mesh.count;i++) {
    const tag=tags.getX(i);
    // Use the original instance swatches before any lamp gain or weather tint.
    mesh.getColorAt(i,tint);
    const paint=tint.getHex();
    const r=tag===1 ? role.stone : tag===2 ? role.metal
      : paint===0x463845 || paint===0x883b2e || paint===0x71412c || paint===0x6d4238 ? role.post
      : paint===0x175262 || paint===0x26545a || paint===0x99412a ? role.shade
      : paint===0x4c9565 || paint===0xbac855 || paint===0x94943e || paint===0xb8532c ? role.reed
      : paint===0x963b35 ? role.cloth : role.plain;
    attr.setXYZ(i,r,piece(i),0);
  }
  g.setAttribute('brushPart',attr);
}

// Indexed boughs share vertices. Carved flags duplicate vertices at bevels and
// seams, so weld equal positions for grouping without changing rendered normals.
function islands(g:BufferGeometry,crown:boolean,bank:boolean) {
  const pos=g.getAttribute('position'), rgb=g.getAttribute('color'), tags=g.getAttribute('surfaceTag');
  const index=g.getIndex(), sway=g.getAttribute('sway');
  const parent=new Uint32Array(pos.count);
  const first=new Map<string,number>();
  for(let i=0;i<pos.count;i++) {
    parent[i]=i;
    if(!index) {
      const key=`${pos.getX(i)},${pos.getY(i)},${pos.getZ(i)}`;
      const j=first.get(key);
      if(j===undefined) first.set(key,i); else parent[i]=j;
    }
  }
  function root(i:number) {
    while(parent[i]!==i) {
      parent[i]=parent[parent[i]!]!;
      i=parent[i]!;
    }
    return i;
  }
  for(let i=0;i<(index?.count??pos.count);i+=3) {
    const a=root(index ? index.getX(i) : i);
    parent[root(index ? index.getX(i+1) : i+1)]=a;
    parent[root(index ? index.getX(i+2) : i+2)]=a;
  }
  const groups=new Map<number,{id:number;sum:number;count:number}>();
  const parts=new BufferAttribute(new Uint8Array(pos.count*3),3);
  for(let i=0;i<pos.count;i++) {
    const j=root(i);
    let group=groups.get(j);
    if(!group) {
      group={id:piece(groups.size),sum:0,count:0}; groups.set(j,group);
    }
    const tag=tags?.getX(i)??0;
    tint.fromBufferAttribute(rgb,i);
    const paint=tint.getHex();
    let r:number;
    if(crown) {
      r=tag===3 || tag===4 ? role.leaves : sway.getX(i)===0 ? role.bark : role.plain;
    } else if(bank) {
      r=paint===0x856549 || paint===0x674744 || paint===0x392c39 ? role.bark
        : tint.g>tint.r*1.28 ? role.grass : role.stone;
    } else {
      r=tag===1 ? role.stone : tag===2 ? role.copper
        : paint===0xffdf83 || paint===0xf3ab50 ? role.inlay
        : paint===0x257174 || paint===0x427874 ? role.shade
        : tint.g>tint.r*1.35 ? role.grass : paint===0x242037 ? role.lining : role.stone;
    }
    parts.setXY(i,r,group.id);
    group.sum+=.25*tint.r+.64*tint.g+.11*tint.b; group.count++;
  }
  for(let i=0;i<pos.count;i++) {
    const group=groups.get(root(i))!;
    parts.setZ(i,Math.round(255*Math.sqrt(group.sum/group.count)));
  }
  g.setAttribute('brushPart',parts);
}

export function labelPieces(mesh:Mesh,material:ShaderMaterial) {
  const g=mesh.geometry;
  if(mesh instanceof SkinnedMesh) costume(mesh);
  else if(mesh instanceof InstancedMesh) instances(mesh);
  else if(g.hasAttribute('crownMask')) islands(g,true,false);
  else if(material.defines.TAG_ATTRIBUTE && !g.index) islands(g,false,false);
  else if(material.side===DoubleSide && !material.defines.BREEZE && !material.defines.SURFACE_TAG && g.index && g.hasAttribute('color')) islands(g,false,true);
}
