import { Vector3 } from 'three';
import { createPixelCrownCutout, createPixelWorld, type PixelCrownCutout } from '@game-kit/plugin-pixel-world';
import { groveWorldOptions } from '../../../packages/plugin-pixel-world/example/grove';
import { createRidge, stageRidge } from '../transfer/ridge';
import { fps, frames, setLight } from '../route';

type Controls=(redraw:()=>void)=>HTMLElement;
export function mill(controls:Controls, reset:()=>void) {
  const host=document.getElementById('pool')!;
  const world=createPixelWorld({...groveWorldOptions(host,'woodland'),width:1440,height:810});
  let sight!:PixelCrownCutout;
  const scene=createRidge(world,terrain=>{
    sight=createPixelCrownCutout(world,terrain);
    return sight.planting;
  });
  const {ranger}=scene;
  const bladeTip=new Vector3(),focus=[{foot:ranger.root.position,bladeTip}];
  const slider=document.querySelector<HTMLInputElement>('#time')!,clock=document.getElementById('clock')!;
  const play=document.getElementById('play')!,sun=document.querySelector<HTMLButtonElement>('[data-sky=sun]')!;
  const night=document.querySelector<HTMLButtonElement>('[data-sky=night]')!;
  let frame=72,turn=0,tilt=0,zoom=0,tick=0;
  const cues=[[0,'入山'],[48,'路口'],[72,'风车'],[90,'挥剑'],[138,'远望']] as const;
  const stops=cues.map(([f,label])=>{
    const button=document.createElement('button');button.textContent=label;
    button.onclick=()=>{turn=tilt=zoom=0;seek(f);};
    document.getElementById('stops')!.append(button);
    return button;
  });
  function draw() {
    const {time,moving,attack}=stageRidge(world,scene,frame);
    const {view}=world;
    view.yaw+=turn;view.elevation=Math.max(.32,Math.min(1.12,view.elevation+tilt));
    view.pixelsPerMetre=3*Math.max(15,Math.min(52,view.pixelsPerMetre+zoom));
    ranger.update(time,moving,attack);
    ranger.getBladeTip(bladeTip);sight.setFocus(focus);
    scene.draw(time);
    clock.textContent=`F${frame}`;slider.value=String(frame);
    stops.forEach((b,i)=>b.ariaPressed=String(cues[i]![0]===frame));
  }
  function lighting(dark:boolean) {
    setLight(world,dark);night.ariaPressed=String(dark);sun.ariaPressed=String(!dark);draw();
  }
  function pause() {cancelAnimationFrame(tick);tick=0;play.textContent='播放';}
  function seek(f:number) {pause();frame=f;draw();}
  play.onclick=()=>{
    if(tick) return pause();
    if(frame===frames-1) frame=0;
    const start=performance.now()-frame*1000/fps;
    function advance(ms:number) {
      const f=Math.min(frames-1,Math.floor((ms-start)*fps/1000));
      if(f>=0 && f!==frame) {frame=f;draw();}
      if(frame===frames-1) pause();else tick=requestAnimationFrame(advance);
    }
    tick=requestAnimationFrame(advance);play.textContent='暂停';
  };
  slider.max=String(frames-1);slider.oninput=()=>seek(Number(slider.value));
  sun.onclick=()=>lighting(false);night.onclick=()=>lighting(true);night.textContent='入夜';
  for(const s of ['#tools','#free','[data-sky=rain]','[data-sky=after]']) document.querySelector(s)!.remove();
  document.getElementById('reset')!.onclick=()=>{pause();frame=72;turn=tilt=zoom=0;reset();lighting(false);};
  const full=document.getElementById('full')!;full.hidden=!document.fullscreenEnabled;full.onclick=()=>host.requestFullscreen();
  let drag:{x:number;y:number;turn:number;tilt:number}|undefined;
  host.onpointerdown=e=>{host.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,turn,tilt};};
  host.onpointermove=e=>{
    if(!drag) return;
    turn=drag.turn+(drag.x-e.clientX)*.007;tilt=drag.tilt+(e.clientY-drag.y)*.004;draw();
  };
  host.onlostpointercapture=()=>{drag=undefined;};
  host.onwheel=e=>{e.preventDefault();zoom=Math.max(-12,Math.min(28,zoom-2*Math.sign(e.deltaY)));draw();};
  controls(draw).textContent='1440 × 810';
  host.ariaLabel='风车山道实时画面，拖动转镜，滚轮缩放';
  const resize=new ResizeObserver(draw);resize.observe(world.canvas);
  window.addEventListener('pagehide',e=>{pause();if(!e.persisted){resize.disconnect();world.dispose();}});
  document.onvisibilitychange=()=>{if(document.hidden) pause();};
  lighting(false);
}
