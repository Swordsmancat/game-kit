import { MathUtils, Vector3, Vector4 } from 'three';
import type { Camp, Site } from '../scene';

export const shots={
  approach:{x:.97,y:.48,z:.76,yaw:.12,tilt:.736,radius:12.95},
  bank:{x:-1.07,y:1.11,z:.44,yaw:-.054,tilt:.137,radius:11.79},
  crossing:{x:-.02,y:.78,z:.06,yaw:-.08,tilt:.32,radius:10.1},
  hearth:{x:4.26,y:1.34,z:-2.27,yaw:-.165,tilt:.185,radius:8.1},
  rear:{x:4.25,y:1.01,z:-4.54,yaw:Math.PI,tilt:.47,radius:6.65},
  original:{x:-.82,y:1.07,z:.75,yaw:-.105,tilt:.118,radius:9.78},
  wide:{x:.57,y:1.14,z:.32,yaw:.02,tilt:.225,radius:12.8},
  high:{x:.57,y:.75,z:.32,yaw:.02,tilt:.747,radius:13.2},
};
export type Shot=keyof typeof shots;
export type Mode='bank'|'tour'|'wall'|'free';
const fields=['x','y','z','yaw','tilt','radius'] as const;
const {smoothstep,clamp}=MathUtils;
const route=[
  // Arrival time, x, z. Stop on the bank, cross the shallows, then walk up the slope.
  [0,3.62,2.2],[2,1.38,.84],[6.56,1.38,.84],[7.58,.21,.53],[8.86,.05,-1.13],
  [10.5,2.06,-1.18],[11.45,3.22,-1.04],[12.55,3.22,-1.04],
] as const;
const rearWalk=[
  [0,4.13,-3.52],[1.7,4.13,-3.52],[3.24,2.14,-3.52],[4.86,2.14,-5.64],[6.56,4.34,-5.64],
] as const;
type Waypoint=readonly [number,number,number];

export class Direction {
  readonly foot=new Vector3();
  readonly aim=new Vector3();
  readonly pose={...shots.approach};
  readonly goal={...shots.approach};
  readonly steps=Array.from({length:6},()=>new Vector4(0,0,-20,0));
  readonly keys=new Set<string>();
  readonly site:Site;
  readonly camp:Camp;
  mode:Mode='bank';
  shot:Shot='approach';
  elapsed=0; time=0; stride=0; sit=0; facing=Math.PI; moving=false; walkingTo=false;
  night=0; rain=0; wet=0; weather=0; dusk=false; automaticSky=true;
  torch=false; paused=false; rest=false; follow=false; contacts=0;
  private fireOverride:boolean|undefined;
  get fire(){return this.fireOverride??(this.night>.21);}
  set fire(lit:boolean){this.fireOverride=lit;}
  get fireLevel(){return this.fireOverride===undefined?smoothstep(this.night,.21,.56):Number(this.fireOverride);}
  fixedCamera=false;
  private heading=Math.PI;
  constructor(site:Site,camp:Camp) {this.site=site;this.camp=camp;this.start('bank');}

