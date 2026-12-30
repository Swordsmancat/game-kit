import { Mesh, Vector3, type BufferGeometry, type ShaderMaterial } from 'three';
import { createPixelCrownCutout, createPixelWorld, type PixelCrownCutout } from '@game-kit/plugin-pixel-world';
import { groveWorldOptions } from '../../../packages/plugin-pixel-world/example/grove';
import { createRidge, stageRidge } from '../transfer/ridge';
import { setLight, fps, frames } from '../route';
import { prepareSurfaces } from '../twelfth/surfaces';
import { feature } from '../fifteenth/regions';
import { mask } from '../eleventh/study';
import { prepareShapes } from '../seventeenth/shapes';
import { plantOnRidge, target } from './layout';

type Controls=(draw:(home?:boolean)=>void)=>HTMLElement;

// This route has its own camera, grade, lighting, clock and gait. The pond's
// hand-drawn paving and lamp guides have no counterparts in the pass.
export function openRidge(controls:Controls,reset:()=>void,project:()=>{yaw:number;elevation:number}|undefined) {
  const host=document.getElementById('pool')!;
  const world=createPixelWorld({...groveWorldOptions(host,'woodland'),width:1440,height:810});
  let sight!:PixelCrownCutout;
  const ridge=createRidge(world,terrain=>{
    sight=createPixelCrownCutout(world,terrain);
    return sight.planting;
  });
  let batch:Mesh<BufferGeometry,ShaderMaterial>|undefined;
  world.scene.traverse(o=>{
    if(!batch && o instanceof Mesh && o.geometry.hasAttribute('crownMask')) batch=o;
  });
  plantOnRidge(world,ridge.terrain,batch!);
  mask.value &= ~feature.paths;
  prepareSurfaces(world,ridge);
  prepareShapes(world,[],target.get(world)!);
  const {view}=world, {ranger}=ridge;
  const bladeTip=new Vector3(),focus=[{foot:ranger.root.position,bladeTip}];
  const slider=document.querySelector<HTMLInputElement>('#time')!,clock=document.querySelector<HTMLOutputElement>('#clock')!;
  const play=document.getElementById('play')!;
  const sun=document.querySelector<HTMLButtonElement>('[data-sky="sun"]')!,night=document.querySelector<HTMLButtonElement>('[data-sky="night"]')!;
  let frame=72,turn=0,tilt=0,zoom=0,dark=false,request=0;
  const cues=[[0,'入山'],[48,'路口'],[72,'风车'],[90,'挥剑'],[138,'远望']] as const;
  const buttons=cues.map(([at,name])=>{
    const button=document.createElement('button');button.textContent=name;
    button.onclick=()=>{pause();frame=at;zoom=0;draw(true);};
    document.getElementById('stops')!.append(button);
    return button;
  });
  function draw(home=false) {
    if(home) turn=tilt=0;
    const {moving,time,attack}=stageRidge(world,ridge,frame);
    const angle=project()??view;
    view.yaw=angle.yaw+turn;
    view.elevation=Math.max(.32,Math.min(1.12,angle.elevation+tilt));
    view.pixelsPerMetre=3*Math.max(15,Math.min(52,view.pixelsPerMetre+zoom));
    ranger.update(time,moving,attack);
    ranger.getBladeTip(bladeTip);sight.setFocus(focus);
    ridge.draw(time);
    clock.value=`F${frame}`;slider.value=String(frame);
    buttons.forEach((b,i)=>b.ariaPressed=String(cues[i]![0]===frame));
  }
  function weather(value:boolean) {
    dark=value;setLight(world,dark);
    sun.ariaPressed=String(!dark);night.ariaPressed=String(dark);draw();
  }
  function pause() {cancelAnimationFrame(request);request=0;play.textContent='播放';}
  play.onclick=()=>{
    if(request) return pause();
    if(frame===frames-1) frame=0;
    const start=performance.now()-frame*1000/fps;
    function tick(time:number) {
      const next=Math.min(frames-1,Math.floor((time-start)*fps));
      if(next>=0 && next!==frame) {frame=next;draw();}
      if(frame===frames-1) pause(); else request=requestAnimationFrame(tick);
    }
    request=requestAnimationFrame(tick);play.textContent='暂停';
  };
  slider.max=String(frames-1);slider.oninput=()=>{pause();frame=Number(slider.value);draw();};
  sun.onclick=()=>weather(false);night.onclick=()=>weather(true);night.textContent='入夜';
  for(const selector of ['#tools','#free','[data-sky="rain"]','[data-sky="after"]']) document.querySelector(selector)!.remove();
  document.getElementById('reset')!.onclick=()=>{pause();frame=72;turn=tilt=zoom=0;reset();weather(false);};
  const full=document.getElementById('full')!;full.hidden=!document.fullscreenEnabled;full.onclick=()=>host.requestFullscreen();
  let drag:{x:number;y:number;turn:number;tilt:number}|undefined;
  host.onpointerdown=e=>{host.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,turn,tilt};};
  host.onpointermove=e=>{
    if(!drag) return;
    turn=drag.turn+(drag.x-e.clientX)*.007;tilt=drag.tilt+(e.clientY-drag.y)*.004;draw();
  };
  host.onlostpointercapture=()=>{drag=undefined;};
  host.onwheel=e=>{e.preventDefault();zoom=Math.max(-12,Math.min(28,zoom-2*Math.sign(e.deltaY)));draw();};
  const size=controls(draw);size.textContent='1440 × 810';
  host.ariaLabel='风车山道实时画面，拖动转镜，滚轮缩放';
  const resize=new ResizeObserver(()=>draw());resize.observe(world.canvas);
  window.addEventListener('pagehide',e=>{pause();if(!e.persisted){resize.disconnect();world.dispose();}});
  document.onvisibilitychange=()=>{if(document.hidden) pause();};
  weather(false);
}
