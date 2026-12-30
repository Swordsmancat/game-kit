import { MathUtils, Vector3, Vector4 } from 'three';
import type { Camp, Site } from '../scene';
import { shots as previous } from '../v2/direction';
import { toeReach } from './ranger';

const shots={
  ...previous,
  approach:{x:2.52,y:.958,z:2.04,yaw:-.17,tilt:.433,radius:6.42},
  still:{x:.65,y:.55,z:.38,yaw:-.552,tilt:.416,radius:5.77},
  bank:{x:.3,y:.86,z:-.21,yaw:-.436,tilt:.146,radius:9.72},
  crossing:{x:.15,y:.81,z:-.66,yaw:-.287,tilt:.133,radius:8.98},
  hearth:{x:3.94,y:1.05,z:-1.89,yaw:-.15,tilt:.156,radius:7.14},
  rear:{...previous.rear,radius:8.3},
};
type Shot=keyof typeof shots;
type Mode='bank'|'tour'|'wall'|'free';
const fields=['x','y','z','yaw','tilt','radius'] as const;
const {smoothstep,clamp,lerp}=MathUtils;
const bankTime=2.2, rise=7.5, depart=8.32, arrival=13.25;
const route=[
  [0,3.62,2.2],[bankTime,1.38,.84],[depart,1.38,.84],[9.36,.21,.53],[10.72,.05,-1.13],
  [12.32,2.06,-1.18],[arrival,3.22,-1.04],
] as const;
const behind=[
  [0,4.13,-3.52],[1.7,4.13,-3.52],[3.24,2.14,-3.52],[4.86,2.14,-5.64],[6.56,4.34,-5.64],
] as const;

export class Direction {
  readonly foot=new Vector3();
  readonly aim=new Vector3();
  readonly pose={...shots.approach};
  readonly goal={...shots.approach};
  readonly steps=Array.from({length:6},()=>new Vector4(0,0,-20,0));
  readonly keys=new Set<string>();
  mode:Mode='tour';
  shot:Shot='approach';
  elapsed=0; time=0; stride=0; sit=0; gaze=0; settle=0; facing=Math.PI; moving=false; walkingTo=false;
  night=0; rain=0; wet=0; weather=0; dusk=false; automaticSky=true;
  torch=false; paused=false; rest=false; follow=false; contacts=0;
  private heading=Math.PI;
  private fireOverride:boolean|undefined;
  private restTime=0;
  private lastSeat=0;
  get fireLevel(){
    if(this.fireOverride!==undefined)return Number(this.fireOverride);
    return Math.max(smoothstep(this.night,.39,.75),1-smoothstep(this.foot.distanceTo(this.camp.flame),1.7,3.56));
  }
  get fire(){return this.fireLevel>.04;}
  set fire(lit:boolean){this.fireOverride=lit;}
  constructor(readonly site:Site,readonly camp:Camp){this.start('tour');}

