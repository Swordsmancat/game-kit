import { createPixelWorld } from '@game-kit/plugin-pixel-world';
import { Vector3 } from 'three';
import { createRanger, SWING_SECONDS } from '../../../../packages/plugin-pixel-world/example/ranger';
import { palette } from './palette';
import { span, tread } from './bridge';
import { current, type Weather } from './current';
import { valley } from './valley';

export const fps=24;
export const frames=6*fps;
export const cues=[
  {frame:0,name:'檐下'}, {frame:32,name:'上桥'}, {frame:72,name:'拱顶'},
  {frame:98,name:'迎雨挥剑'}, {frame:120,name:'下桥'}, {frame:143,name:'两岸'},
];
interface Lens {weather:Weather;turn:number;zoom:number;lamps:boolean;reflections:boolean;wet:boolean;first?:boolean}
interface Shot extends Lens {frame:number}
interface Free extends Lens {dt:number;x:number;z:number;strike:boolean}
const ease=(a:number)=>a<0?0:a>1?1:a*a*(3-2*a);

export function openRiver(host:HTMLElement) {
  const world=createPixelWorld({host,woodland:{}});
  try {
    const art=palette(world);
    const {sight,terrain,trees}=valley(world,art);
    const {posts,lamps,paving,glass,steps}=span(world,art);
    const ranger=createRanger(world.paint);
    ranger.root.scale.setScalar(1.12);
    const materials=current(world,paving,glass,lamps,ranger.lantern,steps);
    art.finish();
    world.scene.add(ranger.root);
    const view=world.view, actor=ranger.root, foot=actor.position, bladeTip=new Vector3();
    const focus=[{foot,bladeTip}];
    let time=0,age=-1,moving=false,yaw=0,lead=0,reach=0,elevation=.53,ppm=22,look=0;
    function floor(x:number,z:number) {
      if(Math.abs(z)<1.59) return tread(x);
      return terrain.heightAt(x,z)!;
    }
    function walk(x:number,z:number) {
      if(Math.abs(x)>10.42 || Math.abs(z)>7.72) return false;
      if(Math.abs(x)<6.54 && Math.abs(z)>1.19) return false;
      if(Math.abs(z)>1.19 && Math.abs(x)<7.08 && Math.abs(z)<2.02) return false;
      if(Math.abs(z)>1.59 && floor(x,z)<0) return false;
      if(Math.abs(floor(x,z)-foot.y)>.29) return false;
      for(const [px,pz] of posts) if((x-px)**2+(z-pz)**2<.43**2) return false;
      for(const tree of trees) if((x-tree.x)**2+(z-tree.z)**2<(.31+.32*(tree.scale??1))**2) return false;
      return true;
    }
    function render(lens:Lens, environmentOffset=0) {
      foot.y=floor(foot.x,foot.z);
      view.yaw=yaw+lens.turn;
      view.elevation=elevation;
      view.pixelsPerMetre=ppm*lens.zoom;
      view.x=foot.x+lead;
      view.z=foot.z+reach;
      view.y=look;
      ranger.update(time,moving,age);
      ranger.getBladeTip(bladeTip);
      sight.setFocus(focus);
      materials.light(lens.weather,lens.lamps,lens.reflections,lens.wet,lens.first);
      world.render(time+environmentOffset);
    }
    function draw(shot:Shot, environmentOffset=0) {
      const f=shot.frame, ascent=ease(f/69), turn=ease((f-68)/25), wide=ease((f-107)/36);
      time=f/fps;
      moving=f>0 && (f<92 || f>108 && f<143);
      age=(f-92)/fps;
      foot.x=-8.35+Math.min(92,f)*.124+Math.max(0,f-108)*.132;
      foot.z=.45-.61*ascent+.54*turn-.38*wide;
      actor.rotation.y=Math.PI*.5+.09-.96*turn+.89*ease((f-103)/8);
      yaw=.83-.69*ascent+.33*turn-1.24*wide;
      elevation=.51+.136*Math.sin(ascent*Math.PI)+.061*ascent+.059*turn+.076*wide;
      ppm=27-3.8*ascent+5.79*turn-9.4*wide;
      lead=2.19-2.74*ascent+.36*turn-3.52*wide;
      reach=.41+.73*ascent-.83*turn+.13*wide;
      look=1.63-.73*ascent+1.12*turn-.88*wide;
      render(shot,environmentOffset);
    }
    function free(input:Free) {
      const dt=Math.min(.09,input.dt);
      if(dt>0 || input.strike) {
        time+=dt;
        if(age>=0) age+=dt;
        if(age>=SWING_SECONDS || age<0) age=input.strike?0:-1;
        const {x,z}=input, length=Math.hypot(x,z);
        moving=length>0 && age<0;
        if(moving) {
          const angle=yaw+input.turn;
          const dx=(x*Math.cos(angle)+z*Math.sin(angle))/length;
          const dz=(z*Math.cos(angle)-x*Math.sin(angle))/length;
          actor.rotation.y=Math.atan2(dx,dz);
          const step=3.09*dt;
          if(walk(foot.x+dx*step,foot.z)) foot.x+=dx*step;
          if(walk(foot.x,foot.z+dz*step)) foot.z+=dz*step;
        }
        const follow=Math.min(1,dt*4.7);
        lead*=1-follow;
        reach*=1-follow;
        look+=(floor(foot.x,foot.z)+.15-look)*follow;
        elevation+=(.64-elevation)*follow;
        ppm+=(25-ppm)*follow;
      }
      render(input);
    }
    return {draw,free,dispose:world.dispose,world,ranger,materials,lamps,paving,glass};
  } catch (error) {
    world.dispose();
    throw error;
  }
}
