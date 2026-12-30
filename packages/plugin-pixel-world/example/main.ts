import { createGameHost } from '@game-kit/core';
import { createPixelWorldPlugin, PIXEL_WORLD_SERVICE } from '@game-kit/plugin-pixel-world';
import { Raycaster } from 'three';
import { createGrove, groveView, groveWorldOptions } from './grove';
import { createPassage, passageCues, passageFps, passageFrames } from './passage';
import { ember, previewScene, updateDaylight } from './previewLook';
import { SWING_SECONDS } from './ranger';
import { bindResolution } from './resolution';

const host = createGameHost({ appId: 'sundial-grove' });
const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const scene = element('scene');
const url = new URL(location.href);
host.use(createPixelWorldPlugin(groveWorldOptions(scene, previewScene === 'classic' ? 'classic' : 'woodland', 1, ember ? 'ember' : undefined)));
host.use({
  id: 'sundial-grove', requires: [PIXEL_WORLD_SERVICE],
  setup(ctx) {
    const world = ctx.require(PIXEL_WORLD_SERVICE);
    const {view, lighting, canvas} = world;
    const passage = previewScene === 'passage' ? createPassage(world) : undefined;
    const grove = passage ?? createGrove(world);
    const {terrain, ranger, sculpt} = grove;
    const raycaster = new Raycaster();
    const keys = new Set<string>();
    const controller = new AbortController(), signal = controller.signal;
    const brush = element<HTMLSelectElement>('brush'), sun = element<HTMLInputElement>('sun');
    if (ember) sun.value = String(100 * lighting.daylight);
    let time=0, attack=-1, paused=false, frame=0, previous=0, steps=0;
    const density = bindResolution(world, signal, () => { previous=0; update(0); });
    let drag: {x:number,y:number} | undefined;
    const cue = element<HTMLSelectElement>('cue');
    let staged = false, routeClock = 0, routeFrame = 46, moving = false, age = -1;
    const enabled = (id:string) => element(id).getAttribute('aria-pressed')==='true';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    function releaseCamera() {
      if (staged && enabled('directed')) passage!.camera.release();
    }
    function seek(f:number, reset=false) {
      const pose=passage!.stage(f,enabled('directed'),reset);
      routeFrame=f;
      time=pose.time; age=pose.attack; moving=pose.moving;
      cue.value=passageCues.some(c=>c.frame===f) ? String(f) : '';
    }
    function jump(f:number, play=false) {
      keys.clear(); drag=undefined; steps=0;
      staged=true; routeClock=f;
      seek(f,true);
      if (world.woodland?.style==='ember' && reduced.matches && !enabled('directed')) passage!.camera.release();
      element('free').setAttribute('aria-pressed','false');
      pause(!play);
    }
    function takeOver() {
      if (!staged) return;
      releaseCamera();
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
        if (passage?.camera.manual) passage.camera.follow();
        else {
          const ease=1-Math.exp(-7*dt);
          view.x+=(p.x-(passage ? 0 : .42)-view.x)*ease;
          view.z+=(p.z-(passage ? .56 : 2.15)-view.z)*ease;
          view.y+=(groveView.y+p.y-view.y)*ease;
        }
      }
      ranger.update(time,moving,age>=SWING_SECONDS ? null : age);
      const level=Number(sun.value)/100;
      updateDaylight(world,level,enabled('rays'));
      lighting.wind=enabled('wind')?1:0;
      grove.draw(time, enabled('lights'));
      element('status').textContent=`${staged ? `F${routeFrame}  ·  ` : ''}${Math.round(view.pixelsPerMetre*density())} px/m  ·  ${Math.round(level*100)}%${paused ? `  ·  ${time.toFixed(2)} s` : ''}`;
    }
    function pause(state:boolean) {
      paused=state; previous=0;
      if (!paused) steps=0;
      element('pause').textContent=paused?'继续':'暂停';
    }
    function slash() { takeOver(); attack=time; }
    const click = (id:string, fn:()=>void) => element(id).addEventListener('click',()=>{fn();if(paused)update(0);},{signal});
    click('home',home);
    click('swing',slash);
    click('pause',()=>{
      if (staged && paused && routeFrame===passageFrames-1) {
        if (passage!.camera.manual) takeOver();
        else jump(0,true);
      } else pause(!paused);
    });
    click('step',()=>{pause(true);steps++;});
    click('undo',()=>sculpt());
    for (const id of ['rays','wind','lights']) click(id,()=>element(id).setAttribute('aria-pressed',String(!enabled(id))));
    sun.addEventListener('input',()=>{if(paused) update(0);},{signal});
    if (passage) {
      element('passage').hidden=false;
      const shot=url.searchParams.get('shot');
      const directed=shot==='directed' || (shot!=='original' && ember && !reduced.matches);
      element('directed').setAttribute('aria-pressed',String(directed));
      reduced.addEventListener('change',event=>{
        if (!event.matches) return;
        if (staged && (world.woodland?.style==='ember' || enabled('directed'))) passage.camera.release();
        element('directed').setAttribute('aria-pressed','false');
      },{signal});
      click('directed',()=>{
        element('directed').setAttribute('aria-pressed',String(!enabled('directed')));
        if (staged) seek(routeFrame,true);
      });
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
      click('ember',()=>{
        const next=!enabled('ember');
        woodland.setStyle(next ? 'ember' : undefined);
        element('ember').ariaPressed=String(next);
      });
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
      drag={x:e.clientX,y:e.clientY};
    },{signal});
    canvas.addEventListener('pointermove',e=>{
      if (!drag || (drag.x===e.clientX && drag.y===e.clientY)) return;
      // Apply deltas to the displayed frame even if playback advanced after pointerdown.
      releaseCamera();
      view.yaw-=(e.clientX-drag.x)*.007;
      view.elevation=Math.min(1.15,Math.max(.39,view.elevation+(e.clientY-drag.y)*.004));
      drag.x=e.clientX; drag.y=e.clientY;
      if(paused)update(0);
    },{signal});
    canvas.addEventListener('lostpointercapture',()=>{drag=undefined;},{signal});
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();
      if (!e.deltaY) return;
      releaseCamera();
      view.pixelsPerMetre=Math.max(16,Math.min(38,view.pixelsPerMetre-2*Math.sign(e.deltaY)));
      if(paused)update(0);
    },{passive:false, signal});
    window.addEventListener('keydown',e=>{
      if (e.ctrlKey||e.metaKey||e.altKey) return;
      if(e.code==='Space' && !(e.target instanceof HTMLSelectElement)) {
        e.preventDefault(); if(!e.repeat){slash();if(paused)update(0);}
      } else {
        if (staged && /^Key[WASD]$/.test(e.code)) takeOver();
        keys.add(e.code);
        if (e.code==='KeyQ' || e.code==='KeyE') {
          releaseCamera();
          if (paused && passage?.camera.manual) {
            view.yaw+=axis('KeyE','KeyQ')*1.25/passageFps;
            update(0);
          }
        }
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
      else if (steps>0) {update(1/passageFps);steps--;}
      previous=now;
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    ctx.onDispose(()=>{ cancelAnimationFrame(frame); observer.disconnect(); controller.abort(); });
  },
});
void host.start().catch(error=>{element('error').textContent=`无法启动实时像素世界。请检查 WebGL 2 支持。${error.message}`;});
window.addEventListener('pagehide',e=>{if(!e.persisted)void host.dispose();});
