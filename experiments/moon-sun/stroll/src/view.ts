import { clamp, inside, radius, rise, type Point, type Polygon, type Chapel } from './core/ground';
import type { Walk } from './core/walk';
import { Figure, halo } from './figure';
import { Pool } from './pool';
import { gust } from './breeze';
import { Showers } from './showers';
import { Vegetation } from './vegetation';
import { blend, glow, Weather, width, height, type Pixels } from './weather';

declare const images: Record<string,string>;
declare const lampCores: Point[][];

function canvas(w:number,h:number) {
  const el=document.createElement('canvas');el.width=w;el.height=h;
  const ctx=el.getContext('2d',{willReadFrequently:true})!;
  ctx.imageSmoothingEnabled=false;
  return ctx;
}

async function loadArt() {
  const art=new Map<string,HTMLImageElement>();
  await Promise.all(Object.entries(images).map(async ([name,src])=>{
    const image=new Image();image.src=src;await image.decode();art.set(name,image);
  }));
  return art;
}
function data(image:HTMLImageElement) {
  const c=canvas(image.width,image.height);c.drawImage(image,0,0);
  return c.getImageData(0,0,image.width,image.height).data;
}
function indoorMask(room:Chapel,front:HTMLImageElement) {
  const mask=data(front);
  for(let p=0;p<mask.length;p+=4){
    mask[p]=mask[p+3]!;mask[p+1]=mask[p]?4:0;
  }
  for(const {polygon,baseY} of room.occluders??[]) {
    const xs=polygon.map(p=>p[0]),ys=polygon.map(p=>p[1]);
    const right=Math.max(...xs),bottom=Math.max(...ys),left=Math.min(...xs);
    for(let y=Math.min(...ys);y<=bottom;y++) for(let x=left;x<=right;x++) if(inside(x,y,polygon)) {
      const p=(y*front.width+x)*4;mask[p]=Math.max(0,baseY-y);mask[p+1]=5;
    }
  }
  return mask;
}

function polygon(c:CanvasRenderingContext2D,points:Polygon,fill:string,line:string) {
  c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.closePath();
  c.fillStyle=fill;c.fill();c.strokeStyle=line;c.stroke();
}
function circle(c:CanvasRenderingContext2D,x:number,y:number,r:number,line:string) {
  c.strokeStyle=line;c.beginPath();c.ellipse(x,y,r,r*.5,0,0,Math.PI*2);c.stroke();
}

function contacts(ctx:CanvasRenderingContext2D,game:Walk) {
  const plan=game.ground.map;
  ctx.lineWidth=1.25;
  polygon(ctx,plan.floor,'#46f4c843','#7bffd5');
  if(!game.room) {
    polygon(ctx,game.garden.cover,'#58b1ff47','#85ccff');
    for(const loop of [...game.garden.gallery,...game.garden.stairs]) polygon(ctx,loop,'#fed57a17','#ffe0a1');
  }
  for(const block of plan.blocks) polygon(ctx,block,'#ed594a9f','#ffc2b9');
  const goals=game.room?[game.chapel.exit,game.chapel.altar]:[game.garden.door,...game.garden.benches.map(b=>b.approach)];
  for(const [x,y] of goals) circle(ctx,x,y,12,'#fffbd3');
  ctx.beginPath();ctx.moveTo(...game.pos);ctx.lineTo(game.pos[0],game.depth);
  for(const goal of game.path) ctx.lineTo(...goal);
  ctx.strokeStyle='#fcffcb';ctx.stroke();circle(ctx,...game.pos,radius,'#ffffff');
}

