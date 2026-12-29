import type { Sky } from './core/walk';
import { gust } from './breeze';
import { blend, glow, height, width, type Pixels } from './weather';

// PixelFX weather/rain, water/rain-splash and weather/cherry-blossoms use
// seeded trips, tapered trails and ballistic beads. Here trips are timed
// backwards from a projected contact, so skipping a frame never loses a hit.
function sample(seed:number) {
  const a=Math.imul(seed^(seed>>>16),0x7feb352d);
  const b=Math.imul(a^(a>>>15),0x846ca68b);
  return ((b^(b>>>16))>>>0)/4294967296;
}

// East and west lamps, rose window, then the three lancets. The centres
// stay fixed when the lights go out. Only the droplets' illumination changes.
const reflections=[ [809,520], [245,490], [605,607], [372,522], [435,560], [501,588] ] as const;
// Outer lip of the gallery and three exposed points along the chapel gutter.
const eaves=[ [709,123], [370,242], [431,272], [502,307] ] as const;
const poolCount=22, nearCount=poolCount+78;

function light(x:number,y:number,off:number) {
  const west=x<500;
  if(off&(west?1:2))return 0;
  const dx=x-(west?252:822), dy=y-(west?349:379);
  const a=Math.max(0,1-(dx*dx+dy*dy)/4900);
  return a*a;
}

export class Showers {
  private readonly pool:number[]=[];
  private readonly stone:number[]=[];
  private readonly drops=Array.from({length:nearCount+eaves.length},()=>({x:0,y:0,slope:0,len:0,alpha:0}));
  private sky:Sky='sun';
  private time=0;
  private off=0;

  constructor(private readonly mask:Pixels) {
    // Keep only a sparse set of visible receivers, excluding lilies, parapets,
    // pillars, the dry walkway and the two sides of the image.
    for(let i=1;i<=8192;i++) {
      const x=8+Math.floor(sample(i*2)*(width-16)), y=230+Math.floor(sample(i*2+1)*(height-238));
      const n=y*width+x, kind=mask[n*4+1];
      if(kind===1)this.pool.push(n);
      if(kind===2)this.stone.push(n);
    }
  }

  prepare(dst:Pixels,sky:Sky,time:number,off:number,hit:(x:number,y:number,age:number,radius:number)=>void,waterOnly:boolean):void {
    this.time=time;this.off=off;this.sky=sky;
    if(sky==='sun')return;
    if(sky!=='after')for(let i=0;i<(waterOnly?poolCount:nearCount);i++) {
      const drop=this.drops[i]!, pool=i<poolCount, target=reflections[i];
      const lamp=!pool&&i<poolCount+12;
      const period=(pool?2.08:1.5)+sample(i+87)*.63;
      const phase=pool&&!target?(i-reflections.length+sample(143+i))/(poolCount-reflections.length):sample(143+i);
      const clock=time+period*phase, trip=Math.floor(clock/period);
      const seed=Math.imul(trip,31781)+i*13;
      let x:number,y:number;
      if(target){
        x=target[0]+Math.round((sample(seed+2)-.5)*20);
        y=target[1]+Math.round((sample(seed+3)-.5)*28);
      } else if(lamp){
        // The stone aprons in front of both lamp bases stay exposed.
        x=(i%2?254:810)+Math.round((sample(seed+2)-.5)*(i%2?18:32));
        y=(i%2?420:449)+Math.round((sample(seed+3)-.5)*6);
      } else {
        const points=pool?this.pool:this.stone;
        const n=points[Math.floor(sample(seed+1)*points.length)]!;
        x=n%width;y=Math.floor(n/width);
      }
      const speed=(target?545:608)+sample(seed+4)*132;
      const age=clock-trip*period-(y+2)/speed;
      drop.alpha=0;
      if(age<0){
        const wind=gust(time-age-.25,x,sky);
        const slope=.12+.045*sample(seed+5)+.21*wind;
        drop.x=x-age*speed*slope;drop.y=y+age*speed;drop.slope=slope;
        drop.len=(target?20:lamp?17:13)+Math.floor(6*sample(seed+6));
        drop.alpha=(target?.91:pool||lamp?.76:.62)+.12*wind;
      } else if(pool){
        const life=target?.96:.76;
        if(age<life)hit(x,y,age/life,(target?24:12)+sample(seed+7)*7);
      } else if(age<.28)this.splash(dst,x,y,age,sample(seed+8));
    }
    if(waterOnly) return;
    for(let i=0;i<eaves.length;i++) {
      const [u,v]=eaves[i]!, drop=this.drops[nearCount+i]!;
      const period=(sky==='after'?2.38:1.54)+sample(i+191)*.92;
      const clock=time+period*sample(i+234), trip=Math.floor(clock/period);
      const seed=trip*41+i*11, t=clock-trip*period-.26-sample(seed)*.43;
      const drift=4+Math.round(4*sample(seed+1)+5*gust(time-t,u,sky));
      const x=u-drift, y=Math.round(.5*x+(i===0?-87:211));
      const duration=.58+sample(seed+2)*.12, progress=t/duration;
      drop.alpha=0;
      if(t>=-.26&&progress<1){
        const f=Math.max(0,progress);
        drop.x=u-drift*f*f;drop.y=v+(y-v)*f*f;
        drop.slope=drift/(y-v);drop.len=2+Math.floor(f*16);
        drop.alpha=.94*Math.min(1,1+t/.26);
      } else if(progress>=1&&t-duration<.28)this.splash(dst,x,y,t-duration,1);
    }
  }

