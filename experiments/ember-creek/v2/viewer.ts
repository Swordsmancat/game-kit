import { MathUtils,Plane,Raycaster,Vector2 } from 'three';
import { stage } from './render';

const canvas=document.querySelector('canvas')!,nav=document.querySelector('nav')!,panel=document.querySelector('aside')!;
const buttons=nav.querySelectorAll('button');
window.addEventListener('error',e=>{document.querySelector('output')!.textContent=e.message;});
const query=new URLSearchParams(location.search), low=query.has('low'), review=query.has('review');
const {action:a,camera,draw,settings,tip}=stage(canvas,low);
const ray=new Raycaster(), mouse=new Vector2(), plane=new Plane();plane.normal.set(0,1,0);
let timer=0,frame=0,last=0;
function refresh(){
  const pressed:Record<string,boolean>={Digit1:a.mode==='bank',KeyP:a.mode==='tour',Digit2:a.mode==='free'&&a.shot==='high',
    Digit3:a.mode==='free'&&a.shot==='hearth',Digit5:a.mode==='free'&&a.shot==='bank',KeyN:a.night>.5,
    KeyT:a.torch,KeyR:a.weather!==0,KeyH:!panel.hidden,KeyX:a.sit>.5,Space:a.paused};
  const text:Record<string,string>={KeyR:['晴天','雨中','雨后'][a.weather]!,KeyJ:low?'轻量':'精细',KeyX:a.sit>.5?'起身':'坐下',Space:a.paused?'继续':'暂停'};
  for(const b of buttons){
    const key=b.dataset.code!;
    if(key in pressed)b.setAttribute('aria-pressed',String(pressed[key]));
    if(key in text)b.textContent=text[key]!;
  }
}
function show(){
  clearTimeout(timer);nav.classList.remove('quiet');refresh();
  if(panel.hidden)timer=window.setTimeout(()=>nav.classList.add('quiet'),1950);
}
function input(key:string){
  switch(key){
    case 'Digit1':a.start('bank');break;
    case 'KeyP':a.start('tour');break;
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
        else if(Math.abs(a.site.shore(a.foot.x,a.foot.z))<.63 && Math.abs(a.foot.z-.84)<1.5)a.select('bank');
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
  const dt=last ? Math.min((now-last)/1000,a.mode==='free' ? maxStep : 1.1) : 0;
  last=now;
  const sitting=a.sit>.5,dark=a.night>.5;
  const steps=a.paused ? 1 : Math.max(1,Math.ceil(dt/maxStep));
  for(let i=0;i<steps;i++)a.update(dt/steps);
  draw();
  if((a.sit>.5)!==sitting||(a.night>.5)!==dark)refresh();
  if(review)canvas.dataset.state=JSON.stringify({frame:++frame,time:a.time,elapsed:a.elapsed,foot:a.foot,pose:a.pose,mode:a.mode,night:a.night,
    moving:a.moving,facing:a.facing,wet:a.wet,latestContact:Math.max(...a.steps.map(w=>w.z)),
    weather:a.weather,rain:a.rain,sit:a.sit,contacts:a.contacts,stride:a.stride,tip,paused:a.paused,torch:a.torch,fire:a.fire,settings});
  requestAnimationFrame(display);
}
if(query.has('tour'))a.start('tour');else if(query.has('wall'))a.start('wall');
if(query.has('night')){a.automaticSky=false;a.dusk=true;a.night=1;}
if(query.has('rain')){a.weather=1;a.rain=a.wet=1;}
a.fixedCamera=query.has('fixed');
if(query.has('compare'))a.compare();
if(query.has('still'))a.paused=true;
refresh();nav.classList.add('quiet');
requestAnimationFrame(display);
