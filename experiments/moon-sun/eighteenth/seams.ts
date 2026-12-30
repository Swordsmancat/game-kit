import { BufferGeometry, ShapeUtils, Vector2, Vector3 } from 'three';
import { asset } from './plant';

// A solid split into material slots has an open ring on both sides of a
// joint. Cap only unambiguous, planar, two-material joints for analysis.
// Never close a free edge (including a leaf card) or alter the visible mesh.
export function partition(geometry:BufferGeometry) {
  const pos=geometry.getAttribute('position'),tags=geometry.getAttribute('surfaceTag'),index=geometry.index!;
  const keys=Array.from({length:pos.count},(_,i)=>`${pos.getX(i)}/${pos.getY(i)}/${pos.getZ(i)}`);
  const edges=new Map<string,{inside:number;outside:number}>(),corners=new Map<string,number>();
  for(let t=0;t<index.count;t+=3) {
    const inside=!!tags.getX(index.getX(t));
    for(let j=0;j<3;j++) {
      const i=index.getX(t+j),a=keys[i]!,b=keys[index.getX(t+(j+1)%3)]!;
      if(inside) corners.set(a,i);
      if(a===b) continue;
      const key=a<b?a+' '+b:b+' '+a;
      let edge=edges.get(key);
      if(!edge) edges.set(key,edge={inside:0,outside:0});
      if(inside) edge.inside++;else edge.outside++;
    }
  }
  const links=new Map<string,string[]>();
  function connect(a:string,b:string) {
    const next=links.get(a);
    if(next) next.push(b);else links.set(a,[b]);
  }
  for(const [key,edge] of edges) if(edge.inside===1 && edge.outside===1) {
    const [a,b]=key.split(' ');connect(a!,b!);connect(b!,a!);
  }
  const visited=new Set<string>(),extra:number[]=[];
  let joints=0;
  for(const start of [...links.keys()].sort()) {
    if(visited.has(start)) continue;
    let current=start,previous='';
    const ring:number[]=[];
    while(!visited.has(current)) {
      visited.add(current);
      const neighbours=links.get(current)!;
      if(neighbours.length!==2) break;
      ring.push(corners.get(current)!);
      const [a,b]=neighbours.sort();
      const next=previous===a?b!:a!;
      previous=current;
      current=next;
    }
    if(current!==start || ring.length<3) continue;
    const points=ring.map(i=>new Vector3().fromBufferAttribute(pos,i));
    const origin=points[0]!,x=new Vector3().subVectors(points[1]!,origin).normalize();
    const normal=new Vector3(),edge=new Vector3();
    for(let j=1;j<points.length;j++) {
      points[j]!.sub(origin);
      if(j>1) normal.add(edge.crossVectors(points[j-1]!,points[j]!));
    }
    if(normal.lengthSq()===0) continue;
    origin.setScalar(0);normal.normalize();
    const size=Math.sqrt(points.reduce((max,p)=>Math.max(max,p.lengthSq()),0));
    if(points.some(p=>Math.abs(p.dot(normal))>size*1e-5)) continue;
    const y=new Vector3().crossVectors(normal,x);
    const faces=ShapeUtils.triangulateShape(points.map(p=>new Vector2(p.dot(x),p.dot(y))),[]);
    if(faces.length!==ring.length-2) continue;
    for(const face of faces) for(const i of face) extra.push(ring[i]!);
    joints++;
  }
  if(!joints) return {tree:asset(geometry),joints};
  // Only the index changes. The scratch geometry borrows the source attributes.
  const sections=new BufferGeometry();
  for(const name of ['position','sway','surfaceTag']) sections.setAttribute(name,geometry.getAttribute(name));
  sections.setIndex([...index.array,...extra]);
  return {tree:{geometry,crown:asset(sections).crown},joints};
}
