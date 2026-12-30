import { Box3, Vector3, type BufferGeometry } from 'three';
import { foliageIslands, sliceAt, type Island } from './islands';

export type Dab={centre:Vector3; width:number; height:number; tone:number; wind:number;
  seed:number; axis:Vector3; group:number; end?:Vector3; tipWind:number};
export type Crown=ReturnType<typeof compileCrown>;

// All lengths are local. The same stamps survive translation, instancing,
// rotation about the trunk and reordering the source triangles.
export function compileCrown(geometry:BufferGeometry) {
  const islands=foliageIslands(geometry);
  const volume=new Box3();
  for(const part of islands) volume.union(part.bounds);
  const width=volume.getSize(new Vector3());
  const unit=Math.max(width.x,width.z,width.y)/3;
  const centre=volume.getCenter(new Vector3());
  const marks:Dab[]=[], selected=new Uint8Array(geometry.getAttribute('position').count);
  let solids=0,trails=0,group=0;
  function paint({nodes,bounds,open,vertices}:Island) {
    const size=bounds.getSize(new Vector3()), span=Math.max(size.x,size.z);
    if(!span || !size.y) return;
    const origin=bounds.getCenter(new Vector3());
    const axis=new Vector3(origin.x-centre.x,0,origin.z-centre.z);
    if(axis.lengthSq()<1e-10) axis.set(0,0,1);
    axis.normalize();
    group++;
    let count=0;
    function dab(p:Vector3,w:number,h:number,tone:number,wind:number,end?:Vector3,tipWind=0) {
      const seed=(group*.381966+count++*.618034)%1;
      marks.push({centre:p,width:w,height:h,tone,wind,seed,axis,group,end,tipWind});
    }
    if(open) {
      // Horizontal sprays are small accents. A dangling ribbon must be
      // open, upright, and taper away from its higher attachment point.
      if(size.y<span*.69 || nodes.length<5) return;
      const n=Math.max(2,Math.ceil(size.y/(unit*.255)));
      const root=sliceAt(nodes,bounds.max.y);
      if(root.slice.length>2) return;
      let p=new Box3().setFromPoints(root.slice).getCenter(new Vector3()),w=root.wind;
      for(let i=0;i<n;i++) {
        const t=i/n;
        const {slice,wind}=sliceAt(nodes,i===n-1?bounds.min.y:bounds.max.y-size.y*(i+1)/n);
        const q=new Box3().setFromPoints(slice).getCenter(new Vector3());
        const radius=(1.-.6*t)*Math.min(span*.43,.112*unit);
        if(i===0) dab(p,radius*1.23,radius*.87,1.61,w);
        dab(p,radius,0,-(1.44+.32*Math.cos(i+group)+.21*t),w,q,wind);
        p=q;w=wind;
      }
      trails++;
    } else {
      // A pair of opposing fans exposes an ordered rim via adjacency. For
      // general solids sample horizontal sections instead. Both provide
      // exactly the same kind of centre, cover and scalloped margin.
      const poles=nodes.filter(n=>n.neighbours.size>=Math.max(6,nodes.length*.36));
      const first=poles[0]??nodes[0]!;
      const lower=poles.reduce((a,b)=>a.point.y<b.point.y?a:b,first);
      const upper=poles.reduce((a,b)=>a.point.y>b.point.y?a:b,first);
      const fan=poles.length===2 && upper.point.y-lower.point.y>size.y*.75;
      const layers=fan?1:Math.max(2,Math.ceil(2.5*size.y/span));
      const sectorCount=12;
      for(let layer=0;layer<layers;layer++) {
        const t=(layer+.5)/layers;
        const {slice,wind}=fan ? {slice:nodes.filter(n=>lower.neighbours.has(n)).map(n=>n.point),wind:upper.sway} :
          sliceAt(nodes,bounds.min.y+size.y*t);
        const box=new Box3().setFromPoints(slice);
        const c=fan?upper.point:box.getCenter(new Vector3());
        const ext=box.getSize(new Vector3());
        const radius=fan?(upper.point.y-lower.point.y):Math.max(ext.x,ext.z)*.5;
        if(radius<=0) continue;
        const lift=Math.min(.62,Math.max(-.4,(c.y-centre.y)*.58/unit));
        const light=2.68+lift-.41*axis.x;
        const core=c.clone();
        if(fan) core.y-=.37*radius;
        dab(core,radius*.68,fan?radius*.47:Math.max(radius*.46,size.y*.63/layers),light-.24,wind);
        const ring:Array<Vector3|undefined>=new Array(sectorCount);
        for(const p of slice) {
          const dx=p.x-c.x,dz=p.z-c.z;
          const a=Math.atan2(dz,dx)*sectorCount/(2*Math.PI);
          const k=(Math.round(a)+sectorCount)%sectorCount;
          const old=ring[k];
          if(!old || dx*dx+dz*dz>(old.x-c.x)**2+(old.z-c.z)**2) ring[k]=p;
        }
        ring.forEach((p,i)=>{
          if(!p) return;
          const r=radius*(.234+.121*((i*7+group*3)%11)/10);
          const shoulder=p.clone().lerp(c,.17);
          dab(shoulder,r,r*.65,light-.88+.25*Math.cos(i*1.73),wind);
          if(i%2===0) {
            const tip=p.clone().lerp(c,.49);
            tip.y=fan?c.y-.15*radius:tip.y+.16*radius;
            dab(tip,r*1.08,r*.74,light+.47+.35*Math.cos(i+group),wind+.06);
          }
        });
      }
      if(!count) return;
      solids++;
    }
    for(const i of vertices) selected[i]=1;
  }
  for(const part of islands) paint(part);
  return {marks,selected,solids,trails};
}