  start(mode:Exclude<Mode,'free'>){
    this.mode=mode;this.elapsed=0;this.paused=this.follow=this.walkingTo=this.rest=false;
    this.moving=false;
    this.sit=this.stride=this.contacts=0; this.automaticSky=true;this.fireOverride=undefined;
    this.torch=this.dusk=mode==='wall'; this.night=Number(this.dusk);
    this.shot=mode==='wall'?'rear':'approach';
    this.heading=mode==='wall'?Math.PI:Math.atan2(-1.36,-2.15);
    for(const wave of this.steps) wave.z=-20;
    const [,x,z]=mode==='wall'?rearWalk[0]:route[0];
    this.foot.set(x,this.site.height(x,z),z);
    this.update(0);
  }
  release(){
    if(this.mode!=='free'){
      Object.assign(this.goal,this.pose);this.rest=this.sit>.5;
      this.mode='free'; this.dusk=this.night>.5;
    }
    this.walkingTo=false;
  }
  compare(){
    this.select('original');this.heading=0;this.foot.set(1.65,0,2);
    this.torch=this.fire=this.paused=true;this.time=1.65;
  }
  select(shot:Shot){
    this.release(); this.follow=false; this.shot=shot; Object.assign(this.goal,shots[shot]);
  }
  private fly(from:Shot,to:Shot,t:number){
    const blend=smoothstep(t,0,1);
    for(const key of fields) this.pose[key]=MathUtils.lerp(shots[from][key],shots[to][key],blend);
    this.shot=blend<.5?from:to;
  }
  private blocked(x:number,z:number){
    if(x< -6.4||x>8.25||z< -7.4||z>6.8)return true;
    const w=this.camp.wall;
    if(Math.abs(z-w.z)<.42&&Math.abs(x-w.x)<w.halfWidth+.28) return true;
    for(const o of this.site.obstacles) if((x-o.x)**2+(z-o.z)**2<(o.r+.195)**2)return true;
    return false;
  }
  private travel(dx:number,dz:number){
    const {x,z}=this.foot;
    if(!this.blocked(x+dx,z)) this.foot.x+=dx;
    if(!this.blocked(this.foot.x,z+dz)) this.foot.z+=dz;
    dx=this.foot.x-x;dz=this.foot.z-z;
    const dist=Math.hypot(dx,dz);
    if(dist<.00001){this.walkingTo=false;return;}
    this.moving=true;
    this.heading=Math.atan2(dz,dx);
    const previous=Math.floor(this.stride/Math.PI);
    this.stride+=dist*(Math.PI/.528);
    const step=Math.floor(this.stride/Math.PI);
    if(step!==previous && this.site.height(this.foot.x,this.foot.z)<-.01){
      const side=step%2===0?.084:-.084;
      this.steps[this.contacts++%this.steps.length]!.set(this.foot.x-dz/dist*side,this.foot.z+dx/dist*side,this.time,side);
    }
  }
  private track(points:readonly Waypoint[]){
    for(let i=1;i<points.length;i++){
      const [end,x,z]=points[i]!;
      if(this.elapsed>end && i<points.length-1) continue;
      const [start,sx,sz]=points[i-1]!;
      const u=clamp((this.elapsed-start)/(end-start),0,1);
      this.travel(MathUtils.lerp(sx,x,u)-this.foot.x,MathUtils.lerp(sz,z,u)-this.foot.z);
      break;
    }
  }
  private manual(dt:number){
    const k=this.keys;
    const right=Number(k.has('KeyD'))-Number(k.has('KeyA')), down=Number(k.has('KeyS'))-Number(k.has('KeyW'));
    const cs=Math.cos(this.pose.yaw),sn=Math.sin(this.pose.yaw);
    const dx=this.walkingTo?this.aim.x-this.foot.x:right*cs+down*sn;
    const dz=this.walkingTo?this.aim.z-this.foot.z:down*cs-right*sn;
    const d=Math.hypot(dx,dz);
    if(d>.045) {
      if(!this.follow && this.shot==='hearth'){
        this.goal.radius=shots.crossing.radius;this.goal.tilt=shots.crossing.tilt;
      }
      this.rest=false;this.follow=true;
      const amount=Math.min(1,dt*2.56/d)*(1-this.sit);
      if(amount>0)this.travel(dx*amount,dz*amount);
    } else this.walkingTo=false;
    this.sit=clamp(this.sit+(this.rest?1:-1)*dt*2.9,0,1);
    if(this.follow){
      this.goal.x=this.foot.x-.26*cs-.74*sn;
      this.goal.z=this.foot.z+.26*sn-.74*cs;
      this.goal.y=.89+.54*this.foot.y;
    }
    this.goal.yaw+=dt*1.18*(Number(k.has('KeyE'))-Number(k.has('KeyQ')));
    const gain=this.paused?1:1-Math.exp(-dt*6.4);
    for(const key of fields){
      const delta=this.goal[key]-this.pose[key];
      this.pose[key]+=key==='yaw'?gain*Math.atan2(Math.sin(delta),Math.cos(delta)):gain*delta;
    }
  }
  update(dt:number){
    const before=this.sit;
    if(!this.paused){this.time+=dt;this.elapsed+=dt;this.moving=false;}
    const t=this.elapsed;
    if(this.mode==='free')this.manual(this.paused?0:dt);
    else if(this.mode==='wall'){
      if(!this.paused) this.track(rearWalk);
      Object.assign(this.pose,shots.rear);
    } else {
      const full=this.mode==='tour';
      if(!this.paused && (full||t<=2.25))this.track(route);
      this.sit=smoothstep(t,1.97,2.52)-(full?smoothstep(t,6.04,6.54):0);
      if(t>=2 && (!full||t<6.5))this.heading=Math.PI;
      if(this.fixedCamera && !full)Object.assign(this.pose,shots.original);
      else if(!full || t<6)this.fly('approach','bank',(t-1.83)/1.42);
      else if(t<8.6)this.fly('bank','crossing',(t-6)/2.18);
      else this.fly('crossing','hearth',(t-8.6)/3.2);
      if(full){
        if(this.automaticSky)this.night=smoothstep(t,8.63,12.75);
        if(t>11.45){this.sit=smoothstep(t,11.87,12.41);this.heading=0;}
      }
    }
    this.facing=this.heading+this.pose.yaw;
    if(this.mode==='free' && this.rest && !this.moving) this.facing=this.foot.x<3?Math.PI:0;
    this.foot.y=Math.max(-.14,this.site.height(this.foot.x,this.foot.z));
    if(before<.87 && this.sit>=.87 && this.foot.y<.09){
      const reach=this.foot.x<3?-.45:.45;
      const x=this.foot.x+reach*Math.cos(this.pose.yaw),z=this.foot.z-reach*Math.sin(this.pose.yaw);
      if(this.site.shore(x,z)<0) this.steps[this.contacts++%this.steps.length]!.set(x,z,this.time,0);
    }
    const fade=this.paused?1:1-Math.exp(-dt*3.1);
    if(!this.automaticSky||this.mode!=='tour')this.night+=fade*(Number(this.dusk)-this.night);
    this.rain+=fade*(Number(this.weather===1)-this.rain);
    this.wet+=fade*(Number(this.weather!==0)-this.wet);
  }
}
