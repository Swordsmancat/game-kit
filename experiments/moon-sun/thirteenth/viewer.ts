import { initial, source, type View } from './scene';
import { createStock } from './stock';
import { createPort } from './port';

const element=(id:string)=>document.getElementById(id)!;

function open() {
  const reference=document.querySelector<HTMLImageElement>('#reference')!;
  const power=element('power');
  const orbit=element('orbit');
  const degrees=element('degrees');
  const stock=createStock(element('stock'));
  const port=createPort(element('port'));
  const view:View={...initial};
  let angle=0, request=0, last=0;

  function draw() {
    view.yaw=initial.yaw+angle*Math.PI/180;
    stock.draw(view);
    port.draw(view);
    degrees.textContent=`${angle>0?'+':''}${angle.toFixed(1)}°`;
  }
  function light(on:boolean) {
    view.powered=on;
    reference.src=on?source.on:source.off;
    power.ariaPressed=String(on);
    power.textContent=on?'熄灯':'点灯';
    draw();
  }
  function turn(to:number) {
    angle=((to%360+540)%360)-180;
    draw();
  }
  function tick(now:number) {
    turn(angle+Math.max(0,Math.min(100,now-last))*.012);
    last=now;
    request=requestAnimationFrame(tick);
  }
  function auto(enabled:boolean) {
    if (enabled===!!request) return;
    cancelAnimationFrame(request);
    last=performance.now();
    request=enabled?requestAnimationFrame(tick):0;
    orbit.ariaPressed=String(enabled);
    orbit.textContent=enabled?'暂停环绕':'自动环绕';
  }
  function step(delta:number) {
    auto(false);
    turn(angle+delta);
  }
  function reset() {
    auto(false);
    drag=undefined;
    angle=0;
    light(initial.powered);
  }
  power.onclick=()=>light(!view.powered);
  orbit.onclick=()=>auto(!request);
  element('left').onclick=()=>step(-15);
  element('right').onclick=()=>step(15);
  element('reset').onclick=reset;
  window.onkeydown=e=>{
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    if (e.code==='ArrowLeft' || e.code==='ArrowRight') {
      e.preventDefault();
      step(e.code==='ArrowLeft'?-1:1);
    } else if (!e.repeat) {
      if (e.code==='KeyL') light(!view.powered);
      if (e.code==='KeyR') reset();
    }
  };

  let drag:{id:number;x:number;start:number;width:number}|undefined;
  for (const host of [element('stock'),element('port')]) {
    host.onpointerdown=e=>{
      if (!e.isPrimary || e.button!==0) return;
      auto(false);
      host.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,start:angle,width:host.clientWidth};
    };
    host.onpointermove=e=>{
      if (drag?.id===e.pointerId) turn(drag.start+(drag.x-e.clientX)*90/drag.width);
    };
    host.onlostpointercapture=e=>{ if (drag?.id===e.pointerId) drag=undefined; };
  }
  document.onvisibilitychange=()=>{ if (document.hidden) auto(false); };
  window.onpagehide=e=>{
    auto(false);
    if (!e.persisted) { stock.dispose(); port.dispose(); }
  };
  light(initial.powered);
}

try { open(); } catch (error) {
  element('error').textContent=`无法打开岸灯对照，请检查浏览器的 WebGL 2 支持。${error}`;
  throw error;
}
