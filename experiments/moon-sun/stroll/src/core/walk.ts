import { Ground, bank, clamp, distance, inside, rise, type Point, type Garden, type Chapel } from './ground';

export const skies=['sun','rain','after','night'] as const;
export type Sky=typeof skies[number];
export type Action='enter'|'exit'|'sit'|'stand'|'watch'|'leave'|'west'|'east'|'bell';
export interface Target { action:Action; point:Point; seat?:number }
export const tick=1/60;
const stride=12;
const facing=(dx:number,dy:number)=>(Math.round(Math.atan2(dx,dy)*4/Math.PI)+8)%8;
const lightActions=['west','east'] as const;

export class Walk {
  readonly outside: Ground;
  readonly inside: Ground;
  pos:Point;
  room=false;
  sky:Sky='night';
  off=0;
  direction=7;
  gait=0;
  steps=0;
  moving=false;
  sitting=-1;
  watching=false;
  crossing=0;
  gesture=0;
  rings=0;
  time=0;
  path:Point[]=[];
  private arrival?:Target;
  constructor(readonly garden:Garden, readonly chapel:Chapel) {
    this.outside=new Ground(garden); this.inside=new Ground(chapel);
    this.pos=[...garden.spawn];
  }
  get ground(){return this.room?this.inside:this.outside;}
  get elevation(){return this.room?0:rise(this.garden,...this.pos);}
  get covered(){return this.room||inside(...this.pos,this.garden.cover);}
  get wet(){return !this.covered&&(this.sky==='rain'||this.sky==='night');}
  get depth(){return this.pos[1]-this.elevation*24*Math.cos(Math.PI/6);}
  get frame(){
    return this.sitting>=0?10:this.gesture>0?11:this.moving?2+Math.floor(this.gait*4/stride)%8:Math.floor(this.time*1.5)%2;
  }
  get door(){return this.crossing&&!this.room?clamp((46-this.crossing)/18,0,1):0;}
  get fade(){return this.crossing?clamp(1-Math.abs(this.crossing-17)/12,0,1):0;}
  nearby(prefer?:Action):Target|undefined {
    if(this.crossing) return;
    const p=this.pos;
    if(this.room) {
      if(distance(p,this.chapel.exit)<40) return {action:'exit',point:this.chapel.exit};
      if(distance(p,this.chapel.altar)<43) return {action:'bell',point:this.chapel.altar};
      return;
    }
    if(this.sitting>=0) return {action:'stand',point:p};
    if(this.watching) return {action:'leave',point:p};
    if(distance(p,this.garden.door)<34 && this.elevation>=.48) return {action:'enter',point:this.garden.door};
    for(const [i,b] of this.garden.benches.entries()) {
      if(distance(p,b.approach)<30 && this.covered && this.ground.clear(p,b.approach)) return {action:'sit',point:b.approach,seat:i};
    }
    const atWater=bank(this.garden,p[0])-p[1]<18;
    if(atWater&&prefer==='watch') return {action:'watch',point:p};
    if(this.sky!=='sun') for(const [i,l] of this.garden.lamps.entries()) {
      if(distance(p,l)<42) return {action:lightActions[i]!,point:l};
    }
    if(atWater) return {action:'watch',point:p};
  }
  private stand() {
    if(this.sitting>=0) this.pos=[...this.garden.benches[this.sitting]!.approach];
    this.sitting=-1;this.watching=false;
  }
  private cancel(){this.path.length=0;this.arrival=undefined;}
  act(target=this.nearby()) {
    if(!target||this.crossing) return;
    this.cancel();this.moving=false;
    const {action,point}=target;
    switch(action) {
      case 'stand': case 'leave': this.stand(); break;
      case 'sit':
        this.sitting=target.seat!;this.pos=[...this.garden.benches[this.sitting]!.seat];this.direction=7;break;
      case 'enter': case 'exit':
        this.crossing=48;this.gesture=23;this.direction=this.room?0:5;break;
      case 'bell': this.rings++;this.gesture=22;this.direction=4;break;
      case 'watch': this.direction=0;this.watching=true;this.gesture=22;break;
      case 'west': case 'east':
        this.off^=action==='west'?1:2;this.gesture=17;
        this.direction=facing(point[0]-this.pos[0],2*(point[1]-this.pos[1]));break;
    }
  }
  // Pick props in image space but walk to their approach, never to a painted surface.
  target(x:number,y:number):Target|undefined {
    if(this.room) {
      if(distance([x,y],this.chapel.exit)<58) return {action:'exit',point:this.chapel.exit};
      if(distance([x,y],this.chapel.altar)<61 || (Math.abs(x-this.chapel.altar[0])<77 && y>=145 && y<=225))
        return {action:'bell',point:this.chapel.altar};
      return;
    }
    if(x>=577&&x<=631&&y>=364&&y<=451) return {action:'enter',point:this.garden.door};
    for(const [i,b] of this.garden.benches.entries()) {
      const dx=x-b.center[0],dy=y-b.center[1]-dx*.5;
      if(Math.abs(dx)<26&&dy>=-45&&dy<=-9) return {action:'sit',seat:i,point:b.approach};
    }
    if(this.sky!=='sun') for(const [i,l] of this.garden.lamps.entries()) {
      if(Math.abs(x-l[0])<17&&y>=l[1]-84&&y<=l[1]+4)
        return {action:lightActions[i]!,point:[l[0]+(i===0?21:-23),l[1]-1]};
    }
    const u=clamp(x,321,850), edge=bank(this.garden,u);
    if(y>bank(this.garden,x)+6) return {action:'watch',point:[u,edge-7]};
  }
  tap(x:number,y:number) {
    if(this.crossing) return;
    const target=this.target(x,y);
    if(this.sitting>=0&&target?.seat===this.sitting){this.stand();return;}
    this.stand();this.cancel();this.gesture=0;
    if(target&&target.action===this.nearby()?.action&&target.action!=='watch'&&target.action!=='sit') {
      this.act();return;
    }
    // Look up the highest walkable receiver under the pointer, including the stairs.
    if(!this.room&&!target) {
      for(let dy=17;dy>=1;dy--) if(Math.round(rise(this.garden,x,y+dy)*20.785)===dy){y+=dy;break;}
    }
    this.path=this.ground.route(this.pos,target?.point??[x,y]);this.arrival=target;
  }
  update(horizontal:number,vertical:number,run=false) {
    this.time+=tick;
    if(this.gesture) this.gesture--;
    if(this.crossing) {
      if(--this.crossing===17){
        this.room=!this.room;this.pos=[...(this.room?this.chapel.spawn:this.garden.door)];
        this.direction=this.room?4:1;
      }
      return;
    }
    const manual=!!(horizontal||vertical);
    if(manual){this.cancel();this.stand();this.gesture=0;}
    const goal=this.path[0];
    this.moving=false;
    if(!manual&&!goal) return;
    this.gesture=0;
    const dx=goal?goal[0]-this.pos[0]:horizontal,dy=goal?2*(goal[1]-this.pos[1]):vertical;
    const length=Math.hypot(dx,dy), speed=(run?122:74)*tick;
    let left=goal?Math.min(speed,length):speed;
    if(length>0) this.direction=facing(dx,dy);
    const angle=Math.atan2(dy,dx);
    while(left>1e-6) {
      const d=Math.min(1.2,left);
      let moved=false;
      // Preserve tangential movement against the two diagonal shores and column bases.
      for(let i=0;i<=(manual?10:0);i++) {
        const a=angle+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/12;
        const x=this.pos[0]+Math.cos(a)*d,y=this.pos[1]+Math.sin(a)*d*.5;
        if(!this.ground.free(x,y)) continue;
        this.pos[0]=x;this.pos[1]=y;this.gait+=d;this.steps=Math.floor(this.gait/stride);
        moved=this.moving=true; break;
      }
      if(!moved){this.cancel();return;}
      left-=d;
    }
    if(goal&&length<=speed+1e-6) {
      this.path.shift();
      if(!this.path.length&&this.arrival) {
        const pending=this.arrival,current=this.nearby(pending.action);this.arrival=undefined;
        if(current?.action===pending.action && current.seat===pending.seat) this.act(current);
      }
    }
  }
}
