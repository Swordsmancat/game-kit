import { openStudy } from './paint';
import { draw, fps, frames, setLight, stage, strike, type Version } from './route';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const scene = el('scene'), bar = el<HTMLInputElement>('bar'), movie = el<HTMLVideoElement>('movie');
const against = el<HTMLSelectElement>('against'), wipe = el<HTMLInputElement>('wipe');
const buttons = document.querySelectorAll<HTMLButtonElement>('[data-version]');
const keys = new Set<string>();
const held = new Map<number, {x:number,y:number}>();
const notes = ['原版　/　沿着小径，看草丛、拱门与日轮。', '草接地　/　观察坡面草根和草尖之间的过渡。', '石铜与叶　/　暖石、短金边和青绿的树荫。', '穿林日色　/　看近处枫叶、拱后的远林和路上移过的云影。'] as const;
const pressed = (button: HTMLElement, on: boolean) => button.setAttribute('aria-pressed',String(on));
let version: Version = 3, night = false, split = false, film = false;
let free = false, playing = false, frame = 0, previous = 0, phase = 0, raf = 0;
let pose = {time:0, moving:false, attack:-1};
bar.max = String(frames-1);

type Layer = ReturnType<typeof openStudy>;
let current: Layer, left: Layer | undefined;

function show() {
  if (film || !current) return;
  const {world,grove} = current;
  setLight(world,night);
  if (!free) pose = stage(world,grove,frame);
  draw(grove,pose);
  if (left) {
    setLight(left.world,night);
    Object.assign(left.world.view,world.view);
    left.grove.ranger.root.position.copy(grove.ranger.root.position);
    left.grove.ranger.root.rotation.copy(grove.ranger.root.rotation);
    draw(left.grove,pose);
  }
  bar.value = String(frame);
  el('counter').textContent = free ? '自由镜头' : `${(frame/fps).toFixed(2)} s`;
}

function run(on:boolean) {
  playing = on;
  previous = 0;
  cancelAnimationFrame(raf);
  if (on) raf = requestAnimationFrame(tick);
  el('play').textContent = on ? '暂停' : free ? '继续' : frame === 0 || frame === frames-1 ? '原速播放' : '继续';
}
function explore() {
  if (free) return;
  free = true;
  pressed(el('free'),true);
  el('help').textContent = '暂停后可单独移动镜头。拖进度条回到固定轨迹。';
}
function seek(to:number) {
  free = false;
  pressed(el('free'),false);
  el('help').textContent = '拖进度条逐帧对比，切换画法保留当前姿势。';
  keys.clear();
  frame = to;
  phase = frame/fps;
  run(false);
  show();
}
function step(dt:number) {
  const {world:{view},grove:{terrain,ranger}} = current;
  const axis = (pos:string,neg:string) => Number(keys.has(pos))-Number(keys.has(neg));
  view.yaw += axis('KeyE','KeyQ')*dt*1.25;
  const dx = axis('KeyD','KeyA'), dz = axis('KeyS','KeyW');
  const p = ranger.root.position;
  pose.moving = dx!==0 || dz!==0;
  if (pose.moving) {
    const dir = Math.atan2(dx,dz)+view.yaw;
    const x=p.x+Math.sin(dir)*dt*3.3, z=p.z+Math.cos(dir)*dt*3.3;
    const y=terrain.heightAt(x,z);
    if (Math.abs(x)<8 && Math.abs(z)<8 && y!==undefined && y>=0) {
      view.x+=x-p.x;view.z+=z-p.z;view.y+=y-p.y;
      p.set(x,y,z);
    }
    ranger.root.rotation.y=dir;
  }
  pose.time+=dt;
  if (pose.attack>=0) pose.attack+=dt;
}
function tick(now:number) {
  const dt = previous ? (now-previous)/1000 : 0;
  previous = now;
  if (free) {step(Math.min(.065,dt));show();}
  else {
    phase += dt;
    const next = Math.min(frames-1,Math.floor(phase*fps));
    if (frame!==next) {frame=next;show();}
    if (phase>=frames/fps) run(false);
  }
  if (playing) raf=requestAnimationFrame(tick);
}