  private splash(dst:Pixels,x:number,y:number,age:number,size:number) {
    const warm=light(x,y,this.off), fade=1-age/.28;
    const reach=Math.round(1+(2+size*3)*Math.sqrt(1-fade));
    for(let j=-reach;j<=reach;j++) {
      const p=4*(width*y+x+j);
      if(this.mask[p+1]===2)blend(dst,p,193+62*warm,229,255-99*warm,fade*fade*(j===0?.92:.42));
    }
    for(let side=-1;side<=1;side+=2){
      const t=age/(side<0?.2:.16);
      if(t>=1)continue;
      const dx=Math.round(side*(1+t*(3+size*3)));
      const dy=Math.round((side<0?15:11)*t*(1-t)*(.65+.55*size));
      const p=4*((y-dy)*width+x+dx);
      if(this.mask[p+1]===2)blend(dst,p,220+35*warm,244,255-85*warm,.9*(1-t*t));
    }
  }

  falling(dst:Pixels):void {
    if(this.sky==='sun')return this.petals(dst);
    if(this.sky!=='after') {
      this.sheet(dst,true);
      this.sheet(dst,false);
    }
    for(let i=this.sky==='after'?nearCount:0;i<this.drops.length;i++) {
      const d=this.drops[i]!;
      if(d.alpha<=0)continue;
      this.streak(dst,d.x,d.y,d.slope,d.len,d.alpha,false);
      if(i>=nearCount){
        // A heavier bead gathers below the lip. Give it a dark refracted
        // edge so the bright tip survives crossing the sunlit windows.
        const p=4*(Math.round(d.y)*width+Math.round(d.x));
        blend(dst,p-4,85,135,173,.94*d.alpha);
        blend(dst,p,242,253,255,d.alpha);
        blend(dst,p-4*width-4,62,105,151,.76*d.alpha);
        if(d.len>=8){
          const q=p+4-(d.len-1)*4*width;
          blend(dst,q,219,244,255,d.alpha*.83);
          blend(dst,q-4*width,127,186,227,d.alpha*.74);
        }
      }
    }
  }

  private sheet(dst:Pixels,far:boolean) {
    const count=far?560:390;
    for(let i=0;i<count;i++) {
      const id=far?i+1:i+997;
      const duration=(far?1.06:.75)+sample(id+1201)*.45;
      const clock=this.time/duration+sample(id), trip=Math.floor(clock), t=clock-trip;
      const seed=Math.imul(trip,10007)+id*7;
      const x0=sample(seed+1)*(width+270), y=t*((far?310:505)+sample(seed+2)*360);
      if(y>height+16)continue;
      const wind=gust(this.time+(.55-t)*duration,x0-70,this.sky);
      const slope=.125+sample(seed+3)*.052+wind*(far?.17:.23);
      const x=x0-y*slope;
      if(x< -8||x>=width)continue;
      const alpha=(far?.23:.47)*(.78+.38*sample(seed+4)+.38*wind)*Math.min(1,(1-t)*5);
      this.streak(dst,x,y,slope,(far?4:11)+Math.floor(sample(seed+5)*5),alpha,far);
    }
  }

  private streak(dst:Pixels,x:number,y:number,slope:number,len:number,alpha:number,far:boolean) {
    const warm=light(x,y,this.off), r=193+62*warm, b=255-103*warm;
    const strength=alpha*(1+warm), bottom=Math.round(y);
    for(let j=0;j<len;j++) {
      const u=Math.round(x+j*slope), v=bottom-j;
      if(v<0||u>=width)break;
      if(u<0||v>=height)continue;
      // The whole opening under the gallery roof, including the benches
      // and the space a standing visitor occupies above the dry floor.
      if(u>=710&&v>=.5*u-233&&v<=.5*u-109)continue;
      const p=(v*width+u)*4, kind=this.mask[p+1];
      if(kind===3||(far&&(kind===5||kind===4)))continue;
      const a=(j<2?1:j<len*.42?.72:.64*(1-j/len))*strength;
      blend(dst,p,r,227,b,Math.min(1,a));
      if(j<3&&warm>0){
        glow(dst,p,80*warm*a,35*warm*a,9*warm*a);
        glow(dst,p-4,41*warm*a,22*warm*a,4*warm*a);
        glow(dst,p+4,41*warm*a,22*warm*a,4*warm*a);
      }
    }
  }

  private petals(dst:Pixels) {
    for(let i=0;i<7;i++) {
      const period=7+sample(i+334)*5, clock=this.time+period*sample(i+909);
      const trip=Math.floor(clock/period), t=clock-trip*period;
      if(t>4)continue;
      const lilac=i<4, seed=i*13+trip*997;
      // The first exposed tassel sheds out past the west end of the walk.
      const u=(lilac?741:126)+sample(seed+4)*(lilac?12:94);
      const phase=t*(3+sample(seed+2)*1.3)+i;
      const drift=lilac?14*t+38*(1-Math.exp(-2*t)):18*t;
      const x=Math.round(u-drift-22*gust(this.time,u,'sun')+8*Math.sin(phase));
      const y=Math.round((lilac?153:177)+19*sample(seed+3)+t*38+4*Math.cos(phase));
      const face=Math.cos(1.48*phase), a=Math.min(1,t*3,4-t);
      const p=4*(y*width+x), dy=Math.round(Math.sin(phase)*1.18)*width*4;
      blend(dst,p,252,lilac?202:186,lilac?255:78,a);
      blend(dst,p-4-dy,255,lilac?235:227,lilac?249:113,a);
      blend(dst,p+4+dy,lilac?191:210,lilac?115:99,lilac?207:34,a);
      if(Math.abs(face)>.35){
        const q=p+(face<0?-4:4)*width;
        blend(dst,q,lilac?215:241,148,lilac?219:56,a);
        blend(dst,q-4-dy,lilac?237:252,181,lilac?240:61,a);
        blend(dst,q+4+dy,lilac?140:164,lilac?79:67,lilac?166:37,a);
      }
    }
  }
}
