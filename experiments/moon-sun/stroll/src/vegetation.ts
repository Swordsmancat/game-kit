import { gust } from './breeze';
import type { Sky } from './core/walk';
import { blend, height, width, type Pixels } from './weather';

type Kind='bough'|'leaf'|'cap'|'vine'|'grass';
type RGB=[number,number,number];
declare const plants:{
  sprites:[kind:Kind,x:number,y:number,rootX:number,rootY:number,u:number,v:number,w:number,h:number][];
  palettes:Record<Sky,RGB[]>;
  rows:number;
  shade:[number,number,number,number];
};

const skies:Sky[]=['sun','rain','after','night'];
const words=(pixels:Pixels)=>new Uint32Array(pixels.buffer,pixels.byteOffset,pixels.length/4);

// Turn only the exposed leaf faces into the light. Keep both ends of each
// transition in the appropriate seven-colour material ramp for this sky.
function palette(inks:RGB[]) {
  const colours=inks.length,rgba=new Uint8ClampedArray(17*colours*4);
  for(let step=0;step<=16;step++) for(let i=0;i<colours;i++) {
    const p=(step*colours+i)*4;
    const last=i+6-i%7;
    const lo=Math.min(last,i+(step>>3)),hi=Math.min(last,lo+1);
    const a=inks[lo]!,b=inks[hi]!,f=(step%8)/8;
    for(let c=0;c<3;c++) rgba[p+c]=a[c]!+(b[c]!-a[c]!)*f;
    rgba[p+3]=255;
  }
  return words(rgba);
}

type Sprite={kind:Kind;y:number;h:number;ax:number;ay:number;phase:number;reach:number;runs:Int16Array};

export class Vegetation {
  private readonly sprites:Sprite[]=[];
  private readonly inks=skies.map(sky=>palette(plants.palettes[sky]));
  private readonly bare:Uint32Array;
  private readonly footprint:Uint32Array;
  private readonly shade:Pixels;
  private readonly drift=new Int8Array(plants.shade[2]);
  private target?:Pixels;
  private pixels!:Uint32Array;

  constructor(art:Map<string,HTMLImageElement>,readPixels:(img:HTMLImageElement)=>Pixels,mask:Pixels) {
    const load=(name:string)=>readPixels(art.get(name)!);
    this.bare=words(load('vegetation-bare'));
    this.shade=load('vegetation-shade');
    const [left,top,sw,sh]=plants.shade;
    for(let y=0;y<sh;y++) for(let x=0;x<sw;x++) {
      if(mask[4*((y+top)*width+left+x)+1]!==2) this.shade[4*(y*sw+x)+1]=0;
    }
    const sheet=load('vegetation'),covered=new Uint8Array(width*height);
    let count=0;
    for(const [kind,x,y,ax,ay,u,v,w,h] of plants.sprites) {
      // The indexed sheet includes overlaps and extends past the screen edges.
      // Store opaque runs only. Each row starts with the index of the next row.
      const runs:number[]=[];
      for(let r=0;r<h;r++) {
        const row=runs.length,base=(r+v)*width+u;
        runs.push(0);
        for(let i=0;i<w;) {
          const start=i,ink=sheet[4*(base+i)]!;
          do { i++; } while(i<w && sheet[4*(base+i)]===ink);
          if(ink===255) continue;
          runs.push(x+start,x+i,ink);
          if(y+r<0||y+r>=height) continue;
          for(let a=Math.max(x+start,0);a<Math.min(x+i,width);a++) {
            const p=(y+r)*width+a;
            if(!covered[p]) {covered[p]=1;count++;}
          }
        }
        runs[row]=runs.length;
      }
      const phase=(x+w*.5)*.163+(y+h*.5)*.281;
      const reach=kind==='grass'?ay-y:kind==='vine'?y+h-1-ay:
        Math.min(1.2,Math.hypot((ax-100)/138,(ay-157)/122));
      this.sprites.push({kind,y,h,ax,ay,phase,reach,runs:Int16Array.from(runs)});
    }
    this.footprint=new Uint32Array(count);
    for(let p=0,i=0;p<covered.length;p++) if(covered[p]) this.footprint[i++]=p;
  }

