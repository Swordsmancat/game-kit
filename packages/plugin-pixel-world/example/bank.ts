import { brokenDial } from './hd/art';
import { preparePond } from './hd/prepare';
import { createPondWorld, pondCues, pondFps, pondFrames } from './pond';
import { allBrushes, bindBrushes, bindPondControls } from './pondControls';
import { createPondSound, type PondSound } from './pondSound';
import { ember } from './previewLook';
import { SWING_SECONDS } from './ranger';
import { bindResolution } from './resolution';
import { createPondWalk, ease } from './wade';

const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const scene = element('scene'), error = element('error');
const wadeCues = [
  {frame:0,name:'临水'}, {frame:45,name:'落脚'}, {frame:54,name:'灯影散开'},
  {frame:90,name:'举灯'}, {frame:111,name:'涉水'}, {frame:143,name:'回望'},
] as const;

function start() {
  const brush={value:ember ? allBrushes : 0};
  const stage=createPondWorld(scene,1,brokenDial,1,{style:ember ? 'ember' : undefined,ripples:true,brush});
  const {world,grove}=stage;
  const {view,canvas}=world;
  const {pond,terrain,water,ranger}=grove;
  const status=element('status'), cue=element<HTMLSelectElement>('cue'), route=element<HTMLSelectElement>('route');
  const slider=element<HTMLInputElement>('time');
  const controller=new AbortController(), signal=controller.signal;
  const keys=new Set<string>();
  const steady=matchMedia('(prefers-reduced-motion: reduce)');
  const axis=(a:string,b:string)=>Number(keys.has(a))-Number(keys.has(b));
  const initial=new URLSearchParams(location.search).get('route');
  let wading=initial==='wade' || (initial!=='tour' && ember);
  let sound:PondSound | undefined;
  let drag:{id:number,x:number,y:number,yaw:number,elevation:number,moved:boolean} | undefined;
  let frame=0, previous=0, paused=true, contacts=0, cursor=0, shot=0, attack=-Infinity;
  let turn=0, tilt=0, zoom=0;
  const walk=createPondWalk(ranger.root,terrain,water.position.y,pond,hit=>{
    contacts++;
    if (!paused && element('sound').ariaPressed==='true') sound?.play(hit);
  },grove);
  const redraw=()=>{previous=0;draw(0);};
  const density=bindResolution(world,signal,redraw);
  const controls=bindPondControls(world,grove,signal,redraw);
  bindBrushes(brush,signal,redraw);

  function positionWade(t:number) {
    const approach=steady.matches ? 1 : ease((t-.18)/1.18), reveal=steady.matches ? 0 : ease((t-3.45)/1.18);
    view.x=4.85+2.23*approach+.52*reveal;
    // Hold both the hood on the raised stone and the landing below it in frame.
    view.y=steady.matches ? .23 : .46+.34*approach+.06*reveal;
    view.z=-.35+.37*approach+.28*reveal;
    view.yaw=-.57+.25*reveal;
    view.elevation=.79-.17*reveal;
    view.pixelsPerMetre=steady.matches ? 43 : 52+8*approach-13*reveal;
  }
  function draw(dt:number) {
    const p=ranger.root.position, x=p.x, z=p.z, y=p.y;
    const dx=axis('KeyD','KeyA'), dz=axis('KeyS','KeyW');
    const manual=!walk.staged;
    const rotate=axis('KeyE','KeyQ')*dt*1.25;
    if (manual) view.yaw+=rotate; else turn+=rotate;
    let time:number;
    if (!manual && !wading) {
      cursor=Math.min(pondFrames-1,cursor+dt*pondFps);
      shot=Math.floor(cursor+1e-8);
      grove.stage(shot);
      time=shot/pondFps;
      if (shot===pondFrames-1 && !paused) pause(true);
    } else {
      const heading=(dx || dz) && walk.time-attack>=SWING_SECONDS ? Math.atan2(dx,dz)+view.yaw : undefined;
      if (dt>0) walk.advance(dt,heading);
      time=walk.time;
      if (manual) {
        view.x+=p.x-x;
        view.z+=p.z-z;
        view.y+=p.y-y;
      } else {
        positionWade(time);
        shot=Math.min(pondFrames-1,Math.floor(time*pondFps));
      }
      const age=time-attack;
      ranger.update(walk.poseTime,walk.moving,age<SWING_SECONDS ? age : null,age<.36 ? 1.46 : walk.lift,walk.look);
    }
    if (!manual) {
      view.yaw+=turn;
      view.elevation=Math.max(.39,Math.min(1.15,view.elevation+tilt));
      view.pixelsPerMetre=Math.max(16,Math.min(90,view.pixelsPerMetre+zoom));
      slider.value=String(shot);
      cue.value=String(shot);
      if (cue.selectedIndex<0) cue.value='';
    }
    grove.draw(time);
    const label=manual ? '自由行走' : !wading ? `F${shot}` : time<1.75 ? '临水' : time<3.05 ? '落脚' : time<4.25 ? '举灯' : '涉水';
    status.textContent=`${label} · ${time.toFixed(2)} s · 触水 ${contacts} 次 · ${Math.round(view.pixelsPerMetre*density())} px/m`;
  }
  function pause(stop:boolean) {
    paused=stop;
    previous=0;
    if (paused) sound?.silence();
    element('pause').textContent=paused ? '继续' : '暂停';
  }
  function reset(at:number,play=false) {
    keys.clear(); drag=undefined;
    turn=tilt=zoom=contacts=0;
    cursor=shot=at;
    attack=-Infinity;
    pause(true);
    walk.reset();
    if (wading && at) walk.advance(at/pondFps);
    element('free').ariaPressed='false';
    element('free').textContent='自由行走';
    element('swing').hidden=true;
    slider.disabled=false;
    pause(!play);
  }
  function selectRoute(play=false) {
    route.value=wading ? 'wade' : 'tour';
    cue.replaceChildren(new Option('定帧镜头',''));
    cue.options[0]!.disabled=true;
    for (const {frame:f,name} of wading ? wadeCues : pondCues) cue.add(new Option(`F${f} · ${name}`,String(f)));
    reset(wading ? 0 : 72,play);
  }
  function takeOver() {
    if (!walk.staged) return;
    walk.takeOver(wading ? undefined : shot/pondFps);
    slider.disabled=true;
    element('free').ariaPressed='true';
    element('free').textContent='返回路线';
    element('swing').hidden=false;
  }
  function strike() {
    if (walk.time-attack>=SWING_SECONDS) attack=walk.time;
    pause(false);
  }
  function click(id:string,action:()=>void) {
    element(id).addEventListener('click',()=>{action();draw(0);},{signal});
  }
  click('pause',()=>{
    if (paused && !wading && walk.staged && shot===pondFrames-1) reset(0,true);
    else pause(!paused);
  });
  element('step').addEventListener('click',()=>{pause(true);draw(1/pondFps);},{signal});
  click('replay',()=>reset(0,true));
  click('home',()=>reset(wading ? 0 : 72));
  click('reset',()=>{controls.reset();reset(wading ? 0 : 72);});
  click('free',()=>{
    if (walk.staged) {takeOver();pause(false);} else reset(shot);
  });
  click('swing',strike);
  route.addEventListener('change',()=>{wading=route.value==='wade';selectRoute();draw(0);},{signal});
  cue.addEventListener('change',()=>{reset(Number(cue.value));draw(0);},{signal});
  slider.addEventListener('input',()=>{reset(Number(slider.value));draw(0);},{signal});
  function unavailable() {
    element('sound').ariaPressed='false';
    error.textContent='无法开启水声，请检查浏览器的音频权限。';
  }
  click('sound',()=>{
    const on=element('sound').ariaPressed!=='true';
    element('sound').ariaPressed=String(on);
    if (!on) return sound?.silence();
    error.textContent='';
    try {
      sound ??= createPondSound(view);
      void sound.resume().catch(unavailable);
    } catch { unavailable(); }
  });
  canvas.addEventListener('pointerdown',e=>{
    if (!e.isPrimary || e.button!==0) return;
    scene.focus({preventScroll:true});
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:view.yaw,elevation:view.elevation,moved:false};
  },{signal});
  canvas.addEventListener('pointermove',e=>{
    if (drag?.id!==e.pointerId) return;
    if (!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<3) return;
    drag.moved=true;
    if (wading) takeOver();
    const yaw=drag.yaw-(e.clientX-drag.x)*.007;
    const elevation=Math.max(.39,Math.min(1.15,drag.elevation+(e.clientY-drag.y)*.004));
    if (walk.staged) {turn+=yaw-view.yaw; tilt+=elevation-view.elevation;}
    else {view.yaw=yaw;view.elevation=elevation;}
    draw(0);
  },{signal});
  canvas.addEventListener('pointerup',e=>{
    if (drag?.id!==e.pointerId || drag.moved) return;
    const id=world.pickLight(e.clientX,e.clientY);
    if (id) controls.select(id);
  },{signal});
  canvas.addEventListener('lostpointercapture',e=>{if (drag?.id===e.pointerId) drag=undefined;},{signal});
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    if (!e.deltaY) return;
    if (wading) takeOver();
    const ppm=Math.max(16,Math.min(90,view.pixelsPerMetre-2*Math.sign(e.deltaY)));
    if (walk.staged) zoom+=ppm-view.pixelsPerMetre; else view.pixelsPerMetre=ppm;
    draw(0);
  },{signal,passive:false});
  window.addEventListener('keydown',e=>{
    if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement || e.repeat) return;
    if (e.code==='Space' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      if (walk.staged) pause(!paused); else strike();
    } else if (/^Key[WASDQE]$/.test(e.code)) {
      const moving=/^Key[WASD]$/.test(e.code);
      if (moving || wading) takeOver();
      keys.add(e.code);
      if (moving) pause(false);
      else if (paused) {
        const angle=axis('KeyE','KeyQ')*1.25/pondFps;
        if (walk.staged) turn+=angle; else view.yaw+=angle;
        draw(0);
      }
    }
  },{signal});
  window.addEventListener('keyup',e=>keys.delete(e.code),{signal});
  for (const btn of document.querySelectorAll<HTMLElement>('[data-key]')) {
    btn.addEventListener('pointerdown',e=>{
      btn.setPointerCapture(e.pointerId);
      takeOver();keys.add(btn.dataset.key!);pause(false);
    },{signal});
    btn.addEventListener('lostpointercapture',()=>keys.delete(btn.dataset.key!),{signal});
  }
  window.addEventListener('blur',()=>{keys.clear();drag=undefined;},{signal});
  document.addEventListener('visibilitychange',()=>{previous=0;if(document.hidden)sound?.silence();},{signal});
  function tick(now:number) {
    if (!paused && !document.hidden) {
      draw(previous ? Math.min(.25,(now-previous)/1000) : 0);
      previous=now;
    }
    frame=requestAnimationFrame(tick);
  }
  const observer=new ResizeObserver(()=>{if (paused) draw(0);});
  function dispose() {
    cancelAnimationFrame(frame);
    controller.abort();
    observer.disconnect();
    sound?.dispose();
    world.dispose();
  }
  window.addEventListener('pagehide',e=>{if (!e.persisted) dispose();},{signal});
  try {
    preparePond(stage,brush);
    selectRoute(wading);
    draw(0);
    observer.observe(scene);
    frame=requestAnimationFrame(tick);
  } catch (cause) {
    dispose();
    throw cause;
  }
}

try { start(); }
catch (cause) { error.textContent=`无法启动森林池塘。请检查 WebGL 2 支持。${cause}`; }
