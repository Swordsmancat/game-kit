import { createGameHost } from '@game-kit/core';
import { createPixelWorldPlugin, PIXEL_WORLD_SERVICE } from '@game-kit/plugin-pixel-world';
import { Raycaster } from 'three';
import { createGrove, groveView, groveWorldOptions } from './grove';
import { createPassage, passageCues, passageFps, passageFrames } from './passage';
import { SWING_SECONDS } from './ranger';

const host = createGameHost({ appId: 'sundial-grove' });
const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const scene = element('scene');
const url = new URL(location.href);
const selected = url.searchParams.get('style');
const style = selected === 'woodland' || selected === 'passage' ? selected : 'classic';
host.use(createPixelWorldPlugin(groveWorldOptions(scene, style === 'passage' ? 'woodland' : style)));
host.use({
  id: 'sundial-grove', requires: [PIXEL_WORLD_SERVICE],
  setup(ctx) {
    const world = ctx.require(PIXEL_WORLD_SERVICE);
    const {view, lighting, canvas} = world;
    const passage = style === 'passage' ? createPassage(world) : undefined;
    const grove = passage ?? createGrove(world);
    const {terrain, ranger, sculpt} = grove;
    const raycaster = new Raycaster();
    const keys = new Set<string>();
    const controller = new AbortController(), signal = controller.signal;
    const brush = element<HTMLSelectElement>('brush'), sun = element<HTMLInputElement>('sun');
    let time=0, attack=-1, paused=false, frame=0, previous=0, steps=0;
    let drag: {x:number,y:number,yaw:number,elevation:number} | undefined;
    const cue = element<HTMLSelectElement>('cue');
    let staged = false, routeClock = 0, routeFrame = 46, moving = false, age = -1;
    let shotYaw=0, shotPitch=0, shotPpm=0;
    function seek(f:number, reset=false) {
      // Preserve a manual turn, tilt or zoom during playback, but reset on a cue jump.
      const turn=reset ? 0 : view.yaw-shotYaw;
      const tilt=reset ? 0 : view.elevation-shotPitch;
      const zoom=reset ? 0 : view.pixelsPerMetre-shotPpm;
      const pose=passage!.stage(f);
      shotYaw=view.yaw; shotPitch=view.elevation; shotPpm=view.pixelsPerMetre;
      view.yaw+=turn;
      view.elevation=Math.max(.39,Math.min(1.15,shotPitch+tilt));
      view.pixelsPerMetre=Math.max(16,Math.min(38,shotPpm+zoom));
      routeFrame=f;
      time=pose.time; age=pose.attack; moving=pose.moving;
      cue.value=passageCues.some(c=>c.frame===f) ? String(f) : '';
    }
    function jump(f:number, play=false) {
      keys.clear();
      staged=true; routeClock=f;
      seek(f,true);
      element('free').setAttribute('aria-pressed','false');
      pause(!play);
    }
    function takeOver() {
      if (!staged) return;
      staged=false;
      attack=age>=0 && age<SWING_SECONDS ? time-age : -1;
      element('free').setAttribute('aria-pressed','true');
      pause(false);
    }
    function home() {
      if (passage) return jump(46);
      grove.home();
      attack=-1;
      keys.clear();
    }
    const enabled = (id:string) => element(id).getAttribute('aria-pressed')==='true';
    const axis = (positive:string,negative:string) => Number(keys.has(positive))-Number(keys.has(negative));
    function update(dt:number) {
      const p=ranger.root.position;
      view.yaw+=axis('KeyE','KeyQ')*dt*1.25;
      if (staged) {
        routeClock+=dt*passageFps;
        const f=Math.min(passageFrames-1,Math.floor(routeClock));
        if (f!==routeFrame) seek(f);
        if (f===passageFrames-1 && !paused) pause(true);
        const y=terrain.heightAt(p.x,p.z)!;
        view.y+=y-p.y;
        p.y=y;
      } else {
        time+=dt;
        age=time-attack;
        const dx=axis('KeyD','KeyA'), dz=axis('KeyS','KeyW');
        moving = (dx!==0 || dz!==0) && (!passage || age>=SWING_SECONDS);
        if (moving) {
          const heading=Math.atan2(dx,dz)+view.yaw;
          const nx=p.x+Math.sin(heading)*dt*3.3, nz=p.z+Math.cos(heading)*dt*3.3;
          if (passage) {
            if (passage.walkable(nx,p.z,p.y)) p.x=nx;
            if (passage.walkable(p.x,nz,p.y)) p.z=nz;
          } else if (Math.abs(nx)<8 && Math.abs(nz)<8 && (terrain.heightAt(nx,nz)??-2)>=0) {
            p.x=nx; p.z=nz;
          }
          ranger.root.rotation.y=heading;
        }
        p.y=terrain.heightAt(p.x,p.z)!;
        const ease=1-Math.exp(-7*dt);
        view.x+=(p.x-(passage ? 0 : .42)-view.x)*ease;
        view.z+=(p.z-(passage ? .56 : 2.15)-view.z)*ease;
        view.y+=(groveView.y+p.y-view.y)*ease;
      }
      ranger.update(time,moving,age>=SWING_SECONDS ? null : age);
      const level=Number(sun.value)/100;
      lighting.daylight=level;
      lighting.sun.set(-.89, .37+level*.8, .53-level*.98);
      lighting.rays=enabled('rays')?.30:0;
      lighting.wind=enabled('wind')?1:0;
      grove.draw(time, enabled('lights'));
      element('status').textContent=`${staged ? `F${routeFrame}  ·  ` : ''}${Math.round(view.pixelsPerMetre)} px/m  ·  ${Math.round(level*100)}%${paused ? `  ·  ${time.toFixed(2)} s` : ''}`;
    }
    function pause(state:boolean) {
      paused=state; previous=0;
      element('pause').textContent=paused?'继续':'暂停';
    }
    function slash() { takeOver(); attack=time; }
    const click = (id:string, fn:()=>void) => element(id).addEventListener('click',()=>{fn();if(paused)update(0);},{signal});
    click('home',home);
    click('swing',slash);
    click('pause',()=>{
      if (staged && paused && routeFrame===passageFrames-1) jump(0,true);
      else pause(!paused);
    });
    click('step',()=>{pause(true);steps++;});
    click('undo',()=>sculpt());
    for (const id of ['rays','wind','lights']) click(id,()=>element(id).setAttribute('aria-pressed',String(!enabled(id))));
    sun.addEventListener('input',()=>{if(paused) update(0);},{signal});
    const selector = element<HTMLSelectElement>('style');
    selector.value = style;
    selector.addEventListener('change', () => {
      if (selector.value !== 'classic') url.searchParams.set('style',selector.value);
      else url.searchParams.delete('style');
      location.assign(url.href);
    }, {signal});
    if (passage) {
      element('passage').hidden=false;
      const label=new Option('定帧镜头','');
      label.disabled=true;
      cue.add(label);
      for (const {frame:f,name} of passageCues) cue.add(new Option(`F${f} · ${name}`,String(f)));
      cue.addEventListener('change',()=>{jump(Number(cue.value));update(0);},{signal});
      click('replay',()=>jump(0,true));
      click('free',()=>staged ? takeOver() : jump(routeFrame));
      const apply=()=>passage.setEffects({crownCutout:enabled('cutout'),wideRing:enabled('wideRing')});
      for (const id of ['cutout','wideRing']) click(id,()=>{
        element(id).setAttribute('aria-pressed',String(!enabled(id)));
        apply();
      });
      apply();
      jump(46);
      update(0);
    }
    const { woodland } = world;
    if (woodland) {
      element('reflection').hidden = false;
      const slider = element<HTMLInputElement>('brass');
      slider.value = String(100 * woodland.brassHighlight);
      slider.addEventListener('input', () => {
        woodland.setBrassHighlight(Number(slider.value) / 100);
        if (paused) update(0);
      }, {signal});
    }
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
      } else {
        if (staged && /^Key[WASD]$/.test(e.code)) takeOver();
        keys.add(e.code);
      }
    },{signal});
    window.addEventListener('keyup',e=>keys.delete(e.code),{signal});
    window.addEventListener('blur',()=>{keys.clear();previous=0;},{signal});
    for(const btn of document.querySelectorAll<HTMLElement>('[data-key]')){
      btn.addEventListener('pointerdown',e=>{btn.setPointerCapture(e.pointerId);takeOver();keys.add(btn.dataset.key!);},{signal});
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
