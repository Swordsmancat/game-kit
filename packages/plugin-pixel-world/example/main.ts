import { createGameHost } from '@game-kit/core';
import { createPixelWorldPlugin, PIXEL_WORLD_SERVICE } from '@game-kit/plugin-pixel-world';
import { Raycaster } from 'three';
import { createGrove, groveView } from './grove';
import { SWING_SECONDS } from './ranger';

const host = createGameHost({ appId: 'sundial-grove' });
const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const scene = element('scene');
host.use(createPixelWorldPlugin({host:scene, view:groveView}));
host.use({
  id: 'sundial-grove', requires: [PIXEL_WORLD_SERVICE],
  setup(ctx) {
    const world = ctx.require(PIXEL_WORLD_SERVICE);
    const {view, lighting, canvas} = world;
    const grove = createGrove(world);
    const {terrain, ranger, sculpt} = grove;
    const raycaster = new Raycaster();
    const keys = new Set<string>();
    const controller = new AbortController(), signal = controller.signal;
    const brush = element<HTMLSelectElement>('brush'), sun = element<HTMLInputElement>('sun');
    let time=0, attack=-1, paused=false, frame=0, previous=0, steps=0;
    let drag: {x:number,y:number,yaw:number,elevation:number} | undefined;
    function home() {
      grove.home();
      attack=-1;
      keys.clear();
    }
    const enabled = (id:string) => element(id).getAttribute('aria-pressed')==='true';
    function update(dt:number) {
      time+=dt;
      const axis = (positive:string,negative:string) => Number(keys.has(positive))-Number(keys.has(negative));
      view.yaw+=axis('KeyE','KeyQ')*dt*1.25;
      const dx=axis('KeyD','KeyA'), dz=axis('KeyS','KeyW');
      const moving = dx!==0 || dz!==0;
      const p=ranger.root.position;
      if (moving) {
        const heading=Math.atan2(dx,dz)+view.yaw;
        const nx=p.x+Math.sin(heading)*dt*3.3, nz=p.z+Math.cos(heading)*dt*3.3;
        if (Math.abs(nx)<8 && Math.abs(nz)<8 && (terrain.heightAt(nx,nz)??-2)>=0) {
          p.x=nx; p.z=nz;
        }
        ranger.root.rotation.y=heading;
      }
      p.y=terrain.heightAt(p.x,p.z)!;
      const age=time-attack;
      ranger.update(time,moving,age>=SWING_SECONDS ? null : age);
      const ease=1-Math.exp(-7*dt);
      view.x+=(p.x-.42-view.x)*ease;
      view.z+=(p.z-2.15-view.z)*ease;
      view.y+=(groveView.y+p.y-view.y)*ease;
      const level=Number(sun.value)/100;
      lighting.daylight=level;
      lighting.sun.set(-.89, .37+level*.8, .53-level*.98);
      lighting.rays=enabled('rays')?.30:0;
      lighting.wind=enabled('wind')?1:0;
      grove.draw(time, enabled('lights'));
      element('status').textContent=`${view.pixelsPerMetre} px/m  ·  ${Math.round(level*100)}%${paused ? `  ·  ${time.toFixed(2)} s` : ''}`;
    }
    function pause(state:boolean) {
      paused=state; previous=0;
      element('pause').textContent=paused?'继续':'暂停';
    }
    function slash() { attack=time; }
    const click = (id:string, fn:()=>void) => element(id).addEventListener('click',()=>{fn();if(paused)update(0);},{signal});
    click('home',home);
    click('swing',slash);
    click('pause',()=>pause(!paused));
    click('step',()=>{pause(true);steps++;});
    click('undo',()=>sculpt());
    for (const id of ['rays','wind','lights']) click(id,()=>element(id).setAttribute('aria-pressed',String(!enabled(id))));
    sun.addEventListener('input',()=>{if(paused) update(0);},{signal});
    brush.addEventListener('change',()=>scene.classList.toggle('edit',brush.value!=='0'),{signal});
    canvas.addEventListener('pointerdown',e=>{
      scene.focus({preventScroll:true});
      if (brush.value!=='0') {
        world.ray(e.clientX,e.clientY,raycaster.ray);
        const hit=raycaster.intersectObject(terrain.mesh,false)[0];
        if(hit){
          sculpt(hit.point.x,hit.point.z,Number(brush.value)*.68);
          element('hint').textContent=`地形高度 ${terrain.heightAt(hit.point.x,hit.point.z)?.toFixed(2)} m`;
          if(paused)update(0);
        }
        return;
      }
      canvas.setPointerCapture(e.pointerId);
      drag={x:e.clientX,y:e.clientY,yaw:view.yaw,elevation:view.elevation};
    },{signal});
    canvas.addEventListener('pointermove',e=>{
      if (!drag) return;
      view.yaw=drag.yaw-(e.clientX-drag.x)*.007;
      view.elevation=Math.min(1.15,Math.max(.39,drag.elevation+(e.clientY-drag.y)*.004));
      if(paused)update(0);
    },{signal});
    canvas.addEventListener('lostpointercapture',()=>{drag=undefined;},{signal});
    canvas.addEventListener('wheel',e=>{
      e.preventDefault(); view.pixelsPerMetre=Math.max(16,Math.min(38,view.pixelsPerMetre-2*Math.sign(e.deltaY)));
      if(paused)update(0);
    },{passive:false, signal});
    window.addEventListener('keydown',e=>{
      if (e.ctrlKey||e.metaKey||e.altKey) return;
      if(e.code==='Space' && !(e.target instanceof HTMLSelectElement)) {
        e.preventDefault(); if(!e.repeat){slash();if(paused)update(0);}
      } else keys.add(e.code);
    },{signal});
    window.addEventListener('keyup',e=>keys.delete(e.code),{signal});
    window.addEventListener('blur',()=>{keys.clear();previous=0;},{signal});
    for(const btn of document.querySelectorAll<HTMLElement>('[data-key]')){
      btn.addEventListener('pointerdown',e=>{btn.setPointerCapture(e.pointerId);keys.add(btn.dataset.key!);},{signal});
      btn.addEventListener('lostpointercapture',()=>keys.delete(btn.dataset.key!),{signal});
    }
    const observer=new ResizeObserver(()=>{if(paused)update(0);});
    observer.observe(scene);
    function tick(now:number) {
      if(!paused) update(previous ? Math.min(.065,(now-previous)/1000) : 0);
      else if (steps>0) {update(1/24);steps--;}
      previous=now;
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    ctx.onDispose(()=>{ cancelAnimationFrame(frame); observer.disconnect(); controller.abort(); });
  },
});
void host.start().catch(error=>{element('error').textContent=`无法启动实时像素世界。请检查 WebGL 2 支持。${error.message}`;});
window.addEventListener('pagehide',e=>{if(!e.persisted)void host.dispose();});
