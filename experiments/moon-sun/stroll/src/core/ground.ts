// All rules use ground contacts, independent of the screen camera and weather.
// The court camera compresses ground depth by sin(30°). Height affects only projection.
export type Point = [number,number];
export type Polygon = Point[];
export interface Floor { floor: Polygon; blocks: Polygon[]; spawn: Point }
export interface Garden extends Floor {
  stairs: Polygon[]; gallery: Polygon[]; cover: Polygon; waterDrop: number;
  shore: Polygon; door: Point; lamps: Point[]; benches: {seat:Point; approach:Point; center:Point}[];
}
export interface Chapel extends Floor {
  exit: Point; altar: Point; flames: Point[]; occluders?: {polygon:Polygon; baseY:number}[];
}
export const radius = 7;
export const distance = (a:Point,b:Point) => Math.hypot(a[0]-b[0],2*(a[1]-b[1]));
export const clamp = (n:number,lo:number,hi:number) => Math.max(lo, Math.min(n,hi));

export function inside(x:number,y:number,loop:Polygon) {
  let hit=false;
  for(let i=0,j=loop.length-1;i<loop.length;j=i++) {
    const a=loop[i]!, b=loop[j]!;
    if((a[1]>y)!==(b[1]>y) && x < (b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]) hit=!hit;
  }
  return hit;
}

function boundary(loop:Polygon) {
  const xs=loop.map(p=>p[0]), ys=loop.map(p=>p[1]);
  const x0=Math.min(...xs)-radius, x1=Math.max(...xs)+radius;
  const y0=Math.min(...ys)-radius/2, y1=Math.max(...ys)+radius/2;
  const edges=loop.map(([x,y],i)=>{
    const end=loop[(i+1)%loop.length]!;
    const dx=end[0]-x, dy=2*(end[1]-y);
    return {x,y,dx,dy,length2:dx*dx+dy*dy};
  });
  return (x:number,y:number,outer:boolean)=>{
    if(x<x0||x>x1||y<y0||y>y1) return outer;
    if(inside(x,y,loop)!==outer) return true;
    for(const e of edges) {
      const u=x-e.x, v=2*(y-e.y);
      const t=clamp((u*e.dx+v*e.dy)/e.length2,0,1);
      if((u-e.dx*t)**2+(v-e.dy*t)**2 < radius*radius) return true;
    }
    return false;
  };
}

export function rise(garden:Garden,x:number,y:number) {
  const stairs=garden.stairs;
  if(inside(x,y,stairs[0]!)) {
    for(let i=stairs.length-1;i>0;i--) if(inside(x,y,stairs[i]!)) return (i+1)*.16;
    return .16;
  }
  for(let i=garden.gallery.length-1;i>=0;i--) if(inside(x,y,garden.gallery[i]!)) return [.21,.33,.63][i]!;
  return 0;
}

export function bank(garden:Garden,x:number) {
  const line=garden.shore;
  for(let i=1;i<line.length;i++) {
    const a=line[i-1]!, b=line[i]!;
    if(a[0]<=x&&x<=b[0]) return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
  }
  return Infinity;
}

// Point movement and keyboard walking use exactly the same swept footprint.
// Build a small 4x2 visibility grid lazily on the first tap in each room.
export class Ground {
  private edges;
  private grid?: ReturnType<Ground['bake']>;
  constructor(readonly map:Floor) {
    this.edges=[map.floor,...map.blocks].map(boundary);
  }
  free(x:number,y:number) {
    for(let i=0;i<this.edges.length;i++) if(this.edges[i]!(x,y,i===0)) return false;
    return true;
  }
  clear(a:Point,b:Point) {
    const steps=Math.ceil(distance(a,b)/1.5);
    for(let i=1;i<=steps;i++) if(!this.free(a[0]+(b[0]-a[0])*i/steps,a[1]+(b[1]-a[1])*i/steps)) return false;
    return true;
  }
  private bake() {
    const xs=this.map.floor.map(p=>p[0]),ys=this.map.floor.map(p=>p[1]);
    const left=Math.floor(Math.min(...xs)),top=Math.floor(Math.min(...ys));
    const w=Math.ceil((Math.max(...xs)-left)/4)+1,h=Math.ceil((Math.max(...ys)-top)/2)+1;
    const points: (Point|undefined)[] = new Array(w*h);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const u=left+4*x,v=top+2*y;
      if(this.free(u,v)) points[y*w+x]=[u,v];
    }
    return {points, parent:new Int32Array(w*h), queue:new Int32Array(w*h), offsets:[1,-1,w,-w,w+1,w-1,1-w,-1-w]};
  }
  route(start:Point,dest:Point) {
    if(this.clear(start,dest)) return [dest];
    const {points,parent,queue,offsets}=this.grid??=this.bake();
    let first=-1,best=Infinity;
    for(let i=0;i<points.length;i++) {
      const p=points[i];
      if(!p) continue;
      const d=(start[0]-p[0])**2+4*(start[1]-p[1])**2;
      if(d<best && d<100 && this.clear(start,p)){first=i;best=d;}
    }
    if(first<0) return [];
    parent.fill(-1);parent[first]=first;queue[0]=first;
    let count=1, nearest=first;
    best=Infinity;
    for(let head=0;head<count;head++) {
      const i=queue[head]!,p=points[i]!;
      const d=(p[0]-dest[0])**2+4*(p[1]-dest[1])**2;
      if(d<best){nearest=i;best=d;if(d<=8) break;}
      for(const off of offsets) {
        const next=i+off,q=points[next];
        if(!q||parent[next]!==-1 || !this.clear(p,q)) continue;
        parent[next]=i;queue[count++]=next;
      }
    }
    const back:Point[]=[];
    if(best<81 && this.clear(points[nearest]!,dest)) back.push(dest);
    for(let i=nearest;i!==first;i=parent[i]!) back.push(points[i]!);
    back.push(points[first]!);
    const path:Point[]=[];
    let here=start;
    while(back.length) {
      let i=0;
      while(i<back.length-1&&!this.clear(here,back[i]!)) i++;
      here=back[i]!;path.push(here);back.length=i;
    }
    return path;
  }
}
