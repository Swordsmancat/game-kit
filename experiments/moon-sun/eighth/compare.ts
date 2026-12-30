import type { PixelPondWeather } from '@game-kit/plugin-pixel-world';
import { createPondWorld, pondCues, pondFps, pondFrames, type PondArt } from '../../../packages/plugin-pixel-world/example/pond';
import { brokenDial, weatherAt } from './art';
import { walker } from './walk';

type Study = {
  initialIndex?: 0 | 1 | 2;
  initialWeather?: PixelPondWeather;
  create?(pool:HTMLElement,density:1|2|3): ReturnType<typeof createPondWorld>;
  projection?: {yaw:number; elevation:number};
  controls(redraw: (restoreAngles?:boolean) => void): HTMLElement;
  reset?(): void;
  prepare(scene: ReturnType<typeof createPondWorld>): void;
};
type Comparison = 'art' | 'density' | { detail: NonNullable<PondArt['detail']> } | Study;

function open(mode:Comparison) {
  const pool=document.querySelector<HTMLElement>('#pool')!;
  const editions=document.getElementById('editions')!;
  const play=document.querySelector<HTMLButtonElement>('#play')!, free=document.querySelector<HTMLButtonElement>('#free')!;
  const stops=document.getElementById('stops')!, walkKeys=document.getElementById('walkKeys')!;
  const slider=document.querySelector<HTMLInputElement>('#time')!, clock=document.querySelector<HTMLOutputElement>('#clock')!;
  const local=document.querySelector<HTMLSelectElement>('#local')!, power=document.querySelector<HTMLButtonElement>('#power')!;
  const gain=document.querySelector<HTMLInputElement>('#gain')!, tint=document.querySelector<HTMLInputElement>('#tint')!;
  const amount=document.querySelector<HTMLOutputElement>('#amount')!, dark=document.querySelector<HTMLButtonElement>('#dark')!;
  const skies=document.querySelectorAll<HTMLButtonElement>('[data-sky]');
  const resolution=mode==='density';
  const tenth=typeof mode==='object' && 'detail' in mode;
  const trial=typeof mode==='object' && 'prepare' in mode ? mode : undefined;
  if (tenth) {
    document.title='第十批 · 断环与湿石同帧对照';
    document.querySelector('header small')!.textContent='PIXEL WORLD　/　第十批';
    document.getElementById('keys')!.textContent='C 同帧切换　·　1 原稿　2 新稿';
  }
  if (resolution) {
    document.title='第八批 · 森林池塘分辨率对照';
    document.querySelector('header small')!.textContent='PIXEL WORLD　/　第八批';
    editions.classList.add('density');
    editions.ariaLabel='逻辑分辨率';
    document.getElementById('fixedSize')!.hidden=true;
    document.getElementById('keys')!.textContent='1 / 2 / 3 选分辨率　·　C 循环';
  }
  if (resolution || tenth || trial) {
    const full=document.getElementById('full')!;
    full.hidden=!document.fullscreenEnabled;
    full.onclick=()=>pool.requestFullscreen();
  }
  const views=tenth ? [
    {id:'before',label:'第八批 · 原稿',density:1,study:true},
    {id:'after',label:'第十批 · 断环与湿石',density:1,study:true},
  ] as const : resolution || trial ? [
    {id:'low',label:'480 × 270',density:1,study:true},
    {id:'medium',label:'960 × 540',density:2,study:true},
    {id:'high',label:'1440 × 810',density:3,study:true},
  ] as const : [
    {id:'before',label:'第七批 · 原稿',density:1,study:false},
    {id:'after',label:'第八批 · 精修',density:1,study:true},
  ] as const;
  let selected=trial ? trial.initialIndex ?? 0 : views.length-1;
  function create(index:number) {
    const view=views[index]!;
    if (trial?.create) return trial.create(pool,view.density);
    const art=tenth && view.id==='after' ? {...brokenDial,detail:mode.detail} : view.study ? brokenDial : undefined;
    return createPondWorld(pool,1,art,view.density);
  }
  const study=create(selected);
  const scenes=new Map([[selected,study]]);
  let scene=study;
  const picker=trial ? trial.controls(restoreAngles=>{
    if(restoreAngles) turn=tilt=0;
    draw();
  }) : editions;
  const buttons=views.map(({id,label},index)=>{
    const button=document.createElement('button');
    button.id=id;
    button.textContent=label;
    button.ariaPressed=String(index===selected);
    button.onclick=()=>show(index);
    picker.append(button);
    return button;
  });
  let sky:PixelPondWeather=trial?.initialWeather ?? 'night', blackout=false;
  const lamps=study.grove.fixtures.map(({id})=>({id,power:true,tint:'#ffffff',intensity:1}));
  const off=lamps.map(lamp=>({...lamp,power:false}));
  let chosen=lamps.find(lamp=>lamp.id===local.value)!;
  const walk=walker(study.grove.terrain,study.grove.trees,study.grove.fixtures);
  const camera={...study.world.view};
  let frame=72, time=frame/pondFps, walking=false, turn=0, tilt=0, zoom=0;
  let request=0, last=0;
  slider.max=String(pondFrames-1);
  const cues=pondCues.map(({name,frame})=>{
    const button=document.createElement('button');
    button.textContent=name;
    button.onclick=()=>{ turn=tilt=zoom=0; seek(frame); };
    stops.append(button);
    return {frame,button};
  });

  function draw() {
    const {world,grove}=scene, view=world.view;
    if (walking) {
      const {x,y,z,yaw,moving,age,lift}=walk.pose;
      grove.ranger.root.position.set(x,y,z);
      grove.ranger.root.rotation.y=yaw;
      grove.ranger.update(time,moving,age,lift);
    } else {
      grove.stage(frame);
      Object.assign(camera,view);
      slider.value=String(frame);
      clock.value=`F${frame}`;
      for (const cue of cues) cue.button.ariaPressed=String(cue.frame===frame);
    }
    Object.assign(view,camera);
    const projection=trial?.projection ?? camera;
    view.yaw=projection.yaw+turn;
    view.elevation=Math.max(.39,Math.min(1.15,projection.elevation+tilt));
    // Changing logical density must leave the camera's world-space framing alone.
    view.pixelsPerMetre=views[selected]!.density*Math.max(16,Math.min(52,camera.pixelsPerMetre+zoom));
    grove.draw(walking ? time : frame/pondFps);
  }
  function lights() {
    scene.grove.locals.apply(blackout ? off : lamps);
    dark.ariaPressed=String(blackout);
    dark.textContent=blackout?'恢复灯光':'全部熄灯';
    power.ariaPressed=String(chosen.power && !blackout);
    power.textContent=chosen.power && !blackout?'已通电':'已断电';
    gain.value=String(Math.round(100*chosen.intensity));
    amount.value=`${gain.value}%`;
    tint.value=chosen.tint;
    power.disabled=gain.disabled=tint.disabled=blackout;
    draw();
  }
  function apply(fresh=false) {
    for (const option of skies) option.ariaPressed=String(sky===option.dataset.sky);
    weatherAt(scene.world,scene.grove.pond,sky,views[selected]!.study);
    // Bind the study shaders once per density, after the pond has its weather materials.
    if (fresh) trial?.prepare(scene);
    lights();
  }
  const resize=new ResizeObserver(draw);
  function show(index:number) {
    if (index===selected) return;
    const cached=scenes.get(index);
    const next=cached ?? create(index);
    if (!cached) scenes.set(index,next);
    resize.disconnect();
    scene.world.canvas.hidden=true;
    buttons[selected]!.ariaPressed='false';
    selected=index;
    scene=next;
    scene.world.canvas.hidden=false;
    buttons[selected]!.ariaPressed='true';
    apply(!cached);
    resize.observe(scene.world.canvas);
    last=0;
  }
  for (const option of skies) option.onclick=()=>{ sky=option.dataset.sky as PixelPondWeather; apply(); };
  function selectLamp(id:string) {
    local.value=id;
    chosen=lamps.find(lamp=>lamp.id===id)!;
    lights();
  }
  local.onchange=()=>selectLamp(local.value);
  power.onclick=()=>{ chosen.power=!chosen.power; lights(); };
  gain.oninput=()=>{ chosen.intensity=Number(gain.value)/100; lights(); };
  tint.oninput=()=>{ chosen.tint=tint.value; lights(); };
  dark.onclick=()=>{ blackout=!blackout; lights(); };

  function pause() {
    cancelAnimationFrame(request);
    request=last=0;
    play.textContent='播放';
    walk.keys.clear();
  }
  function tick(now:number) {
    const dt=last ? (now-last)/1000 : 0;
    last=now;
    if (walking) {
      const step=Math.min(.065,dt);
      time+=step;
      walk.step(step,camera,trial?.projection ? trial.projection.yaw+turn-camera.yaw : turn);
      draw();
    } else {
      time+=dt;
      const next=Math.min(pondFrames-1,Math.floor(time*pondFps));
      if (frame!==next) { frame=next; draw(); }
      if (frame===pondFrames-1) return pause();
    }
    request=requestAnimationFrame(tick);
  }
  function resume() {
    if (request) return;
    if (!walking && frame===pondFrames-1) time=0;
    play.textContent='暂停';
    request=requestAnimationFrame(tick);
  }
  function route(at:number) {
    pause();
    walking=false;
    walkKeys.hidden=true;
    slider.hidden=clock.hidden=stops.hidden=false;
    free.ariaPressed='false';
    free.textContent='自由行走';
    frame=at; time=frame/pondFps;
  }
  function seek(at:number) {
    route(at);
    draw();
  }
  play.onclick=()=>request ? pause() : resume();
  slider.oninput=()=>seek(Number(slider.value));
  free.onclick=()=>{
    if (walking) return seek(frame);
    const {position,rotation}=scene.grove.ranger.root;
    Object.assign(walk.pose,{x:position.x,y:position.y,z:position.z,yaw:rotation.y,moving:false,age:-1,lift:0});
    walking=true;
    free.ariaPressed='true';
    free.textContent='返回路线';
    walkKeys.hidden=false;
    slider.hidden=clock.hidden=stops.hidden=true;
    resume();
  };
  function strike() {
    if (walk.pose.age<0) walk.pose.age=0;
    resume();
  }
  document.getElementById('strike')!.onclick=strike;
  for (const button of walkKeys.querySelectorAll<HTMLButtonElement>('[data-key]')) {
    button.onpointerdown=e=>{ button.setPointerCapture(e.pointerId); walk.keys.add(button.dataset.key!); resume(); };
    button.onlostpointercapture=()=>walk.keys.delete(button.dataset.key!);
  }
  document.getElementById('reset')!.onclick=()=>{
    trial?.reset?.();
    sky=trial?.initialWeather ?? 'night'; blackout=false; turn=tilt=zoom=0;
    for (const lamp of lamps) Object.assign(lamp,{power:true,intensity:1,tint:'#ffffff'});
    local.value='ranger'; chosen=lamps.find(lamp=>lamp.id===local.value)!;
    route(72);
    apply();
  };
  window.onkeydown=e=>{
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (!e.repeat) {
      const cycle=trial ? e.code==='KeyR' && !(e.target instanceof HTMLSelectElement) : e.code==='KeyC';
      if (cycle) show((selected+1)%views.length);
      if ((resolution || tenth) && /^Digit[123]$/.test(e.code)) {
        const index=Number(e.code.slice(-1))-1;
        if (index<views.length) show(index);
      }
    }
    if (!walking) return;
    if (['KeyA','KeyW','KeyS','KeyD'].includes(e.code)) { walk.keys.add(e.code); resume(); }
    if (e.code==='Space') { e.preventDefault(); if (!e.repeat) strike(); }
  };
  window.onkeyup=e=>walk.keys.delete(e.code);
  window.onblur=()=>walk.keys.clear();
  document.onvisibilitychange=()=>{ if (document.hidden) pause(); };
  let drag:{id:number;x:number;y:number;turn:number;tilt:number;moved:boolean}|undefined;
  pool.onpointerdown=e=>{
    if (!e.isPrimary || e.button!==0) return;
    pool.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,turn,tilt,moved:false};
  };
  pool.onpointermove=e=>{
    if (drag?.id!==e.pointerId) return;
    if (!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<3) return;
    drag.moved=true;
    turn=drag.turn-(e.clientX-drag.x)*.007;
    const elevation=trial?.projection?.elevation ?? camera.elevation;
    tilt=Math.max(.39-elevation,Math.min(1.15-elevation,drag.tilt+(e.clientY-drag.y)*.004));
    draw();
  };
  pool.onpointerup=e=>{
    if (drag?.id!==e.pointerId || drag.moved) return;
    const id=scene.world.pickLight(e.clientX,e.clientY);
    if (id) selectLamp(id);
  };
  pool.onlostpointercapture=e=>{ if (drag?.id===e.pointerId) drag=undefined; };
  pool.onwheel=e=>{
    e.preventDefault();
    zoom=Math.max(16,Math.min(52,camera.pixelsPerMetre+zoom-2*Math.sign(e.deltaY)))-camera.pixelsPerMetre;
    draw();
  };
  window.onpagehide=e=>{
    pause();
    if (e.persisted) return;
    resize.disconnect();
    for (const {world} of scenes.values()) world.dispose();
  };
  apply(true);
  resize.observe(scene.world.canvas);
}
export function comparePond(mode:Comparison) {
  try { open(mode); } catch (error) {
    document.getElementById('error')!.textContent=`无法打开森林池塘，请检查浏览器的 WebGL 2 支持。${error}`;
    throw error;
  }
}
