import { createPixelWorld } from '@game-kit/plugin-pixel-world';
import { Bone, CatmullRomCurve3, SkinnedMesh, Vector3 } from 'three';
import { createRanger, SWING_SECONDS } from '../../../../packages/plugin-pixel-world/example/ranger';
import { waterEffects, type Weather } from '../../fourth/river/current';
import { grove } from './grove';
import { bank, mood } from './bank';

export const fps=24;
export const frames=6*fps;
export const cues=[
  {frame:0,name:'日晷'},{frame:32,name:'林径'},{frame:72,name:'临水'},
  {frame:98,name:'举灯挥剑'},{frame:120,name:'回望'},{frame:143,name:'全塘'},
];
interface Lens {weather:Weather;turn:number;zoom:number;lamps:boolean;reflections:boolean;wet:boolean;low?:boolean}
interface Shot extends Lens {frame:number}
interface Free extends Lens {dt:number;x:number;z:number;strike:boolean}
const ease=(t:number)=>t<0?0:t>1?1:t*t*(3-2*t);

export function openPond(host:HTMLElement) {
  const world=createPixelWorld({host,woodland:{brassHighlight:.78}});
  try {
    const {sight,terrain,trees,posts,rocks,dial,lamps,surface,paving,glass,waterline,uniforms}=grove(world);
    const ranger=createRanger(world.paint), actor=ranger.root;
    actor.scale.setScalar(1.13);
    Object.assign(ranger.lantern,{intensity:2.18,radius:2.69,halo:.39});
    // Detached rig: resolve the lantern's grip by the coincident hand joint
    // before posing. Keep both skin batches and the point light on that joint.
    const [body,light]=actor.children.filter((m):m is SkinnedMesh=>m instanceof SkinnedMesh);
    const lamp=light!.skeleton.bones.find(b=>!(b.parent instanceof Bone))!;
    const center=new Vector3();
    const hand=body!.skeleton.bones.find(b=>center.setFromMatrixPosition(b.matrixWorld).distanceToSquared(lamp.position)<1e-9)!;
    const arm=hand.parent!.parent!;
    let armRest=arm.rotation.x;
    world.scene.add(actor);
    const materials=waterEffects(world,surface,paving,glass,lamps,ranger.lantern,{bank,uniforms,mood});
    const {view}=world, foot=actor.position, bladeTip=new Vector3();
    const focus=[{foot,bladeTip}];
    const path=new CatmullRomCurve3([[-1.72,2.7],[-.47,1.77],[.52,1.44],[1.43,.63],[2.58,-.21],[3.53,-.22],[4.12,-.08],
      [4.78,-.81],[5.92,-.99],[6.84,-1.53],[7.4,-1.79]].map(([x,z])=>new Vector3(x,0,z)));
    const tangent=new Vector3();
    let time=0,age=-1,moving=false,yaw=0,lead=0,reach=0,elevation=.63,ppm=29,look=0,lift=0;
    function walk(x:number,z:number) {
      if(x< -6.8 || x>12.4 || z< -5.9 || z>8.9)return false;
      const y=terrain.heightAt(x,z)!;
      if(y<0 || Math.abs(y-foot.y)>.29)return false;
      for(const [px,pz] of posts) if((x-px)**2+(z-pz)**2<.46**2)return false;
      for(const rock of rocks) if((x-rock.x)**2+(z-rock.z)**2<.39**2)return false;
      for(const tree of trees) if((x-tree.x)**2+(z-tree.z)**2<(.29+.32*(tree.scale??1))**2)return false;
      const dx=Math.abs(x-dial.position.x);
      if(Math.abs(z-dial.position.z)<.94 && dx>1.14 && dx<5.86)return false;
      return true;
    }
    function render(lens:Lens,offset=0) {
      foot.y=terrain.heightAt(foot.x,foot.z)!;
      view.yaw=yaw+lens.turn;
      view.elevation=elevation;
      view.pixelsPerMetre=ppm*lens.zoom;
      view.x=foot.x+lead;
      view.z=foot.z+reach;
      view.y=look;
      arm.rotation.x=armRest;
      ranger.update(time,moving,age);
      armRest=arm.rotation.x;
      arm.rotation.x-=lift;
      arm.updateMatrixWorld(true);
      lamp.position.setFromMatrixPosition(hand.matrixWorld);
      lamp.updateMatrixWorld(true);
      center.set(0,-.26,0).applyMatrix4(lamp.matrixWorld).applyMatrix4(actor.matrixWorld);
      ranger.lantern.x=center.x;
      ranger.lantern.y=center.y;
      ranger.lantern.z=center.z;
      ranger.getBladeTip(bladeTip);
      sight.setFocus(focus);
      waterline(lens.low);
      materials.light(lens.weather,lens.lamps,lens.reflections,lens.wet);
      world.render(time+offset);
    }
    function draw(shot:Shot,environmentOffset=0) {
      const f=shot.frame, enter=ease(f/70), turn=ease((f-77)/19), wide=ease((f-106)/37);
      time=f/fps;
      age=(f-92)/fps;
      moving=f>0 && f<70 || f>109 && f<143;
      lift=1.46*ease((f-64)/14)*(1-ease((f-99)/11));
      const u=Math.min(70,f)*.6/70+Math.max(0,f-109)*.4/34;
      path.getPoint(u,foot);
      path.getTangent(u,tangent);
      const face=ease((f-59)/13)*(1-ease((f-103)/11)), glance=ease((f-132)/11);
      actor.rotation.y=Math.atan2(tangent.x,tangent.z)*(1-face-glance)+(-.35+.61*turn)*face-.54*glance;
      yaw=.27-.54*enter+.125*turn-.063*wide;
      elevation=.51+.34*enter-.23*turn+.41*wide;
      ppm=21.2+11.8*enter+10.5*turn-21*wide;
      lead=1.15+.62*enter-.71*turn-3.08*wide;
      reach=-1.69+3.35*enter-.42*turn+2.34*wide;
      look=2.35-1.54*enter-.16*turn+.51*wide;
      render(shot,environmentOffset);
    }
    function free(input:Free) {
      const dt=Math.min(.09,input.dt);
      if(dt>0 || input.strike) {
        time+=dt;
        lift+=((input.strike || (age>=0 && age<.32)?1.46:0)-lift)*Math.min(1,dt*11);
        if(age>=0)age+=dt;
        if(age>=SWING_SECONDS || age<0)age=input.strike?0:-1;
        const {x,z}=input,length=Math.hypot(x,z);
        moving=length>0 && age<0;
        if(moving) {
          const angle=yaw+input.turn;
          const dx=(x*Math.cos(angle)+z*Math.sin(angle))/length;
          const dz=(z*Math.cos(angle)-x*Math.sin(angle))/length;
          actor.rotation.y=Math.atan2(dx,dz);
          const step=3.09*dt;
          if(walk(foot.x+dx*step,foot.z))foot.x+=dx*step;
          if(walk(foot.x,foot.z+dz*step))foot.z+=dz*step;
        }
        const follow=Math.min(1,dt*4.7);
        lead*=1-follow;
        reach*=1-follow;
        look+=(terrain.heightAt(foot.x,foot.z)!+.53-look)*follow;
        elevation+=(.67-elevation)*follow;
        ppm+=(29-ppm)*follow;
      }
      render(input);
    }
    return {draw,free,dispose:world.dispose,world,ranger,materials,lamps,paving,glass,terrain};
  } catch(error) {
    world.dispose();
    throw error;
  }
}