function refresh() {
  const path=`grove/w${version}-${night?'night':'day'}`;
  if (version===0) split=false;
  for(const option of against.options) option.disabled=Number(option.value)>=version;
  if (!current || version!==current.variant) against.value=String(Math.max(0,version-1));
  el('side').hidden=!split;
  el('curtain').hidden=!split;
  el('compare').hidden=film;
  el('controls').hidden=film;
  el<HTMLButtonElement>('split').disabled=version===0;
  pressed(el('split'),split);
  pressed(el('day'),!night);pressed(el('night'),night);
  for(const button of buttons)pressed(button,Number(button.dataset.version)===version);
  el('note').textContent=notes[version];
  el<HTMLAnchorElement>('clip').href=path+'.webm';
  el<HTMLAnchorElement>('still').href=path+'.png';
  el('film').textContent=film?'回到实机':'看录制片段';
  pressed(el('film'),film);
  scene.hidden=film;movie.hidden=!film;
  if (film) {
    const time=movie.currentTime;
    movie.pause();
    movie.src=path+'.webm';
    if(time>0)movie.currentTime=time;
    return;
  }
  if (!current || current.variant!==version) {
    const last=current;
    last?.world.dispose();
    current=openStudy(el('after'),version);
    if(free){
      Object.assign(current.world.view,last.world.view);
      current.grove.ranger.root.position.copy(last.grove.ranger.root.position);
      current.grove.ranger.root.rotation.copy(last.grove.ranger.root.rotation);
    }
  }
  const reference=Number(against.value) as Version;
  if(left && (!split || left.variant!==reference)){left.world.dispose();left=undefined;}
  if(split&&!left)left=openStudy(el('before'),reference);
  show();
}
function change() {
  run(false);
  try {refresh();}
  catch(error){
    el('failure').textContent=`WebGL 2 实机不可用，仍可看原速片段。${error}`;
    film=true;refresh();
  }
}
for(const button of buttons)button.onclick=()=>{version=Number(button.dataset.version) as Version;change();};
el('night').onclick=()=>{night=true;change();};
el('day').onclick=()=>{night=false;change();};
el('split').onclick=()=>{split=!split;change();};
against.onchange=change;
wipe.oninput=()=>{
  const fraction=Number(wipe.value)/100;
  scene.style.setProperty('--cut',`calc(${fraction*100}% + ${16-32*fraction}px)`);
};
const curtain=el('curtain');
curtain.onpointerdown=e=>{
  e.stopPropagation();
  curtain.setPointerCapture(e.pointerId);
  wipe.focus({preventScroll:true});
};
curtain.onpointermove=e=>{
  if(!curtain.hasPointerCapture(e.pointerId))return;
  const rect=scene.getBoundingClientRect();
  wipe.value=String((e.clientX-rect.left-16)*100/(rect.width-32));
  wipe.dispatchEvent(new Event('input'));
};
el('film').onclick=()=>{
  movie.pause();film=!film;
  movie.autoplay=film;
  change();
};
movie.onplaying=()=>{movie.autoplay=false;};
bar.oninput=()=>seek(Number(bar.value));
el('home').onclick=()=>seek(0);
el('strike').onclick=()=>seek(strike+6);
el('play').onclick=()=>{
  if(!free && frame===frames-1)seek(0);
  run(!playing);
};
el('free').onclick=()=>{if(free)seek(frame);else{explore();scene.focus({preventScroll:true});run(true);}};
function swing(){explore();pose.attack=0;run(true);}
el('swing').onclick=swing;
function press(code:string){
  explore();keys.add(code);if(!playing)run(true);
}
window.addEventListener('keydown',event=>{
  if(film || event.ctrlKey || event.altKey || event.metaKey || event.target instanceof HTMLSelectElement)return;
  if(event.code==='Space' && !(event.target instanceof HTMLButtonElement)) {
    event.preventDefault();if(!event.repeat)swing();
  }else if(/^Key[WASDQE]$/.test(event.code)){
    scene.focus({preventScroll:true});press(event.code);
  }
});
window.addEventListener('keyup',event=>keys.delete(event.code));
window.addEventListener('blur',()=>{keys.clear();previous=0;});
for(const button of document.querySelectorAll<HTMLButtonElement>('[data-go]')){
  button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);press(button.dataset.go!);};
  button.onlostpointercapture=()=>keys.delete(button.dataset.go!);
}
function zoom(delta:number){
  explore();
  const {view}=current.world;
  view.pixelsPerMetre=Math.max(16,Math.min(38,view.pixelsPerMetre+delta));
  show();
}
scene.addEventListener('wheel',e=>{e.preventDefault();zoom(-2*Math.sign(e.deltaY));},{passive:false});
scene.onpointerdown=e=>{
  if(e.target===wipe)return;
  scene.focus({preventScroll:true});scene.setPointerCapture(e.pointerId);
  held.set(e.pointerId,{x:e.clientX,y:e.clientY});
};
scene.onlostpointercapture=e=>held.delete(e.pointerId);
scene.onpointermove=e=>{
  const prev=held.get(e.pointerId);
  if(!prev)return;
  const other=[...held.values()].find(p=>p!==prev);
  if(other)zoom(.075*(Math.hypot(other.x-e.clientX,other.y-e.clientY)-Math.hypot(other.x-prev.x,other.y-prev.y)));
  else{
    explore();
    const {view}=current.world;
    view.yaw-=(e.clientX-prev.x)*.007;
    view.elevation=Math.max(.39,Math.min(1.15,view.elevation+(e.clientY-prev.y)*.004));
    show();
  }
  prev.x=e.clientX;prev.y=e.clientY;
};
change();
const resize=new ResizeObserver(()=>requestAnimationFrame(show));
resize.observe(scene);
window.addEventListener('pagehide',e=>{
  if(e.persisted)return;
  cancelAnimationFrame(raf);resize.disconnect();current?.world.dispose();left?.world.dispose();
});
