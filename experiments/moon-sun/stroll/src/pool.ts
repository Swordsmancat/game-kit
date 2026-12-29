import { bank, clamp } from './core/ground';
import type { Sky, Walk } from './core/walk';
import { gust } from './breeze';
import { blend, glow, height, width, type Pixels } from './weather';

declare const poolData:{top:number; leaves:number[][]; palette:Record<Sky,number[]>};
const top=motionStudy?poolData.top:0, offset=width*top;
const chop={sun:.51,after:.36,rain:1,night:.86};
const speed={sun:.72,after:.57,rain:1.14,night:1};
const bedLight={sun:.23,after:.15,rain:.063,night:0};
const seed=(i:number)=>((i*2131+i*i*37)%5569)/5569;

// Only the submerged part of the frame gets shaded. Neither the painted
// shoreline nor an earlier composited frame participates in reflection reads.
export class Pool {
  private readonly bed:Pixels;
  private readonly glass:Pixels;
  private readonly lamps:Pixels;
  private readonly waves:Pixels;
  private readonly shadow:Record<Sky,Pixels>;
  private readonly spans:number[]=[];
  private readonly hits=new Float32Array((height-top)*width);
  private readonly exposure=new Float32Array(width);
  private readonly drops:{x:number;y:number;phase:number;period:number;size:number}[]=[];
  private readonly lights:{x:number;y:number;phase:number;period:number}[]=[];
  private readonly buds:{x:number;y:number;span:number;leaves:number[];flowers:number[];edge:number[]}[]=[];
  private readonly covered:number[]=[];
  readonly surface:Pixels;
  constructor(mask:Pixels,read:(key:string)=>Pixels) {
    this.bed=read('bed');this.glass=read('glass');this.lamps=read('lamps');this.waves=read('waves');
    this.shadow={sun:read('sun'),after:read('after'),rain:read('rain'),night:read('night')};
    this.surface=mask.slice();
    for(let y=0;y<height-top;y++) for(let x=0;x<width;x++) {
      if(!this.bed[(y*width+x)*4]) continue;
      const start=x;
      while(x+1<width&&this.bed[(y*width+x+1)*4]) x++;
      this.spans.push(y,start,x);
    }
    for(const rect of poolData.leaves) {
      const [left=0,back=0,right=0,front=0]=rect;
      const leaves:number[]=[],flowers:number[]=[],edge:number[]=[];
      const id=this.buds.length+1;
      for(let y=back;y<front;y++) for(let x=left;x<right;x++) {
        const p=(y*width+x)*4;
        const ink=this.lamps[p-4*offset+2]!;
        if((ink&127)!==id) continue;
        this.surface[p+1]=1;
        if(ink>127) flowers.push(p);
        else leaves.push(p);
        if(!this.lamps[p-4*offset+width*4+2]) edge.push(p);
      }
      this.buds.push({x:(left+right)>>1,y:(back+front)>>1,span:right-left,leaves,flowers,edge});
    }
    for(let i=1;i<=1300;i++) {
      const x=32+Math.floor(seed(7*i+2)*(width-64)),y=430+Math.floor(seed(i*29+1)*270);
      const receiver=4*((y-top)*width+x);
      if(!this.bed[receiver]) continue;
      this.drops.push({x,y,phase:seed(i+6),period:1.68+seed(i*5)*1.94,size:4+seed(i*11)*7});
      if(this.bed[receiver+1]!>211 && !this.shadow.sun[receiver+1] && seed(23*i)<.54)
        this.lights.push({x,y,phase:seed(i*31),period:2.1+seed(i*27)*3});
    }
  }
  // Move the entire crest across the reflection, with a dark trough just
  // behind it. Screen y is foreshortened in the garden's projection.
  readonly hit=(x:number,y:number,age:number,radius:number)=>{
    const r=radius*Math.sqrt(age), fall=(1-age)*Math.min(1,age*18+.25);
    const strength=fall*(radius<12?.64:1.56);
    const spread=Math.ceil(r*.45)+2;
    for(let j=-spread;j<=spread;j++) {
      const v=Math.round(y)+j-top;
      if(v<0||v>=height-top) continue;
      const dy=j*2.23, outer=Math.ceil(Math.sqrt(Math.max(0,(r+2.6)**2-dy*dy)));
      const inner=Math.floor(Math.sqrt(Math.max(0,(r-4)**2-dy*dy)));
      for(let i=r<4?0:inner;i<=outer;i++) {
        const d=Math.sqrt(i*i+dy*dy)-r;
        const crest=Math.max(0,1-Math.abs(d)*.56)-.76*Math.max(0,1-Math.abs(d+2.1)*.58);
        const n=v*width+Math.round(x),h=strength*crest*(j>=0?1:.78);
        this.hits[n+i]=this.hits[n+i]!+h;
        if(i) this.hits[n-i]=this.hits[n-i]!+h;
      }
    }
  };
  begin(g:Walk,t:number) {
    this.hits.fill(0);
    if(g.watching) for(let i=0;i<3;i++) this.hit(g.pos[0],bank(g.garden,g.pos[0])+34,(t*.52+i/3)%1,35);
    if(g.sky==='night'||g.sky==='rain') for(const d of this.drops) {
      const age=(t+d.phase*d.period)%d.period;
      if(age<.55) this.hit(d.x,d.y,age/.55,d.size);
    }
  }
  paint(dst:Pixels,src:Pixels,g:Walk,time:number) {
    const {bed,glass,lamps,waves,hits,exposure}=this;
    const sky=g.sky,colors=poolData.palette[sky],night=sky==='night',lit=sky!=='sun';
    const power=night?1:.74,mirror=this.shadow[sky],t=time*speed[sky],glaze=bedLight[sky];
    const west=!(g.off&1),east=!(g.off&2);
    for(let x=0;x<width;x++) exposure[x]=chop[sky]+.48*gust(time-.32,x,sky)+.18*gust(time-1.13,x,sky);
    // Interpolate the vertical travel of two long, oblique wave trains.
    // A much shorter cross-ripple breaks their edges into pixel clusters.
    const dx=Math.floor(t*13),drift=Math.floor(t*6),s=t*4.1,u=t*3.24;
    const a=s-Math.floor(s),b=u-Math.floor(u);
    for(let j=0;j<this.spans.length;j+=3) {
      const y=this.spans[j]!,start=this.spans[j+1]!,end=this.spans[j+2]!;
      const row=((y+Math.floor(s))&255)<<11, next=(row+2048)&524287;
      const other=((y-Math.floor(u))&255)<<11,prev=(other-2048)&524287;
      for(let x=start;x<=end;x++) {
        const n=y*width+x,k=n*4,p=k+offset*4;
        const i=((x+dx)&511)*4, l=((x-drift)&511)*4;
        const swell=(waves[row+i]!*(1-a)+waves[next+i]!*a-128)/42;
        const ripple=(waves[other+l+1]!*(1-b)+waves[prev+l+1]!*b-128)/42;
        const grain=(waves[row+i+2]!*(1-a)+waves[next+i+2]!*a-128)/42;
        const strike=hits[n]!,rough=exposure[x]!*(.47+bed[k+1]!*.00208);
        const face=swell*.51+ripple*.56+grain*.32+strike*1.6;
        const bend=(swell*2.4-ripple*1.95+grain*1.3)*(.38+rough)+strike*5;
        const rise=(ripple*1.42+grain*.82-swell*.63)*(.46+rough)+strike*3;
        const q=k+4*(Math.round(bend)+width*Math.round(rise));
        const sample=bed[q]?q:k;
        const crest=face*(.52+rough*.55);
        const value=(bed[k]!-38)/40+crest*.89+(crest>1.43?.83:0);
        const tone=3*clamp(Math.round(value),0,7);
        let r=colors[tone]!,v=colors[tone+1]!,bl=colors[tone+2]!;
        if(glaze) {
          const h=k+4*(Math.round(bend*.24)+width*Math.round(rise*.27));
          const inlay=bed[(bed[h]?h:k)+2]!-128;
          const amount=glaze*Math.abs(inlay)/127,ink=inlay>0?21:0;
          r+=(colors[ink]!-r)*amount;v+=(colors[ink+1]!-v)*amount;bl+=(colors[ink+2]!-bl)*amount;
        }
        if(mirror[sample+1]) {
          const shade=clamp(.62-.1*rough-.1*face,.14,.81);
          r+=(mirror[sample]!-r)*shade;v+=(mirror[sample+1]!-v)*shade;bl+=(mirror[sample+2]!-bl)*shade;
        }
        if(lit) {
          const lamp=Math.max(west?lamps[sample]!:0,east?lamps[sample+1]!:0);
          const warm=Math.max(lamp,glass[sample]!),cyan=glass[sample+1]!,red=glass[sample+2]!;
          const ray=Math.max(warm,red,cyan);
          if(ray>5) {
            // Fixed optical centre, alternating connected facets and dark
            // gaps: no globally oscillating emissive brightness.
            const slope=.71*ripple+.32*grain+.29*swell+strike*1.7;
            const facet=slope<-.91?.075:slope<-.49?.32:slope<-.04?.66:slope<.55?.94:1.22;
            const gain=clamp(ray/158*(.67+(facet-.74)*(.68+rough*.44)),0,1)*power;
            if(warm===ray) {
              const white=slope>.37&&gain>.74;
              r+=(255-r)*gain;v+=((white?234:101+gain*94)-v)*gain;bl+=((white?151:48+gain*49)-bl)*gain;
            } else {
              const blue=cyan>red*.94;
              r+=((blue?90:255)-r)*gain;v+=((blue?255:134)-v)*gain;bl+=((blue?238:97)-bl)*gain;
            }
          }
        }
        const foam=Math.min(.93,clamp((crest-1.57)*.42,0,.48)+Math.max(0,strike)*.52);
        dst[p]=r+(colors[21]!-r)*foam;dst[p+1]=v+(colors[22]!-v)*foam;dst[p+2]=bl+(colors[23]!-bl)*foam;
      }
    }
    this.sparkle(dst,sky,t);
    this.float(dst,src,g.sky,t);
  }
  // Short glints ride the illuminated side of a swell. Stagger the two
  // broken ends so that they gather, lengthen and recede in succession.
  private sparkle(dst:Pixels,sky:Sky,t:number) {
    const strength=sky==='sun'?.97:sky==='after'?.7:sky==='night'?.54:.35;
    const ink=poolData.palette[sky];
    for(const dot of this.lights) {
      const age=(t+dot.phase*dot.period)%dot.period;
      if(age>1.23) continue;
      const x=dot.x-Math.floor(age*13),y=dot.y-Math.floor(age*4.1);
      const phase=4*(((dot.y-top)&255)*512+(dot.x&511));
      const length=5+this.waves[phase]!/23;
      for(let side=0;side<2;side++) {
        const a=age-side*.23;
        if(a<=0||a>=1) continue;
        const pulse=4*a*(1-a),reach=Math.floor(length*(side?.55:1)*pulse*pulse);
        const row=(y+side*3)*width+x+side*6;
        for(let dx=-reach;dx<=reach;dx++) {
          const n=row+dx,p=4*n, q=4*(n-offset);
          if(!this.bed[q]||this.shadow[sky][q+1]) continue;
          const f=pulse*strength*(side?.65:1)*(1-.7*Math.abs(dx)/(1+reach));
          blend(dst,p,ink[21]!,ink[22]!,ink[23]!,f);
          if(f>.8&&Math.abs(dx)<2&&this.bed[q+width*4]) glow(dst,p+width*4,53,47,34);
        }
      }
    }
  }
  private float(dst:Pixels,src:Pixels,sky:Sky,t:number) {
    const w=this.waves;
    for(const p of this.covered) this.surface[p+1]=1;
    this.covered.length=0;
    for(const bud of this.buds) {
      const {x,y,span,leaves,flowers,edge}=bud;
      const y0=y-top+t*4.1,j=Math.floor(y0),f=y0-j;
      const i=4*((x+Math.floor(t*13))&511);
      const a=w[((j&255)<<11)+i]!,b=w[(((j+1)&255)<<11)+i]!;
      const lean=clamp((a*(1-f)+b*f-128)/85,-1,1);
      const phase=t*2.8+x*.033+y*.064;
      const dx=Math.round(1.8*Math.sin(phase*.45)+lean*1.5);
      const heave=Math.sin(phase)*1.3+lean*(.82+chop[sky]);
      // The contact shadow moves with the pads and remains outside the rim.
      for(const p of edge) {
        const tilt=lean*((p/4)%width-x)*3.4/span;
        const q=p+4*(dx+width*(Math.round(heave+tilt)+2));
        if(!this.bed[q-4*offset]) continue;
        blend(dst,q,8,22,37,.55);
        if(tilt>.31&&this.bed[q-4*offset+4*width]) glow(dst,q+4*width,28,43,45);
      }
      for(let layer=0;layer<2;layer++) {
        const lag=layer?.67*(Math.sin(phase-.68)-Math.sin(phase)):0;
        for(const p of layer?flowers:leaves) {
          const tilt=lean*((p/4)%width-x)*3.4/span;
          const q=p+4*(dx+width*Math.round(heave+tilt+lag));
          if(!this.bed[q-4*offset]) continue;
          this.covered.push(q);this.surface[q+1]=4;
          dst[q]=src[p]!;dst[q+1]=src[p+1]!;dst[q+2]=src[p+2]!;
        }
      }
    }
  }
}
