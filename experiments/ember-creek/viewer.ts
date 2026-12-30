import { MathUtils, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { terrain } from './terrain';
import { meadow } from './meadow';
import { grove } from './grove';
import { lodge } from './lodge';
import { walker } from './walker';
import { camera, hero, options, renderer, site } from './render';

const canvas=document.querySelector('canvas')!, nav=document.querySelector('nav')!, help=document.querySelector('aside')!;
const buttons=nav.querySelectorAll('button');
const shots=[
  {x:.57,y:1.14,z:.32,yaw:.02,tilt:.225,radius:12.8},
  {x:.57,y:.75,z:.32,yaw:.02,tilt:.747,radius:13.2},
  {x:3.52,y:1.32,z:-.46,yaw:-.11,tilt:.275,radius:10.12},
  {x:4.25,y:1.01,z:-4.54,yaw:Math.PI,tilt:.47,radius:6.65},
  {x:-.82,y:1.07,z:.75,yaw:-.105,tilt:.118,radius:9.78},
];
// The walk uses exactly the same ground contacts and collisions as manual input.
const path=[
  {x:.29,z:1.25,view:5,hold:.85}, {x:-.14,z:-1.13,view:1,hold:.48},
  {x:2.16,z:-1.25,view:2,hold:.62}, {x:2.16,z:-3.52,view:3,hold:.1},
  {x:4.13,z:-3.52,view:3,hold:1.65}, {x:2.12,z:-3.52,view:3,hold:0},
  {x:2.12,z:-5.65,view:4,hold:.32}, {x:4.32,z:-5.65,view:4,hold:1.5},
];
const params=new URLSearchParams(location.search);
function start() {
  terrain(site); meadow(site); grove(site);
  const camp=lodge(site), actor=walker(site), draw=renderer(canvas,camp,actor);
  const keys=new Set<string>(), focus=new Vector3(), target=new Vector3();
  const raycaster=new Raycaster(), plane=new Plane(new Vector3(0,1,0),0), mouse=new Vector2();
  let shot=MathUtils.clamp(Number.parseInt(params.get('view')??'5',10)||5,1,shots.length)-1;
  const pose={...shots[shot]!}, desired={...pose};
  let paused=params.has('still'), time=1.65, last=0, side=1, stride=0, weather=0, night=params.has('night');
  let moving=false, tapping=false, follow=false, menuTimer=0, frames=0;
  let stop=-1, hold=0, tourDusk=false;
  options.night=Number(night);
  if(params.has('rain')) { weather=1; options.rain=options.wet=1; }
  const review=params.has('review');
  function controls(linger=2350) {
    nav.classList.remove('quiet'); clearTimeout(menuTimer);
    if(help.hidden) menuTimer=window.setTimeout(()=>nav.classList.add('quiet'),linger);
    for(const button of buttons) {
      const key=button.dataset.key!;
      if(key==='KeyR') button.textContent=['晴天','雨中','雨后'][weather]!;
      const on=key==='KeyP'?stop>=0:key==='KeyR'?weather!==0:key==='KeyN'?night:key==='KeyH'?!help.hidden:key==='KeyT'?options.torch:key==='KeyF'?options.fire:key===`Digit${shot+1}`;
      button.setAttribute('aria-pressed',String(on));
    }
  }
  function endWalk(){
    stop=-1; hold=0; tapping=false;
    nav.querySelector('[data-key="KeyP"]')!.setAttribute('aria-pressed','false');
  }
  function action(key:string) {
    if(key==='KeyP') {
      if(stop>=0) {endWalk(); return;}
      action('Digit0'); paused=false; stop=0; night=false; tourDusk=true;
    } else if(stop>=0 && (key==='Digit0'||(!paused && /^(Digit[1-5]|Key[WASDQE])$/.test(key)))) endWalk();
    if(key==='Digit0') {
      hero.set(1.65,0,2); side=1; stride=0; tapping=false; moving=false;
      key='Digit5';
    }
    if(/^Digit[1-5]$/.test(key)) {
      shot=Number(key.at(-1))-1; follow=false; Object.assign(desired,shots[shot]);
    } else switch(key) {
      case 'KeyP':break;
      case 'KeyN':night=!night;tourDusk=false;break;
      case 'KeyR':weather=(weather+1)%3;break;
      case 'KeyT':options.torch=!options.torch;break;
      case 'KeyF':options.fire=!options.fire;break;
      case 'KeyG':options.shafts=!options.shafts;break;
      case 'KeyC':options.reference=!options.reference;break;
      case 'KeyL':options.block=!options.block;break;
      case 'KeyB':options.bloom=!options.bloom;break;
      case 'KeyM':options.mist=options.mist===1?1.6:options.mist===1.6?0:1;break;
      case 'KeyH':help.hidden=!help.hidden;break;
      case 'Escape':help.hidden=true;break;
      case 'Space':paused=!paused;break;
      default:return;
    }
    controls(1450);
  }
  for(const button of buttons) button.onclick=()=>{button.blur();action(button.dataset.key!);};
  window.addEventListener('keydown',event=>{
    if(event.metaKey||event.ctrlKey||event.altKey) return;
    if(event.code==='Space'&&event.target instanceof HTMLButtonElement) return;
    if(event.code==='Space') event.preventDefault();
    keys.add(event.code); if(!event.repeat) action(event.code);
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  window.addEventListener('blur',()=>keys.clear());
  let pointer=-1, px=0,pz=0,startYaw=0,startTilt=0,dragged=false;
  canvas.onpointerdown=e=>{
    pointer=e.pointerId; canvas.setPointerCapture(pointer);
    px=e.clientX; pz=e.clientY; startYaw=desired.yaw; startTilt=desired.tilt; dragged=false;
    if(e.pointerType==='touch'&&nav.classList.contains('quiet')) controls(4000);
  };
  canvas.onpointermove=e=>{
    if(pointer!==e.pointerId) {if(e.pointerType==='mouse') controls(); return;}
    const dx=e.clientX-px, dy=e.clientY-pz;
    if(Math.abs(dx)+Math.abs(dy)>5) dragged=true;
    if(dragged) {
      if(stop>=0) endWalk();
      desired.yaw=startYaw-dx*2.8/canvas.clientWidth;
      desired.tilt=MathUtils.clamp(startTilt+dy*1.24/canvas.clientHeight,.097,1.19);
    }
  };
  canvas.onpointercancel=()=>{pointer=-1;};
  canvas.onpointerup=e=>{
    if(e.pointerId!==pointer) return;
    pointer=-1;
    if(dragged) return;
    if(stop>=0) endWalk();
    const rect=canvas.getBoundingClientRect();
    mouse.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
    raycaster.setFromCamera(mouse,camera);
    plane.constant=0;
    for(let i=0;i<4;i++) {
      if(!raycaster.ray.intersectPlane(plane,target)) return;
      plane.constant=-Math.max(0,site.height(target.x,target.z));
    }
    tapping=true;
  };
  canvas.onwheel=e=>{
    e.preventDefault(); desired.radius=MathUtils.clamp(desired.radius*Math.exp(e.deltaY*.001),3.3,16.5);
  };
  const wall=camp.wall;
  function blocked(x:number,z:number) {
    if(x< -6.4||x>8.25||z< -7.4||z>6.8) return true;
    if(Math.abs(z-wall.z)<.42&&Math.abs(x-wall.x)<wall.halfWidth+.28) return true;
    for(const o of site.obstacles) if((x-o.x)**2+(z-o.z)**2<(o.r+.195)**2) return true;
    return false;
  }
  function walk(dt:number) {
    const across=Number(keys.has('KeyD'))-Number(keys.has('KeyA')), along=Number(keys.has('KeyS'))-Number(keys.has('KeyW'));
    const cos=Math.cos(pose.yaw), sin=Math.sin(pose.yaw);
    if(across||along) tapping=false;
    let dx=tapping?target.x-hero.x:across*cos+along*sin;
    let dz=tapping?target.z-hero.z:along*cos-across*sin;
    const d=Math.hypot(dx,dz);
    moving=false;
    if(d<.05){tapping=false; return;}
    const dist=Math.min(d,dt*(stop>=0?1.95:2.68));
    dx*=dist/d;dz*=dist/d;
    const x=hero.x,z=hero.z;
    if(!blocked(x+dx,z)) hero.x+=dx;
    if(!blocked(hero.x,z+dz)) hero.z+=dz;
    const traveled=Math.hypot(hero.x-x,hero.z-z);
    if(traveled<.0001){tapping=false;return;}
    moving=true; stride+=traveled*4.7;
    const turn=dx*cos-dz*sin;
    if(Math.abs(turn)>dist*.18) side=Math.sign(turn);
    if(stop<0) follow=true;
  }
  function render(now:number) {
    const dt=last?Math.min((now-last)/1000,.08):0; last=now;
    if(!paused && dt>0){
      time+=dt;
      if(stop>=0 && hold>0) {
        hold-=dt;
        if(hold<=0 && ++stop===path.length) endWalk();
      } else {
        const waypoint=path[stop];
        if(waypoint && !tapping){
          target.set(waypoint.x,0,waypoint.z); tapping=true;
          shot=waypoint.view-1; Object.assign(desired,shots[shot]);
          if(stop===2 && tourDusk){
            night=true; nav.querySelector('[data-key="KeyN"]')!.setAttribute('aria-pressed','true');
          }
          if(shot===3) desired.yaw=-Math.PI+.14;
          if(stop===5) { desired.yaw=-.82; desired.x=3.56; desired.z=-3.89; }
          if(stop===3||stop===4) Object.assign(desired,{x:3.75,y:1.28,z:-2.68,radius:7.45,tilt:.167});
          for(const button of buttons) if(button.dataset.key?.startsWith('Digit')) button.setAttribute('aria-pressed',String(button.dataset.key===`Digit${shot+1}`));
        }
        walk(dt);
        if(waypoint && !tapping) hold=Math.max(.01,waypoint.hold);
      }
    }
    hero.y=Math.max(-.14,site.height(hero.x,hero.z));
    if(follow) {
      desired.x=hero.x-.48*Math.cos(pose.yaw)-.76*Math.sin(pose.yaw);
      desired.z=hero.z+.48*Math.sin(pose.yaw)-.76*Math.cos(pose.yaw);
    }
    desired.yaw+=dt*1.22*(Number(keys.has('KeyE'))-Number(keys.has('KeyQ')));
    const factor=paused?1:1-Math.exp(-dt*(stop>=0?3.2:7.6));
    for(const k of ['x','y','z','radius','tilt'] as const) pose[k]+=factor*(desired[k]-pose[k]);
    const orbit=factor*Math.atan2(Math.sin(desired.yaw-pose.yaw),Math.cos(desired.yaw-pose.yaw));
    pose.yaw+=paused?orbit:MathUtils.clamp(orbit,-dt*2.22,dt*2.22);
    focus.set(pose.x,pose.y,pose.z);
    camera.rotation.set(-pose.tilt,pose.yaw,0,'YXZ');
    camera.position.set(0,0,pose.radius).applyQuaternion(camera.quaternion).add(focus);
    const fade=paused?1:1-Math.exp(-dt*(stop>=0 && tourDusk?1.56:3.1));
    options.night+=fade*(Number(night)-options.night);
    options.rain+=fade*(Number(weather===1)-options.rain);
    options.wet+=fade*(Number(weather!==0)-options.wet);
    actor.pose(hero.x,hero.y,hero.z,pose.yaw,pose.tilt,side,stride,moving,time);
    draw(time);
    if(review){
      canvas.dataset.state=JSON.stringify({frame:++frames,time,hero,tip:actor.tip,moving,side,yaw:pose.yaw,tilt:pose.tilt,weather,paused,stop,hold,...options});
    }
    requestAnimationFrame(render);
  }
  controls(2900);
  if(params.has('tour')) action('KeyP');
  requestAnimationFrame(render);
}
window.addEventListener('error',e=>{document.querySelector('output')!.textContent=e.message;});
start();