  start(mode:Exclude<Mode,'free'>){
    this.mode=mode;this.time=this.elapsed=0;this.paused=this.follow=this.walkingTo=this.rest=false;
    this.moving=false;
    this.gaze=this.settle=this.sit=this.stride=this.contacts=this.restTime=0;
    this.automaticSky=true;this.fireOverride=undefined;
    this.torch=this.dusk=mode==='wall';this.night=this.dusk?1:.28;
    this.shot=mode==='wall'?'rear':'approach';
    this.heading=mode==='wall'?Math.PI:Math.atan2(-1.36,-2.24);
    for(const wave of this.steps)wave.z=-20;
    const [,x,z]=mode==='wall'?behind[0]:route[0];
    this.foot.set(x,this.site.height(x,z),z);
    this.update(0);
  }
  release(){
    if(this.mode!=='free'){
      Object.assign(this.goal,this.pose);this.rest=this.sit>.5;
      this.mode='free';this.restTime=this.gaze>0?1.85:0;
    }
    this.walkingTo=false;
  }
  select(shot:Shot){
    this.release();this.follow=false;this.shot=shot;Object.assign(this.goal,shots[shot]);
  }
  private fly(from:Shot,to:Shot,t:number){
    const blend=smoothstep(t,0,1);
    for(const key of fields)this.pose[key]=lerp(shots[from][key],shots[to][key],blend);
    this.shot=blend<.5?from:to;
  }
  private blocked(x:number,z:number){
    if(x< -6.4||x>8.25||z< -7.4||z>6.8)return true;
    const w=this.camp.wall;
    if(Math.abs(z-w.z)<.42&&Math.abs(x-w.x)<w.halfWidth+.28)return true;
    for(const o of this.site.obstacles)if((x-o.x)**2+(z-o.z)**2<(o.r+.195)**2)return true;
    return false;
  }
  private travel(dx:number,dz:number){
    const {x,z}=this.foot;
    if(!this.blocked(x+dx,z))this.foot.x+=dx;
    if(!this.blocked(this.foot.x,z+dz))this.foot.z+=dz;
    dx=this.foot.x-x;dz=this.foot.z-z;
    const dist=Math.hypot(dx,dz);
    if(dist<.00001){this.walkingTo=false;return;}
    this.moving=true;this.heading=Math.atan2(dz,dx);
    const before=Math.floor(this.stride/Math.PI);
    this.stride+=dist*(Math.PI/.528);
    const step=Math.floor(this.stride/Math.PI);
    if(step!==before && this.site.height(this.foot.x,this.foot.z)<-.01){
      const side=step%2===0?.084:-.084;
      this.steps[this.contacts++%this.steps.length]!.set(this.foot.x-dz/dist*side,this.foot.z+dx/dist*side,this.time,side);
    }
  }
  private track(points:readonly (readonly [number,number,number])[]){
    for(let i=1;i<points.length;i++){
      const [end,x,z]=points[i]!;
      if(this.elapsed>end&&i<points.length-1)continue;
      const [start,sx,sz]=points[i-1]!;
      let u=clamp((this.elapsed-start)/(end-start),0,1);
      // Ease only the final footfall, keeping the travel distance in sync with the gait.
      if((end===bankTime||end===arrival)&&u>.85){const t=(u-.85)/.15;u=.85+.15*(t+t*t-t*t*t);}
      this.travel(lerp(sx,x,u)-this.foot.x,lerp(sz,z,u)-this.foot.z);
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
    if(d>.045){
      if(!this.follow){
        this.goal.radius=clamp(this.goal.radius,7.6,12.8);
        this.goal.tilt=clamp(this.goal.tilt,.21,.86);
      }
      this.rest=false;this.follow=true;
      // Keep the bracing hand and planted heel fixed until the stand finishes.
      if(this.sit===0&&dt>0){
        const amount=Math.min(1,dt*2.56/d);
        this.travel(dx*amount,dz*amount);
      }
    }else this.walkingTo=false;
    this.sit=clamp(this.sit+(this.rest?1:-3.2)*dt,0,1);
    this.restTime=this.rest&&this.sit===1?this.restTime+dt:0;
    this.gaze=clamp(this.gaze+(this.restTime>1&&this.foot.x<3?1:-1)*dt*1.8,0,1);
    if(this.follow){
      this.goal.x=this.foot.x-.26*cs-.74*sn;
      this.goal.z=this.foot.z+.26*sn-.74*cs;
      this.goal.y=.77+this.foot.y;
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
      if(!this.paused)this.track(behind);
      Object.assign(this.pose,shots.rear);
    }else{
      const full=this.mode==='tour';
      if(!this.paused&&(full||t<depart))this.track(route);
      this.sit=smoothstep(t,2.55,3.75)-(full?smoothstep(t,rise,depart):0);
      this.gaze=smoothstep(t,4.8,5.4)-(full?smoothstep(t,rise,8.02):0);
      if(t>=bankTime&&(!full||t<depart))this.heading=Math.PI-this.pose.yaw;
      if(t<5.56)this.fly('approach','still',t/2.28);
      else if(!full||t<rise)this.fly('still','bank',(t-5.56)/1.79);
      else if(t<10.62)this.fly('bank','crossing',(t-rise)/3.12);
      else this.fly('crossing','hearth',(t-10.62)/3.89);
      if(full&&t>=arrival){this.sit=smoothstep(t,13.56,14.61);this.heading=0;}
    }
    this.facing=this.heading+this.pose.yaw;
    if(this.sit>0&&!this.moving)this.facing=this.foot.x<3?Math.PI:0;
    this.foot.y=Math.max(-.14,this.site.height(this.foot.x,this.foot.z));
    if(before<.9&&this.sit>=.9){
      this.lastSeat=this.time;
      const reach=this.foot.x<3?-toeReach:toeReach;
      const x=this.foot.x+reach*Math.cos(this.pose.yaw),z=this.foot.z-reach*Math.sin(this.pose.yaw);
      if(this.foot.y<.09&&this.site.shore(x,z)<0)this.steps[this.contacts++%this.steps.length]!.set(x,z,this.time,0);
    }
    this.settle=this.sit>=.9?smoothstep(this.time-this.lastSeat,0,.46):0;
    const fade=this.paused?1:1-Math.exp(-dt*3.1);
    if(!this.automaticSky)this.night+=fade*(Number(this.dusk)-this.night);
    this.rain+=fade*(Number(this.weather===1)-this.rain);
    this.wet+=fade*(Number(this.weather!==0)-this.wet);
  }
}
