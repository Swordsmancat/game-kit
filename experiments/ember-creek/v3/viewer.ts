import { MathUtils,Plane,Raycaster,Vector2 } from 'three';
import { stage } from './render';
import { Soundscape } from './sound';

const canvas=document.querySelector('canvas')!,nav=document.querySelector('nav')!,panel=document.querySelector('aside')!;
const buttons=nav.querySelectorAll('button');
window.addEventListener('error',e=>{document.querySelector('output')!.textContent=e.message;});
const query=new URLSearchParams(location.search), low=query.has('low'), review=query.has('review');
const {action:a,camera,draw,settings,tip}=stage(canvas,low);
const sound=new Soundscape();
const audible=()=>sound.enable().then(refresh,error=>{document.querySelector('output')!.textContent=String(error);});
if(review)Object.defineProperty(canvas,'soundtrack',{get:()=>sound.stream});
window.addEventListener('pagehide',e=>{if(!e.persisted)sound.dispose();});
const ray=new Raycaster(), mouse=new Vector2(), plane=new Plane();plane.normal.set(0,1,0);
let timer=0,frame=0,last=0;
let firstFrame=true;
function refresh(){
  const pressed:Record<string,boolean>={KeyU:sound.enabled,Digit1:a.mode==='bank',KeyP:a.mode==='tour',Digit2:a.mode==='free'&&a.shot==='high',
    Digit3:a.mode==='free'&&a.shot==='hearth',KeyR:a.weather!==0,KeyH:!panel.hidden,KeyX:a.sit>.5,Space:a.paused};
  const text:Record<string,string>={KeyU:sound.enabled?'静音':'开启声音',KeyR:['晴天','雨中','雨后'][a.weather]!,KeyJ:low?'轻量':'精细',KeyX:a.sit>.5?'起身':'坐下',Space:a.paused?'继续':'暂停'};
  for(const b of buttons){
    const key=b.dataset.code!;
    if(key in pressed)b.setAttribute('aria-pressed',String(pressed[key]));
    if(key in text)b.textContent=text[key]!;
  }
}
function show(){
  clearTimeout(timer);nav.classList.remove('quiet');refresh();
  if(panel.hidden)timer=window.setTimeout(()=>nav.classList.add('quiet'),2000);
}
function input(key:string){
  switch(key){
    case 'Digit1':a.start('bank');break;
    case 'KeyP':void audible();a.start('tour');last=0;break;
    case 'KeyU':if(sound.enabled)sound.mute();else void audible();break;
    case 'Digit4':a.start('wall');break;
    case 'Digit0':a.select('original');break;
    case 'Digit6':a.select('wide');break;
    case 'Digit2':a.select('high');break;
    case 'Digit3':a.select('hearth');break;
    case 'Digit5':a.select('bank');break;
    case 'KeyR':a.weather=(a.weather+1)%3;break;
    case 'KeyN':a.automaticSky=false;a.dusk=a.night<.5;break;
    case 'KeyF':a.fire=!a.fire;break;
    case 'KeyT':a.torch=!a.torch;if(a.torch&&a.sit>0){a.release();a.rest=false;a.paused=false;}break;
    case 'KeyX':{
      a.release();a.paused=false;a.rest=!a.rest;
      if(a.rest){
        a.torch=false;
        if(a.foot.distanceTo(a.camp.flame)<2.1)a.select('hearth');
        else if(Math.hypot(a.foot.x-1.38,a.foot.z-.84)<.56)a.select('still');
      }
      break;
    }
    case 'KeyG':settings.rays=!settings.rays;break;
    case 'KeyB':settings.bloom=!settings.bloom;break;
    case 'KeyM':settings.mist=settings.mist===1?1.55:settings.mist===1.55?0:1;break;
    case 'KeyV':settings.reflection=!settings.reflection;break;
    case 'KeyL':settings.block=!settings.block;break;
    case 'KeyZ':settings.focus=!settings.focus;break;
    case 'KeyH':panel.hidden=!panel.hidden;break;
    case 'Escape':panel.hidden=true;break;
    case 'Space':a.paused=!a.paused;break;
    case 'KeyJ':if(low)query.delete('low');else query.set('low','1');location.search=query.toString();return;
    default:if(/^Key[WASDQE]$/.test(key)){a.release();a.paused=false;}return;
  }
  show();
}
for(const button of buttons)button.onclick=()=>{button.blur();input(button.dataset.code!);};
window.onkeydown=e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
  if(e.code==='Space'&&e.target instanceof HTMLButtonElement)return;
  if(e.code==='Space')e.preventDefault();
  a.keys.add(e.code);input(e.code);
};
window.onkeyup=e=>a.keys.delete(e.code);window.onblur=()=>a.keys.clear();
let pointer=-1,moved=false,downX=0,downY=0,tilt=0,yaw=0;
canvas.onpointerdown=e=>{
  pointer=e.pointerId;canvas.setPointerCapture(pointer);downX=e.clientX;downY=e.clientY;
  tilt=a.pose.tilt;yaw=a.pose.yaw;moved=false;
  if(e.pointerType==='touch'&&nav.classList.contains('quiet')){show();moved=true;}
};
canvas.onpointermove=e=>{
  if(pointer!==e.pointerId){if(e.pointerType==='mouse')show();return;}
  const dx=e.clientX-downX,dy=e.clientY-downY;
  if(Math.abs(dx)+Math.abs(dy)<5)return;
  moved=true;a.release();a.goal.yaw=yaw-dx*2.9/canvas.clientWidth;
  a.goal.tilt=MathUtils.clamp(tilt+dy*1.24/canvas.clientHeight,.088,1.15);
};
canvas.onpointercancel=()=>{pointer=-1;};
canvas.onpointerup=e=>{
  if(pointer!==e.pointerId)return;
  pointer=-1;if(moved)return;
  const box=canvas.getBoundingClientRect();
  mouse.set(2*(e.clientX-box.left)/box.width-1,1-2*(e.clientY-box.top)/box.height);
  ray.setFromCamera(mouse,camera);plane.constant=0;
  for(let i=0;i<4;i++){
    if(!ray.ray.intersectPlane(plane,a.aim))return;
    plane.constant=-Math.max(0,a.site.height(a.aim.x,a.aim.z));
  }
  a.release();a.paused=false;a.walkingTo=true;
};
canvas.onwheel=e=>{e.preventDefault();a.release();a.goal.radius=MathUtils.clamp(a.goal.radius*Math.exp(e.deltaY*.001),3.6,16.6);};
document.addEventListener('visibilitychange',()=>{last=0;});
function display(now:number){
  // Embedded browsers can temporarily deliver just one frame per second.
  // Advance the route in short steps, keeping manual input bounded to one.
  const maxStep=0.068;
  const dt=last ? MathUtils.clamp((now-last)/1000,0,a.mode==='free' ? maxStep : 1.1) : 0;
  const sitting=a.sit>.5;
  const steps=a.paused ? 1 : Math.max(1,Math.ceil(dt/maxStep));
  for(let i=0;i<steps;i++)a.update(dt/steps);
  draw();
  // The first render compiles the shaders. Start the walk from the presented frame.
  last=last?now:performance.now();
  if(firstFrame){
    firstFrame=false;
    if(!review&&!query.has('at'))show();
  }
  sound.update(a);
  if((a.sit>.5)!==sitting)refresh();
  if(review)canvas.dataset.state=JSON.stringify({frame:++frame,time:a.time,elapsed:a.elapsed,foot:a.foot,pose:a.pose,mode:a.mode,night:a.night,
    moving:a.moving,facing:a.facing,wet:a.wet,latestContact:Math.max(...a.steps.map(w=>w.z)),
    weather:a.weather,rain:a.rain,sit:a.sit,contacts:a.contacts,stride:a.stride,tip,paused:a.paused,torch:a.torch,fire:a.fire,settings,
    gaze:a.gaze,settle:a.settle,eye:camera.position,light:a.camp.lamp.clone().project(camera),sound:sound.enabled});
  requestAnimationFrame(display);
}
if(query.has('bank'))a.start('bank');else if(query.has('wall'))a.start('wall');
if(query.has('night')){a.automaticSky=false;a.dusk=true;a.night=1;}
if(query.has('rain')){a.weather=1;a.rain=a.wet=1;}
if(query.has('at')){
  const frames=Math.round(MathUtils.clamp(Number(query.get('at')),0,18)*60);
  for(let i=0;i<frames;i++)a.update(1/60);
  a.paused=true;
}
if(query.has('still'))a.paused=true;
refresh();
if(review||query.has('at'))nav.classList.add('quiet');
requestAnimationFrame(display);
