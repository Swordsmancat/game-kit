import type { Walk } from './core/walk';
import { bank } from './core/ground';

export const width=1056, height=720;
export type Pixels=Uint8ClampedArray;
export function blend(dst:Pixels,p:number,r:number,g:number,b:number,a:number) {
  dst[p]=dst[p]!+(r-dst[p]!)*a;dst[p+1]=dst[p+1]!+(g-dst[p+1]!)*a;dst[p+2]=dst[p+2]!+(b-dst[p+2]!)*a;
}
export function glow(dst:Pixels,p:number,r:number,g:number,b:number) {
  dst[p]=dst[p]!+r;dst[p+1]=dst[p+1]!+g;dst[p+2]=dst[p+2]!+b;
}
const phase=(n:number)=>((n*3307+n*n*71)%2711)/2711;

// Each wave samples a short stretch of its own row. Both indices must stay on
// water so that a moving highlight never pulls the coping or a lily into the pool.
export class Weather {
  private strips:{from:number;to:number;phase:number}[]=[];
  private rain:number[][]=[];
  private impacts:{x:number;y:number;seed:number;kind:number}[]=[];
  private leaves:number[]=[];
  private shelter=new Uint8Array(width*height);
  private wave=new Int8Array(height);
  constructor(readonly mask:Pixels,atlas:Pixels) {
    for(let y=0;y<height;y++) {
      for(let x=0;x<width;x++) {
        const pixel=y*width+x,p=pixel*4;
        if(mask[p+1]===3) this.shelter[pixel]=1;
        if(mask[p+2]===3 || mask[p+2]===2) this.leaves.push(p);
        if(mask[p+1]!==1) continue;
        const start=x;
        while(x+1<width&&mask[(y*width+x+1)*4+1]===1&&x-start<36) x++;
        this.strips.push({from:p,to:(y*width+x)*4,phase:x*.033+y*.28});
      }
    }
    // Protect the height of a standing figure in the covered walkway as well as its floor.
    for(let i=width*45;i<width*height;i++) if(mask[4*i+1]===3) {
      for(let h=1;h<=44;h++) this.shelter[i-h*width]=1;
    }
    for(let f=0;f<128;f++) {
      const strokes=[];
      for(let y=0;y<156;y++) for(let x=0;x<320;x++) {
        const a=atlas[4*((y+156*(f>>3))*2560+(f%8)*320+x)+3]!;
        if(a>0) strokes.push(x,y,a);
      }
      this.rain.push(strokes);
    }
    for(let i=1;i<1980;i++) {
      const x=3+Math.floor(phase(i)*(width-6)), y=3+Math.floor(phase(17*i+3)*(height-6));
      const kind=mask[4*(y*width+x)+1]!;
      if(kind===1||kind===2) this.impacts.push({x,y,kind,seed:phase(19*i+101)});
    }
  }
  private originalPool(dst:Pixels,src:Pixels,game:Walk) {
    const t=game.time, rough=game.sky==='rain'||game.sky==='night';
    for(let y=405;y<height;y++) this.wave[y]=Math.round((rough?1.6:1)*Math.sin(y*.6+t*2.18)+.9*Math.sin(y*.24-t*2.6));
    for(const s of this.strips){
      const shift=4*(this.wave[Math.floor(s.from/(4*width))]!+Math.round(1.1*Math.sin(t*1.4+s.phase)));
      const light=Math.round(4*Math.sin(s.phase+t*2));
      for(let p=s.from;p<=s.to;p+=4){
        const q=this.mask[p+shift+1]===1?p+shift:p;
        dst[p]=src[q]!+light;dst[p+1]=src[q+1]!+light;dst[p+2]=src[q+2]!+light;
      }
    }
  }
  water(dst:Pixels,src:Pixels,game:Walk,replacePool=false) {
    if(!replacePool) this.originalPool(dst,src,game);
    const t=game.time, rough=game.sky==='rain'||game.sky==='night';
    for(const p of this.leaves){
      const x=(p>>2)%width,y=Math.floor(p/(width*4));
      const offset=this.mask[p+2]===3?4:width*4;
      const q=p+offset*Math.round(Math.sin(t*1.39+x*.04+y*.022));
      if(this.mask[q+2]!==this.mask[p+2]) continue;
      dst[p]=src[q]!;dst[p+1]=src[q+1]!;dst[p+2]=src[q+2]!;
    }
    if(game.watching&&!replacePool) {
      for(let i=0;i<3;i++) this.ring(dst,Math.round(game.pos[0]),Math.round(bank(game.garden,game.pos[0])+34),(t*.52+i/3)%1,35);
    }
    if(!rough) return;
    for(const {x,y,kind,seed} of this.impacts){
      const age=(t*(.55+seed*.72)+seed*61)%1;
      if(kind===1 && !replacePool && age<.33) this.ring(dst,x,y,age*3,seed*6+4);
      if(kind===2 && age<.144) {
        const p=(width*y+x)*4;
        blend(dst,p,212,242,255,.6-age*4);
        for(const dx of [-1,1]) {
          const q=p+dx*4-4*width*Math.round(age*18);
          if(this.mask[q+1]===2) blend(dst,q,160,215,255,.32-age*2);
        }
      }
    }
  }
  private ring(dst:Pixels,x:number,y:number,age:number,size:number) {
    const r=Math.sqrt(age)*size;
    for(let j=-Math.floor(r);j<=r;j++) {
      const dy=Math.round(Math.sqrt(r*r-j*j)*.39);
      for(let side=-1;side<=1;side+=2){
        const p=4*((y+side*dy)*width+x+j);
        if(this.mask[p+1]===1) blend(dst,p,145,228,251,(side===1?.59:.34)*(1-age));
      }
    }
  }
  falling(dst:Pixels,game:Walk) {
    if(game.sky!=='rain'&&game.sky!=='night') return;
    const frame=Math.floor(game.time*16), dim=game.sky==='night'?320:285;
    let tile=0;
    for(let y=-37;y<height;y+=156) for(let x=-((y+69)%127);x<width;x+=320) {
      const f=this.rain[(frame+(tile++)*23)%128]!;
      for(let k=0;k<f.length;k+=3){
        const u=x+f[k]!,v=y+f[k+1]!;
        if(u<0||u>=width||v<0||v>=height||this.shelter[v*width+u]) continue;
        blend(dst,(v*width+u)*4,191,224,250,f[k+2]!/dim);
      }
    }
  }
}
