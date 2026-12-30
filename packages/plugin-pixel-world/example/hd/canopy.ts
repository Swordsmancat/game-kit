import { BufferAttribute, Vector3, type BufferGeometry } from 'three';

// Consecutive groups of leaf vertices are not necessarily related (two sprays
// can share a tag). Group by actual triangle connectivity, once at planting.
export function prepareCanopy(geometry:BufferGeometry) {
  const xyz=geometry.getAttribute('position'), normal=geometry.getAttribute('normal');
  const index=geometry.getIndex()!, crown=geometry.getAttribute('crownMask');
  const sway=geometry.getAttribute('sway');
  const roots=new Uint32Array(xyz.count);
  for(let i=0; i<roots.length; ++i) roots[i]=i;
  function root(i:number) {
    while(roots[i]!==i) {
      roots[i]=roots[roots[i]!]!;
      i=roots[i]!;
    }
    return i;
  }
  for(let i=0;i<index.count;i+=3) {
    const a=index.getX(i);
    if(!crown.getX(a) || sway.getX(a)===0) continue;
    const first=root(a);
    roots[root(index.getX(i+1))]=first;
    roots[root(index.getX(i+2))]=first;
  }
  const centres=new Map<number,{point:Vector3,axis:Vector3,count:number}>();
  const v=new Vector3();
  for(let i=0;i<xyz.count;++i) {
    if (!crown.getX(i) || sway.getX(i)===0) continue;
    const id=root(i);
    let group=centres.get(id);
    if(!group) {
      group={point:new Vector3(),axis:new Vector3(),count:0};
      centres.set(id,group);
    }
    group.point.add(v.fromBufferAttribute(xyz,i));
    group.axis.add(v.fromBufferAttribute(normal,i));
    ++group.count;
  }
  for(const group of centres.values()) {
    group.point.divideScalar(group.count);
    group.axis.normalize();
  }
  const fan=new BufferAttribute(new Float32Array(xyz.count*3),3);
  for(let i=0;i<xyz.count;++i) {
    const group=centres.get(root(i));
    if(!group) continue;
    // The overhang has its own dark underside. Sweeping leaves inherit the
    // bough direction with a small amount of their authored curl at the edge.
    const top=xyz.getY(i)>=group.point.y;
    v.fromBufferAttribute(normal,i).multiplyScalar(.22).addScaledVector(group.axis,.69);
    v.y+=top?.66:-.72;
    v.normalize();
    fan.setXYZ(i,v.x,v.y,v.z);
  }
  geometry.setAttribute('bough',fan);
}
