import { clamp, type Point } from './core/ground';
import type { Walk } from './core/walk';
import { blend, glow, type Pixels } from './weather';

export function halo(dst:Pixels,w:number,x:number,y:number,r:number,k:number) {
  for(let j=-r;j<=r;j++) for(let i=-r;i<=r;i++) {
    if(x+i<0 || x+i>=w) continue;
    const t=1-(i*i+j*j)/(r*r);
    if(t>0) glow(dst,((y+j)*w+x+i)*4,68*k*t*t,35*k*t*t,9*k*t*t);
  }
}

// A vertical sprite at fixed depth intersects a pillar where that surface's
// projected ground contact is closer to the camera than the actor's foot.
function behind(mask:Pixels,p:number,y:number,foot:number) {
  const kind=mask[p+1];
  return (kind===4||kind===5||kind===6)&&y+mask[p]!>foot+1;
}

export class Figure {
  hidden=0;
  reflected=0;
  lit=0;
  private hiddenPixels:number[]=[];
  private under=new Uint8ClampedArray(64*64*3);
  constructor(private sheet:Pixels,private lanterns:Point[][]){}
  paint(game:Walk,dst:Pixels,mask:Pixels,w:number,debug:boolean) {
    const row=game.direction, frame=game.frame;
    const source=(row*64*768+frame*64)*4;
    const x=Math.round(game.pos[0]),y=Math.round(game.depth),foot=game.pos[1];
    const [lx,ly]=this.lanterns[row]![frame]!;
    const lightX=x+lx-32,lightY=y+ly-54;
    const night=game.sky==='night', indoors=game.room, covered=game.covered;
    const beam=indoors?.7:night?1:game.sky==='sun'?.16:.48;
    const flicker=beam*(.94+.065*Math.sin(game.time*7)+.038*Math.sin(game.time*15.3));
    const mirrorFoot=Math.round(foot+(foot-y)+game.garden.waterDrop*2);
    const occluded=behind(mask,(lightY*w+lightX)*4,lightY,foot);
    // Downward pool of warm light and a contact shadow on the receiver only.
    for(let v=-17;v<=17;v++) for(let u=-52;u<=52;u++) {
      if(x+u<0||x+u>=w) continue;
      const p=((y+v)*w+x+u)*4;
      if(!indoors && mask[p+1]!==2 && mask[p+1]!==3) continue;
      const d=((x+u-lightX)/34)**2+(v/16)**2;
      if(d<1&&!occluded){
        const a=(1-d)**2*flicker;
        glow(dst,p,79*a,39*a,10*a);
      }
      const shadow=1-((u+1)/13)**2-((v+1)/4.5)**2;
      if(shadow>0) blend(dst,p,14,10,29,Math.sqrt(shadow)*.75);
    }
    let warmth=0,direction=0;
    if(!indoors && game.sky!=='sun') {
      for(let i=0;i<=2;i++) {
        if(i<2 && game.off&(1<<i)) continue;
        const lamp=i===2?game.garden.door:game.garden.lamps[i]!;
        const value=Math.max(0,1-Math.hypot(x-lamp[0],(foot-lamp[1])*2)/(i===2?81:99));
        warmth+=value*(i===2?.6+game.door:1);direction+=Math.sign(lamp[0]-x)*value;
      }
    }
    this.lit=warmth;
    const ambient=indoors?.93:night?.74:game.sky==='rain'?.83:1;
    const base=ambient-(covered&&!indoors?.09:0);
    const height=dst.length/(4*w);
    let visible=0;this.hiddenPixels.length=0;this.reflected=0;
    for(let j=0;j<64;j++) {
      const v=y+j-54;
      const reflectedY=mirrorFoot+53-j;
      const wave=Math.round(Math.sin(game.time*3+j*.63)*1.45+Math.sin(game.time*2.17-j*1.27)*1.3);
      for(let i=0;i<64;i++) {
        const s=source+(j*768+i)*4;
        if(!this.sheet[s+3]) continue;
        const u=x+i-32,p=(v*w+u)*4;
        if(u<0||u>=w) continue;
        const dx=i-lx,dy=j-ly;
        const hot=dx*dx+dy*dy<25;
        const lit=clamp(warmth*.38+direction*(i-32)*.06,0,1.2)+flicker*Math.max(0,1-Math.hypot(dx,dy)/16)*.56;
        const r=hot?this.sheet[s]!:this.sheet[s]!*base+lit*89;
        const g=hot?this.sheet[s+1]!:this.sheet[s+1]!*base+lit*41;
        const b=hot?this.sheet[s+2]!:this.sheet[s+2]!*(base+.09)+lit*8;
        if(!indoors&&reflectedY<height) {
          const q=(reflectedY*w+u+wave)*4;
          if(mask[q+1]===1) {
            const gleam=.42+.16*Math.sin(game.time*2.9+j*1.51);
            blend(dst,q,r*.92,g,b+13,hot?.86:gleam);this.reflected++;
          }
        }
        if(behind(mask,p,v,foot)) {
          const n=this.hiddenPixels.length*3;
          this.under[n]=r;this.under[n+1]=g;this.under[n+2]=b;
          this.hiddenPixels.push(p);continue;
        }
        visible++;dst[p]=r;dst[p+1]=g;dst[p+2]=b;
      }
    }
    this.hidden=this.hiddenPixels.length;
    // The foreground fades only over the hero. Keep narrow edges fully opaque.
    const reveal=clamp((this.hidden/(this.hidden+visible)-.23)*1.45,0,.69);
    if(debug||reveal>0) for(let i=0;i<this.hidden;i++) {
      const p=this.hiddenPixels[i]!,n=i*3;
      if(debug) blend(dst,p,255,102,131,.89);
      else blend(dst,p,this.under[n]!,this.under[n+1]!,this.under[n+2]!,reveal);
    }
    if(!occluded&&lightX>=0&&lightX<w) halo(dst,w,lightX,lightY,14,flicker);
    if(!indoors) {
      const ry=mirrorFoot+53-ly;
      for(let a=-13;a<=13;a++) for(let b=-9;b<=9;b++) {
        const p=4*((ry+a)*w+lightX+b+Math.round(Math.sin(a*1.1+game.time*2)*2));
        if(mask[p+1]!==1) continue;
        const k=Math.max(0,1-Math.abs(a)/14-Math.abs(b)/10)**2*flicker;
        glow(dst,p,k*154,k*85,k*29);
      }
    }
    if(game.wet && game.moving) {
      const progress=game.gait%12/12;
      for(let i=-3;i<=3;i++) {
        const p=4*((y-Math.round(3*Math.sin(progress*3.14)*(1+Math.abs(i)/3)))*w+x+Math.round(i*4*progress));
        if(mask[p+1]===2) blend(dst,p,185,226,251,(1-progress)*.86);
      }
    }
  }
}
