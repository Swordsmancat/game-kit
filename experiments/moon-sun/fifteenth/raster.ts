import { Matrix4, Vector3, type OrthographicCamera } from 'three';
import { feature, region, type Drawing, type Rail } from './regions';

// Coordinates include the one-cell guard band. Each returned point is a
// candidate, not a visible pixel. The depth and ownership tests happen later.
export function rasterizer(plan:Drawing,width:number,height:number) {
  const viewport=new Matrix4().set(width/2,0,0,width/2, 0,height/2,0,height/2, 0,0,.5,.5, 0,0,0,1);
  const matrix=new Matrix4(),last=new Matrix4().makeScale(0,0,0);
  const a=new Vector3(), b=new Vector3();
  let capacity=0, longest=0, used=0, previous=-1;
  // Every emitted sample advances a major-axis cell. The viewer caps zoom
  // at 52 px/m and density at 3. Curves are sampled at < half-cell intervals.
  for(const line of plan.lines) capacity+=2+Math.ceil(line.a.distanceTo(line.b)*156);
  for(const rail of plan.rails) {
    capacity+=4*rail.inside.length;
    longest=Math.max(longest,rail.inside.length);
  }
  const vertices=new Float32Array(capacity*6);
  const inside=Array.from({length:longest},()=>new Vector3());
  const outside=Array.from({length:longest},()=>new Vector3());
  const exact=new Float64Array(longest), depth=new Float64Array(longest), phase=new Float64Array(longest);
  const pixels=new Int32Array(longest), runs=new Int32Array(longest+1);
  function point(x:number,y:number,z:number,part:number,id:number,ink:number) {
    if(x<0 || x>=width || y<0 || y>=height) return;
    vertices[used++]=x+.5; vertices[used++]=y+.5; vertices[used++]=z;
    vertices[used++]=part; vertices[used++]=id; vertices[used++]=ink;
  }

  // Ascending slope wants progressively shorter runs. Correct an inverted
  // pair only if one cell can move across their boundary within .8 px of
  // the projected curve. Leave extrema, fracture ends and folds untouched.
  function regularize(count:number,steepening:boolean) {
    let n=0;
    runs[n++]=0;
    for(let k=1;k<count;k++) if(pixels[k]!==pixels[k-1]) runs[n++]=k;
    runs[n]=count;
    for(let r=2;r<n-1;r++) {
      const cut=runs[r]!,left=cut-runs[r-1]!,right=runs[r+1]!-cut;
      const shift=steepening ? 1 : -1;
      if((right-left)*shift<1 || (shift>0?right:left)<2) continue;
      const i=shift>0 ? cut : cut-1;
      const candidate=pixels[i-shift]!;
      if(Math.abs(candidate+.5-exact[i]!)>.8) continue;
      pixels[i]=candidate; runs[r]=cut+shift;
    }
  }

  function curve(rail:Rail,path:Vector3[],part:number,anchor:boolean,detail:boolean) {
    const end=rail.inside.length-1;
    // Split at screen extrema, 45-degree tangents and changes in curvature.
    // Sample the full monotone piece by pixel centres before clipping it.
    let start=0;
    while(start<end) {
      const first=path[start]!,next=path[start+1]!;
      const dx=next.x-first.x,dy=next.y-first.y;
      const u=Math.abs(dx)>=Math.abs(dy)?'x':'y',v=u==='x'?'y':'x';
      const dir=next[u]>first[u]?1:-1;
      let stop=start+1, slope=Math.abs((next[v]-first[v])/(next[u]-first[u])),bend=0;
      for(;stop<end;stop++) {
        const p=path[stop]!,q=path[stop+1]!;
        const du=q[u]-p[u],dv=q[v]-p[v];
        if(du*dir<=0 || dv*(next[v]-first[v])<0 || Math.abs(dv)>Math.abs(du)) break;
        const s=Math.abs(dv/du),change=Math.sign(s-slope);
        if(bend*change<0 && Math.abs(s-slope)>.00001) break;
        if(Math.abs(s-slope)>.00001) bend=change;
        slope=s;
      }
      const origin=Math.floor(first[u]),count=1+Math.abs(Math.floor(path[stop]![u])-origin);
      let j=start;
      for(let i=0;i<count;i++) {
        const center=origin+dir*i+.5;
        while(j+1<stop && (path[j+1]![u]-center)*dir<0) j++;
        const p=path[j]!,q=path[j+1]!;
        const t=Math.min(1,Math.max(0,(center-p[u])/(q[u]-p[u])));
        exact[i]=p[v]+(q[v]-p[v])*t;
        pixels[i]=Math.floor(exact[i]!);
        depth[i]=p.z+(q.z-p.z)*t;
        phase[i]=j+t;
      }
      if(count>5 && bend!==0) regularize(count,bend>0);
      for(let i=0;i<count;i++) {
        const k=phase[i]!,index=Math.min(end-1,Math.floor(k));
        const outer=outside[index]!,inner=inside[index]!;
        const p=path[index]!,q=path[index+1]!;
        const vx=q.x-p.x,vy=q.y-p.y;
        const spacing=Math.abs(vx*(outer.y-inner.y)-vy*(outer.x-inner.x))/Math.hypot(vx,vy);
        // The two tracks use the same radial section. Yield the inner
        // filament first if there is no projected space between the strokes.
        if(part===region.inner && spacing<(detail?13:2.5)) continue;
        const angle=rail.from+(rail.to-rail.from)*k/end;
        const shine=!anchor || (angle+2)%30<(part===region.outer?23:14);
        if(!shine) continue;
        const major=origin+dir*i,minor=pixels[i]!;
        point(u==='x'?major:minor,u==='x'?minor:major,depth[i]!,part,rail.id,1);
      }
      start=stop;
    }
  }

  function update(camera:OrthographicCamera,flags:number) {
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).premultiply(viewport);
    const style=flags&(feature.anchor|feature.detail);
    if(previous===style && last.equals(matrix)) return false;
    last.copy(matrix); previous=style; used=0;
    const anchored=!!(flags&feature.anchor), detail=!!(flags&feature.detail);
    for(const line of plan.lines) {
      a.copy(line.a).applyMatrix4(matrix); b.copy(line.b).applyMatrix4(matrix);
      const u=Math.abs(b.x-a.x)>=Math.abs(b.y-a.y)?'x':'y',v=u==='x'?'y':'x';
      const first=Math.floor(a[u]),delta=Math.floor(b[u])-first,steps=Math.abs(delta);
      if(!steps || (detail && steps<4 && line.part===region.top)) continue;
      for(let i=0;i<=steps;i++) {
        const major=first+Math.sign(delta)*i;
        // Snapped endpoints give a balanced integer staircase. Anchoring
        // uses the original line at the sample centre, so a one-cell change
        // at an endpoint cannot shift the phase of the entire segment.
        const t=anchored ? Math.min(1,Math.max(0,(major+.5-a[u])/(b[u]-a[u]))) : i/steps;
        if(anchored && line.part===region.top && (t<.06 || t>.76)) continue;
        const minor=anchored ? Math.floor(a[v]+(b[v]-a[v])*t)
          : Math.round(Math.floor(a[v])+(Math.floor(b[v])-Math.floor(a[v]))*t);
        point(u==='x'?major:minor,u==='x'?minor:major,a.z+(b.z-a.z)*t,line.part,line.id,line.accent?1:.25);
      }
    }
    for(const rail of plan.rails) {
      for(let i=0;i<rail.inside.length;i++) {
        inside[i]!.copy(rail.inside[i]!).applyMatrix4(matrix);
        outside[i]!.copy(rail.outside[i]!).applyMatrix4(matrix);
      }
      curve(rail,inside,region.inner,anchored,detail);
      curve(rail,outside,region.outer,anchored,detail);
    }
    return true;
  }
  return {vertices,update,get count(){return used/6;}};
}