export class View {
  readonly figure:Figure;
  private readonly weather:Weather;
  private readonly pool?:Pool;
  private readonly showers?:Showers;
  private readonly vegetation?:Vegetation;
  edition:'A'|'B'|'C'=motionStudy?'C':'A';
  study?:Walk;
  private readonly indoor:Pixels;
  private readonly garden=canvas(width,height);
  private readonly chapel=canvas(768,512);
  private readonly surface=canvas(width,height);
  private readonly skyFrame=this.garden.createImageData(width,height);
  private readonly hallFrame=this.chapel.createImageData(768,512);
  private readonly hallBase:Pixels;
  private readonly doorPixels:number[]=[];
  private plate!:Pixels;
  private layer='';
  private lastRoom=false;
  private readonly ctx:CanvasRenderingContext2D;
  zoom=1;
  collision=false;
  overlap=false;
  camera={x:0,y:0,w:width,h:height};
  constructor(public screen:HTMLCanvasElement,private art:Map<string,HTMLImageElement>,private game:Walk) {
    this.ctx=screen.getContext('2d',{alpha:false})!;this.ctx.imageSmoothingEnabled=false;
    this.figure=new Figure(data(art.get('traveler')!),lampCores);
    this.indoor=indoorMask(game.chapel,art.get('chapel-front')!);
    this.hallBase=data(art.get('chapel')!);
    const mask=data(art.get('surface')!);
    this.weather=new Weather(mask,data(art.get('rainfall')!));
    if(motionStudy) {
      this.pool=new Pool(mask,key=>data(art.get('pool-'+key)!));
      this.showers=new Showers(mask);
      this.vegetation=new Vegetation(art,data,mask);
    }
    for(let i=0;i<mask.length;i+=4) if(mask[i+2]===1)this.doorPixels.push(i);
  }
  static async open(screen:HTMLCanvasElement,game:Walk){return new View(screen,await loadArt(),game);}
  world(u:number,v:number):Point {
    const rect=this.screen.getBoundingClientRect(),cam=this.camera;
    return [cam.x+(u-rect.left)*cam.w/rect.width,cam.y+(v-rect.top)*cam.h/rect.height];
  }
  private lightDoor(dst:Pixels,t:number) {
    for(const p of this.doorPixels) {
      const x=(p/4)%width,y=Math.floor(p/(4*width));
      // The two leaves fold inward at the jambs, exposing a warm interior.
      const a=(x-599)/17;
      if(Math.abs(a)<t){
        const k=clamp((y-377)/64,0,1);
        dst[p]=142+113*k;dst[p+1]=59+170*k;dst[p+2]=31+109*k;
      } else if(t<1){
        const q=p+4*Math.round((x-599-17*Math.sign(a))*t/(1-t));
        if(this.weather.mask[q+2]===1){dst[p]=this.plate[q]!;dst[p+1]=this.plate[q+1]!;dst[p+2]=this.plate[q+2]!;}
      }
    }
    halo(dst,width,604,430,48,t);
    for(let i=0;i<59;i++) for(let j=-18;j<18;j++) {
      const p=4*((437+Math.round((i-j)*.5))*width+603+i+j);
      if(this.weather.mask[p+1]===2) {
        const k=t*(1-i/59); glow(dst,p,124*k,89*k,44*k);
      }
    }
  }
  private pennant(dst:Pixels,g:Walk){
    // The exposed notched tip can curl back in a gust. Leave the finial,
    // pole and its foot in the masonry layer. Both faces use local cloth ink.
    const wind=gust(g.time,342,g.sky),phase=g.time*5.8;
    for(let y=23;y<=35;y++) for(let x=y>=33?346:343;x<=356;x++) {
      const p=4*(y*width+x);
      if(this.weather.mask[p+1]===5) for(let i=0;i<3;i++) dst[p+i]=this.plate[4*(y*width+357)+i]!;
    }
    let previous=342;
    for(let x=343;x<=356;x++) {
      const a=(x-342)/14,wave=Math.sin(phase-a*5.2);
      const lift=Math.round(a*(wave*(1.85+wind*1.6)-wind*3));
      const u=Math.min(previous+1,x-Math.round(a*a*(1.1+wave+wind*3.7)));
      previous=u;
      const light=1-a*(.11+.105*Math.cos(phase-a*5.2));
      for(let y=23;y<=35;y++) {
        if(x<=345&&y>=33) continue;
        const p=4*(y*width+x);
        if(this.weather.mask[p+1]!==5) continue;
        const q=4*((y+lift)*width+u);
        for(let i=0;i<3;i++) dst[q+i]=this.plate[p+i]!*light;
      }
    }
  }
  paint(dt:number) {
    const g=this.study??this.game, indoor=g.room;
    const live=this.edition!=='A',full=this.edition==='C';
    const overlap=this.overlap&&!this.study;
    const ctx=indoor?this.chapel:this.garden;
    const target=indoor?this.hallFrame:this.skyFrame;
    const w=target.width,h=target.height,dst=target.data;
    const mask=indoor?this.indoor:live?this.pool!.surface:this.weather.mask;
    const time=g.time;
    if(indoor){
      dst.set(this.hallBase);
      for(const [x,y] of g.chapel.flames) halo(dst,w,x,y,8,.63+.32*Math.sin(x*3+time*8)+.23*Math.sin(y-time*15));
      if(g.rings) halo(dst,w,384,81,72,.35+.2*Math.sin(time*3));
    } else {
      const layer=g.sky==='sun'||!g.off?g.sky:`${g.sky}-${g.off}`;
      if(layer!==this.layer){
        this.surface.drawImage(this.art.get(g.sky)!,0,0);
        if(layer!==g.sky) this.surface.drawImage(this.art.get(layer)!,0,0);
        this.plate=this.surface.getImageData(0,0,w,h).data;this.layer=layer;
      }
      dst.set(this.plate);
      if(!full) this.weather.water(dst,this.plate,g,live);
      if(live){
        const pool=this.pool!;
        pool.begin(g,time);
        this.showers!.prepare(dst,g.sky,time,g.off,pool.hit,!full);
        pool.paint(dst,this.plate,g,time);
        if(full){
          this.vegetation!.paint(dst,g.sky,time);
          this.pennant(dst,g);
        }
      }
      if(g.door) this.lightDoor(dst,g.door);
      if(g.sky!=='sun') for(const [i,[x,y]] of g.garden.lamps.entries()) {
        if(!(g.off&(1<<i))) halo(dst,w,Math.round(x),Math.round(y-59),25,.32+.115*Math.sin(time*4+x));
      }
    }
    if(overlap) for(let p=0;p<mask.length;p+=4) {
      const kind=mask[p+1];
      if(kind===4||kind===5||kind===6) {
        if(Math.floor(p/(4*w))+mask[p]!>g.pos[1]+1) blend(dst,p,181,117,255,.47);
        else blend(dst,p,68,195,245,.34);
      }
    }
    if(!this.study) this.figure.paint(g,dst,mask,w,overlap);
    if(!indoor) {
      if(full) this.showers!.falling(dst);
      else this.weather.falling(dst,g);
    }
    ctx.putImageData(target,0,0);
    if(this.collision&&!this.study) contacts(ctx,g);
    const dest=g.path.at(-1);
    if(dest&&!this.collision) {
      ctx.lineWidth=1.4;circle(ctx,dest[0],dest[1]-(indoor?0:rise(g.garden,...dest)*20.785),9+1.7*Math.sin(time*6),'#fff2b6');
    }
    // Keep sampling aligned to the native grid. The observation pose biases the
    // view toward the pool while moving the camera independently of the simulation.
    const cam=this.camera,old=cam.w;
    const zoom=this.study?1:this.zoom;
    cam.w=Math.round(w/zoom);cam.h=Math.round(h/zoom);
    const ease=old!==cam.w||indoor!==this.lastRoom||dt===0?1:1-Math.exp(-dt*9);
    const left=clamp(g.pos[0]-cam.w*.5,0,w-cam.w);
    const top=clamp(g.depth-cam.h*(g.watching?.38:.57),0,h-cam.h);
    cam.x+=(left-cam.x)*ease;cam.y+=(top-cam.y)*ease;
    this.lastRoom=indoor;
    const output=this.ctx;
    if(this.screen.width!==w||this.screen.height!==h) {
      this.screen.width=w;this.screen.height=h;output.imageSmoothingEnabled=false;
    }
    output.drawImage(ctx.canvas,Math.round(cam.x),Math.round(cam.y),cam.w,cam.h,0,0,w,h);
    if(g.fade){output.fillStyle=`rgba(9,13,25,${g.fade})`;output.fillRect(0,0,w,h);}
  }
}