  paint(dst:Pixels,sky:Sky,time:number):void {
    if(this.target!==dst) {this.target=dst;this.pixels=words(dst);}
    const pixels=this.pixels,season=skies.indexOf(sky),ink=this.inks[season]!;
    const colours=plants.palettes[sky].length;
    let q=season*plants.rows*width;
    for(let i=0;i<this.footprint.length;i++) pixels[this.footprint[i]!]=this.bare[q++]!;
    if(sky==='sun') this.dapple(dst,time);

    // Each fork is followed by its own small lobes in the orchard's paint order.
    // The heavy forks move together. The exposed tips twist and return sooner.
    let branchX=0,branchY=0,pressure=0;
    for(const s of this.sprites) {
      const {kind,ax,ay,phase,reach,runs}=s;
      let dx=0,dy=0,turn=0,shear=0,neck=0,tip=0;
      const hanging=kind==='vine',stem=hanging||kind==='grass';
      if(stem) {
        const now=gust(time,ax,sky);
        const lag=(hanging?.15:.035)+reach*.0025+.04*Math.sin(phase);
        const tail=gust(time-lag,ax,sky);
        const rebound=hanging?.19*(tail-gust(time-lag-.44,ax,sky)):0;
        const rustle=Math.sin(time*(hanging?2.8:3.9)+ax*.039)+.48*Math.sin(time*5.3+phase);
        const flex=reach*(hanging?.31:.285)*(1+.12*Math.cos(phase));
        neck=-flex*now*(hanging?.56:.32);
        tip=-flex*(tail+rebound+rustle*(.088+.052*Math.abs(now)));
        // Shorten towards the attachment as the free end describes an arc.
        dy=(hanging?-1:1)*tip*tip/(2*reach);
      } else if(kind==='cap') {
        shear=gust(time,ax,sky)*2.1+.56*Math.sin(time*2.4+phase);
      } else {
        if(kind==='bough') {
          pressure=gust(time-.11-.07*Math.sin(phase),ax,sky);
          const sweep=Math.sin(time*1.91+ax*.025+ay*.033);
          branchX=-pressure*(2.1+reach*5.7+Math.sin(phase))+(reach+.21)*sweep;
          branchY=-pressure*((ax-104)*.022+.83*Math.cos(phase))+.57*sweep;
        }
        dx=branchX;dy=branchY;
        if(kind==='leaf') {
          const flutter=Math.sin(time*4.8+phase);
          const face=.5+.5*Math.sin(phase*3.7);
          dx+=-pressure*(1.2+face*2.4)+flutter*(.48+.75*Math.abs(pressure));
          dy+=pressure*(1.5*flutter-1)+.42*Math.cos(phase+time*3.2);
          turn=colours*Math.round(Math.min(16,Math.max(0,pressure*(4+14*face+3*flutter)-2)));
        }
        shear=pressure*(kind==='leaf'?.73:1.17);
      }
      for(let row=0,i=0;row<s.h;row++) {
        const end=runs[i++]!,y=s.y+row;
        let shift:number,targetY:number;
        if(stem) {
          const t=Math.max(0,(hanging?y-ay:ay-y)/reach);
          shift=Math.round(t*(neck+(tip-neck)*t));
          targetY=y+Math.round(dy*t*t);
        } else {
          shift=Math.round(dx+shear*(row/s.h-.5));
          targetY=y+Math.round(dy);
        }
        if(targetY<0||targetY>=height) {i=end;continue;}
        const base=targetY*width;
        while(i<end) {
          const start=Math.max(0,runs[i++]!+shift),stop=Math.min(width,runs[i++]!+shift);
          const color=ink[turn+runs[i++]!]!;
          for(let x=start;x<stop;x++) pixels[base+x]=color;
        }
      }
    }
  }

  private dapple(dst:Pixels,time:number) {
    const [left,top,w,h]=plants.shade,patch=this.shade;
    // R is the moving shadow. G stays registered to unshaded ground only.
    for(let x=0;x<w;x++) this.drift[x]=Math.round(6*gust(time-.11,x*1.29,'sun')+Math.sin(time*1.91+x*.032));
    for(let y=0;y<h;y++) {
      const offset=Math.round(1.4*Math.sin(y*.12+time*2.1));
      for(let x=0;x<w;x++) {
        if(!patch[4*(y*w+x)+1]) continue;
        const u=x+this.drift[x]!+offset;
        if(u<0||u>=w) continue;
        const shade=patch[4*(y*w+u)]!;
        if(shade) blend(dst,4*((top+y)*width+left+x),63,49,72,shade/255);
      }
    }
  }
}
