import { BufferAttribute, CylinderGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Vector3 } from 'three';
import { paveSteps as pave, type PavingGuides } from '../eighth/steps';
import { role } from '../twelfth/roles';
import { drawings, region, type Drawing, type Line, type Rail } from './regions';
type Span={start:number;end:number;part:number;id:number};
const westOnly=new URLSearchParams(location.search).get('west')==='1';

// Only the study's entry to the existing set builder supplies guides. No
// second copy of its triangulation, lamp layout, cut corners or broken arcs.
export function paveSteps(...args:Parameters<typeof pave>) {
  const [world,valley,fixtures]=args;
  const west=fixtures.find(({id})=>id==='pond-west')!.light;
  const lines:Line[]=[], rails:Rail[]=[], spans:Span[]=[];
  drawings.set(world.scene,{lines,rails});
  let owner=0,railId=0;
  const guide:PavingGuides={
    flag(start,end,rim,lip,height) {
      let x=0,z=0;
      for(const [u,v] of rim) { x+=u; z+=v; }
      x/=rim.length; z/=rim.length;
      if(westOnly && Math.hypot(x-west.x,z-west.z)>1.58) return;
      const id=++owner;
      // Each side is a quad, then the bevel quads, then the top fan.
      const side=start+6*rim.length,top=side+6*rim.length;
      spans.push({start,end:side,part:region.side,id},{start:side,end:top,part:region.bevel,id},
        {start:top,end,part:region.top,id});
      const points=lip.map(([u,v])=>new Vector3(u,height,v));
      for(let i=0;i<points.length;i++) {
        const a=points[i]!, b=points[(i+1)%points.length]!;
        // The bevel itself already separates the other sides. Keep the cut
        // corner and the longer sky-facing edges, including the inward fan.
        const sky=(b.x-a.x)*.56-(b.z-a.z);
        if(sky>.08) lines.push({a,b,id,part:region.top,accent:true});
      }
    },
    arc(from,to,top,polar) {
      if(westOnly) return;
      railId=++owner;
      // Both tracks share the same angular samples, including the endpoints.
      // At maximum zoom successive projected points are < 1/2 pixel apart.
      const steps=Math.ceil((to-from)*12);
      function track(r:number) {
        return Array.from({length:steps+1},(_,i)=>{
          const [x,z]=polar(r,from+(to-from)*i/steps);
          return new Vector3(x,top(x,z),z);
        });
      }
      rails.push({id:railId,inside:track(1.25),outside:track(1.65),from,to});
    },
    span(start,end,part) {
      if(part==='flute') spans.push({start,end,part:region.flute,id:++owner});
      else if(!westOnly) spans.push({start,end,part:region[part],id:railId});
    },
    bind(g) {
      const pos=g.getAttribute('position');
      const data=new BufferAttribute(new Float32Array(pos.count*4),4);
      for(const {start,end,id,part} of spans) {
        if(part===region.flute && westOnly && Math.hypot(pos.getX(start)-west.x,pos.getZ(start)-west.z)>.5) continue;
        // Both triangles of a tick must make the same LOD decision. Use
        // the authored long side, never a per-fragment radial estimate.
        let x=0,z=0;
        if(part===region.minor || part===region.half) {
          x=pos.getX(start+2)-pos.getX(start); z=pos.getZ(start+2)-pos.getZ(start);
        }
        for(let i=start;i<end;i++) data.setXYZW(i,part,id,x,z);
      }
      g.setAttribute('drawing',data);
    },
  };
  pave(world,valley,fixtures,guide);
}

// Read the eight actual eave corners through each instance matrix. Lamp
// glass and the moving hand light never participate in stroke ownership.
export function lampGuides(mesh:InstancedMesh, lamps:Parameters<typeof pave>[2], plan:Drawing) {
  const g=mesh.geometry,parts=g.getAttribute('brushPart');
  if(!parts) return;
  const matrix=new Matrix4(),center=new Vector3();
  let data:InstancedBufferAttribute|undefined;
  for(let i=0;i<mesh.count;i++) {
    const r=parts.getX(i);
    const part=r===role.shade ? region.roof : r===role.metal ? region.trim
      : r===role.post ? region.post : r===role.stone && g instanceof CylinderGeometry ? region.foot : 0;
    if(!part) continue;
    mesh.getMatrixAt(i,matrix);
    matrix.premultiply(mesh.matrixWorld);
    center.setFromMatrixPosition(matrix);
    const lamp=lamps.find(({id,light})=>(westOnly ? id==='pond-west' : id.startsWith('pond-')) &&
      Math.hypot(light.x-center.x,light.z-center.z)<.27);
    if(!lamp) continue;
    data??=new InstancedBufferAttribute(new Float32Array(mesh.count*4),4);
    const id=parts.getY(i);
    data.setXYZW(i,part,id,0,0);
    if(!(g instanceof CylinderGeometry) || part===region.post) continue;
    const pos=g.getAttribute('position'), n=g.parameters.radialSegments;
    const bottom=g.parameters.radiusBottom>g.parameters.radiusTop;
    const offset=bottom?n+1:0;
    const ring=Array.from({length:n},(_,k)=>new Vector3().fromBufferAttribute(pos,k+offset).applyMatrix4(matrix));
    for(let k=0;k<n;k++) {
      const a=ring[k]!,b=ring[(k+1)%n]!;
      plan.lines.push({a,b,id,part,accent:(b.z-a.z)*.54-(b.x-a.x)>0});
    }
  }
  if(data) g.setAttribute('drawing',data);
}
