import { Box3, Vector3, type BufferGeometry } from 'three';
import { woodlandTag } from '@game-kit/plugin-pixel-world';

export type Sample = { point:Vector3; sway:number; neighbours:Set<Sample> };
export type Island = { nodes:Sample[]; bounds:Box3; open:boolean; vertices:Set<number> };
const order=(a:Sample,b:Sample)=>a.point.x-b.point.x || a.point.y-b.point.y || a.point.z-b.point.z;

// Weld seams by position. Two pieces touching at one tip (e.g. a blade and
// its supporting crown) stay separate unless they share an entire edge.
export function foliageIslands(g:BufferGeometry) {
  const xyz=g.getAttribute('position'), sway=g.getAttribute('sway'), tag=g.getAttribute('surfaceTag');
  const index=g.index;
  const eligible=(i:number)=>tag.getX(i)===woodlandTag.leaf || tag.getX(i)===woodlandTag.tip;
  const ids=new Map<string,number>(), points:Vector3[]=[];
  function corner(i:number) {
    const x=xyz.getX(i),y=xyz.getY(i),z=xyz.getZ(i), key=`${x}/${y}/${z}`;
    let id=ids.get(key);
    if(id===undefined) {id=points.length; ids.set(key,id); points.push(new Vector3(x,y,z));}
    return id;
  }
  const parents:number[]=[], triangles:{indices:number[]; corners:number[]; sides:string[]}[]=[];
  const edges=new Map<string,{owner:number; faces:number}>();
  function root(i:number) {
    while(parents[i]!==i) {parents[i]=parents[parents[i]!]!; i=parents[i]!;}
    return i;
  }
  for(let i=0;i<(index?.count??xyz.count);i+=3) {
    const v=index?index.getX(i):i;
    if(!eligible(v)) continue;
    const indices=[v,index?index.getX(i+1):i+1,index?index.getX(i+2):i+2];
    if(!indices.every(eligible)) continue;
    const vertices=indices.map(corner);
    if(new Set(vertices).size<3) continue;
    const id=triangles.length;
    parents.push(id);
    const sides=vertices.map((a,j)=>{
      const b=vertices[(j+1)%3]!;
      const key=a<b?`${a}/${b}`:`${b}/${a}`;
      const edge=edges.get(key);
      if(edge) {edge.faces++; parents[root(id)]=root(edge.owner);}
      else edges.set(key,{owner:id,faces:1});
      return key;
    });
    triangles.push({indices,corners:vertices,sides});
  }
  const components=new Map<number,Island & {weld:Map<number,Sample>}>();
  triangles.forEach(({indices,corners,sides},i)=>{
    const key=root(i);
    let part=components.get(key);
    if(!part) {
      part={nodes:[],weld:new Map(),bounds:new Box3(),open:false,vertices:new Set()};
      components.set(key,part);
    }
    const {weld,vertices,nodes,bounds}=part;
    if(sides.some(e=>edges.get(e)!.faces===1)) part.open=true;
    const face=corners.map((p,j)=>{
      const vertex=indices[j]!;
      vertices.add(vertex);
      let n=weld.get(p);
      if(!n) {
        n={point:points[p]!,sway:sway.getX(vertex),neighbours:new Set()};
        weld.set(p,n); nodes.push(n); bounds.expandByPoint(n.point);
      }
      return n;
    });
    for(let j=0;j<3;j++) {
      const a=face[j]!, b=face[(j+1)%3]!;
      a.neighbours.add(b); b.neighbours.add(a);
    }
  });
  const islands=Array.from(components.values());
  for(const part of islands) {
    part.nodes.sort(order);
    for(const n of part.nodes) n.neighbours=new Set(Array.from(n.neighbours).sort(order));
  }
  return islands.sort((a,b)=>order(a.nodes[0]!,b.nodes[0]!)||a.nodes.length-b.nodes.length);
}

// Intersect the actual edges with a horizontal plane, including a possible
// single point at the tip of a taper. Interpolate wind in the rest pose.
export function sliceAt(nodes:Sample[],y:number) {
  const slice:Vector3[]=[];
  let wind=0;
  for(const {point:a,sway,neighbours} of nodes) {
    if(a.y===y) {slice.push(a);wind+=sway;continue;}
    if(a.y>y) continue;
    for(const {point:b,sway:end} of neighbours) {
      if(b.y<=y) continue;
      const t=(y-a.y)/(b.y-a.y);
      slice.push(new Vector3().lerpVectors(a,b,t));
      wind+=sway+(end-sway)*t;
    }
  }
  return {slice,wind:wind/slice.length};
}
