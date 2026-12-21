import { ground, type Patch } from './core/garden';
import { type Pen, bud, glow, oval, random, sin, cos, star, tau } from './paint';

const soil=['#855469','#197469','#a04434','#7395bf'];
const moss=['#ef96a7','#46c776','#f07938','#d1f5ff'];

export function carpet(c:Pen,patches:Patch[]) {
  for(const {x,season:s,depth} of patches) {
    const y=ground(x);
    c.globalAlpha=.9*depth;
    glow(c,x,y+12,39,moss[s]+'35');
    oval(c,x,y+14,11,19+8*depth,soil[s]!);
    if(s===3)oval(c,x,y+10,14,18+4*cos(x*1.2),'#b6e0f4');
  }
  for(const {x,season:s,depth} of patches) {
    const y=ground(x),r=random(x*x*10121);
    c.globalAlpha=depth;
    if(s===3) {
      oval(c,x,y+3,16,11+r()*6,'#f2ffff');
      oval(c,x,y+17+r()*8,12,6+r()*5,'#dcf5ff');
      for(let i=0;i<7;i++)oval(c,x+r()*12-5,y+18+r()*28,r()*2+.5,1.4,'#e9ffff');
      if(x%32===10)bud(c,s,x,y+30,.5,r(),.5);
    }else if(s===0) {
      for(let i=0;i<7;i++) {
        const d=y+r()*36;
        oval(c,x+r()*8,d,4.2,2.1,r()>.5?'#fdbada':'#fa81a8',r()-.55);
      }
      bud(c,s,x,y-6+r()*24,.47+.3*r(),r(),r());
      if(x%16===2)bud(c,s,x-4,y+23+r()*13,.48,r(),r());
    }else if(s===1) {
      for(let i=0;i<9;i++) {
        const offset=r()*15-8;
        oval(c,x+offset,y+r()*23,1+r()*3,7+r()*19,r()>.45?'#0a915c':'#4bba63',offset*.1);
      }
      bud(c,1,x,y+19,.83,r()*2-1,.7);bud(c,s,x-2,y+29+r()*7,.59,r()-.42,.29);
      oval(c,x,y-7+r()*33,1.6,1.9,'#ffed71');
    }else {
      for(let i=0;i<7;i++) {
        oval(c,x+r()*9-4,y+7+r()*32,5,2.9,r()>.5?'#ef7131':'#ffb452',r()-.5);
      }
      bud(c,2,x,y+4+r()*12,.69,r()*tau,r());
      bud(c,2,x,y+21+r()*14,.45,r()*tau,r());
    }
  }
  c.globalAlpha=1;
}

export function weather(c:Pen,patches:Patch[],clock:number) {
  for(const {x,season:s,tip,depth} of patches) {
    const end=ground(x)+7, start=Math.min(tip.y-(s===3?97:19),end-83);
    const phase=x*2.456;
    const travel=clock*(.135+.032*sin(x))+phase;
    const t=travel%1;
    const px=x+sin(phase+clock*1.7)*11;
    const y=start+(end-start)*t;
    c.globalAlpha=depth*Math.min(1,6*t,6*(1-t));
    if(s===0) {
      oval(c,px,y,1.2+Math.abs(cos(clock*3+x)),4,'#ffd9e5',clock*1.9+x);
    }else if(s===1) {
      const h=end-47+sin(clock+x)*34;
      glow(c,px,h,13,'#e3ff65bd');star(c,px,h,3+sin(clock*2+x),'#ffffaa');
      if(x%48===10) {
        const flap=1+3*Math.abs(sin(clock*11));
        oval(c,px-flap,y,flap,5,'#fff785',-.44);oval(c,px+flap,y,flap,5,'#ffba52',.44);
      }
    }else if(s===2) {
      if(x%16===2)bud(c,s,px,y,.39,phase+clock*1.5,sin(phase)*.5+.5);
    }else {
      oval(c,px,y,1.8,1.8,'#edffff');
      const h=start+(end-start)*((travel+.54)%1);
      oval(c,x,h,1.12,1.12,'#ffffff');
      if(x%32===2)bud(c,s,px-7,y+8,.44,clock,.5);
    }
  }
  c.globalAlpha=1;
}
