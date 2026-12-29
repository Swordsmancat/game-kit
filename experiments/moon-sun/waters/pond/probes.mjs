import { Box3, Matrix4, Ray, Vector3 } from 'three';
import { fps } from './scene';

function check(ok,what,detail) {
  if(!ok)throw new Error(`${what} ${JSON.stringify(detail)}`);
}
function changed(a,b) {
  let n=0;
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])n++;
  return n;
}
const water=v=>(v>>>24)===Math.round(.13*255);
const stone=v=>(v>>>24)===Math.round(.81*255);

// Read the normal material pass before deferred lighting. Alpha marks ink,
// so water remains distinguishable even under leaves, rain or a bright halo.
export function examine(active) {
  const {world,draw,free,ranger,materials,lamps,glass,terrain}=active;
  const {scene,canvas}=world, gl=canvas.getContext('webgl2');
  const {surface,uniforms}=materials, solar=surface.material.uniforms.solarPass;
  const before=scene.onBeforeRender, after=scene.onAfterRender;
  const shot={frame:72,weather:'night',zoom:1,turn:0,lamps:true,reflections:true,wet:true};
  const stills={};
  let base,cam,w,h,adjust,crown;
  function read(width=canvas.width,height=canvas.height) {
    const data=new Uint8Array(width*height*4);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data);
    return new Uint32Array(data.buffer);
  }
  scene.onBeforeRender=()=>{if(!solar.value && adjust)adjust();};
  scene.onAfterRender=(renderer,_scene,camera)=>{
    if(solar.value)return;
    const target=renderer.getRenderTarget();
    w=target.width;h=target.height;cam=camera;
    base=read(w,h);
  };
  function snap(options={},modify,save,offset=0) {
    adjust=modify;
    draw({...shot,...options},offset);
    adjust=null;
    if(save)stills[save]=canvas.toDataURL();
    return {base,rgb:read()};
  }
  const direction=new Vector3(), origin=new Vector3();
  function ground(i) {
    origin.set(((i%w)+.5)*2/w-1,(Math.floor(i/w)+.5)*2/h-1,-1).unproject(cam);
    cam.getWorldDirection(direction);
    return origin.addScaledVector(direction,(surface.position.y-origin.y)/direction.y);
  }
  // The stone is recovered from the actual instanced masonry, not the shader
  // uniforms. Check the reflected path independently with Three's slab test.
  const matrix=new Matrix4(), size=new Vector3(), stoneBounds=new Box3();
  scene.traverse(m=>{
    if(m.geometry?.hasAttribute('crownMask'))crown=m;
    if(!m.isInstancedMesh || m.geometry.type!=='BoxGeometry')return;
    m.geometry.computeBoundingBox();
    for(let i=0;i<m.count;i++) {
      m.getMatrixAt(i,matrix);
      const b=m.geometry.boundingBox.clone().applyMatrix4(matrix);
      b.getSize(size);
      if(Math.abs(size.y-1.61)<.001 && Math.abs(size.x-.48)<.001)stoneBounds.copy(b);
    }
  });
  const ray=new Ray(), hit=new Vector3(), source=new Vector3();
  function trace(index,turn,low=false,frame=72) {
    const angle={frame,turn,low,wet:false};
    const solo=()=>uniforms.sources.value.forEach((v,j)=>{if(j!==index)v.w=0;});
    const none=snap(angle,()=>uniforms.sources.value.forEach(v=>{v.w=0;}));
    const open=snap(angle,()=>{solo();uniforms.blockRays.value=false;});
    uniforms.blockRays.value=true;
    const lit=snap(angle,solo);
    const lamp=lamps[index]??ranger.lantern;
    source.set(lamp.x,lamp.y,lamp.z);
    const y=surface.position.y;
    cam.getWorldDirection(direction);
    const d=(lamp.y-y)/direction.y, target=[lamp.x+direction.x*d,lamp.z+direction.z*d];
    let energy=0,x=0,z=0,visible=0,outside=0,blocked=0,masked=0,leaks=0;
    for(let i=0;i<lit.base.length;i++) {
      if(none.base[i]===open.base[i])continue;
      if(!water(open.base[i])){outside++;continue;}
      const p=ground(i), seen=lit.base[i]!==none.base[i];
      ray.origin.copy(p);ray.direction.subVectors(source,p).normalize();
      if(ray.intersectBox(stoneBounds,hit) && hit.distanceToSquared(p)<source.distanceToSquared(p)) {
        masked++;
        if(seen)leaks++;
      }
      if(!seen){blocked++;continue;}
      visible++;
      const red=(lit.base[i]&255)-(none.base[i]&255);
      energy+=red;x+=p.x*red;z+=p.z*red;
    }
    return {index,turn,frame,y,source:source.toArray(),target,visible,outside,blocked,masked,leaks,
      redCenter:energy?[x/energy,z/energy]:null,redError:energy?Math.hypot(x/energy-target[0],z/energy-target[1]):null};
  }
  function orbit() {
    // A half turn reverses both axes. Align the nonzero waterline with the
    // orthographic texel lattice, then compare only visible, coincident points.
    snap();
    const dy=2*Math.abs(surface.position.y)*world.view.pixelsPerMetre*Math.cos(world.view.elevation);
    const fixed={weather:'sun',reflections:false,zoom:Math.round(dy)/dy};
    const a=snap(fixed), projection=cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse);
    const b=snap({...fixed,turn:Math.PI});
    let paired=0,different=0,large=0;
    for(let i=0;i<b.base.length;i++) {
      if(!water(b.base[i]))continue;
      const p=ground(i).applyMatrix4(projection), x=(p.x+1)*w/2-.5, y=(p.y+1)*h/2-.5;
      if(x<-.01||x>w-.99||y<-.01||y>h-.99||Math.abs(x-Math.round(x))+Math.abs(y-Math.round(y))>.01)continue;
      const j=Math.round(x)+Math.round(y)*w;
      if(!water(a.base[j]))continue;
      paired++;
      if(a.base[j]!==b.base[i])different++;
      for(const bit of [0,8,16])if(Math.abs((a.base[j]>>bit&255)-(b.base[i]>>bit&255))>3){large++;break;}
    }
    return {paired,different,large};
  }
  function motion(weather) {
    const fixed={weather,reflections:false}, a=snap(fixed), b=snap(fixed,null,null,.5);
    let shared=0,moving=0,formerDeck=0,formerWake=0;
    for(let i=0;i<a.base.length;i++) {
      if(!water(a.base[i])||!water(b.base[i]))continue;
      shared++;
      if(a.base[i]===b.base[i])continue;
      moving++;
      const p=ground(i);
      if(Math.abs(p.z)<1.46)formerDeck++;
      if(p.x>2.6 && p.x<4.2 && p.z>2)formerWake++;
    }
    return {weather,shared,moving,formerDeck,formerWake};
  }
  const pose=()=>JSON.stringify([world.view,ranger.root.position,ranger.lantern,
    ranger.root.children.filter(m=>m.isSkinnedMesh).map(m=>m.skeleton.boneMatrices)]);
  try {
    const normal=snap({},null,'normal'), fixed=pose();
    const low=snap({low:true},null,'low');
    const level={low:surface.position.y,changed:changed(normal.rgb,low.rgb),poseHeld:fixed===pose()};
    const reset=snap({low:false},null,'restored');
    Object.assign(level,{normal:surface.position.y,restore:changed(normal.rgb,reset.rgb),materialRestore:changed(normal.base,reset.base)});
    check(level.low===-.78 && level.normal===-.32 && level.changed && level.poseHeld && !level.restore && !level.materialRestore,'Waterline',level);
    const out=snap({lamps:false},null,'lamps-off');
    const lampOff={changed:changed(normal.rgb,out.rgb),fixed:lamps.length,remaining:world.lighting.lights.length,
      handHeld:world.lighting.lights[0]===ranger.lantern && pose()===fixed,
      reflectedFixed:uniforms.sources.value.filter((s,i)=>i<lamps.length && s.w>0).length,glassEmission:glass.uniforms.glow.value};
    check(lampOff.changed && lampOff.remaining===1 && lampOff.handHeld && !lampOff.reflectedFixed && !lampOff.glassEmission,'Lamp isolation',lampOff);
    const matte=snap({reflections:false},null,'reflections-off');
    const reflection={changed:changed(normal.rgb,matte.rgb),water:0,stone:0,outside:0};
    for(let i=0;i<normal.base.length;i++)if(normal.base[i]!==matte.base[i]) {
      if(water(normal.base[i]))reflection.water++;
      else if(stone(normal.base[i]))reflection.stone++;
      else reflection.outside++;
    }
    check(reflection.water && !reflection.outside,'Reflection coverage',reflection);
    const wet=['sun','rain','after','night'].map(weather=>{
      const slick=snap({weather}), dry=snap({weather,wet:false},null,weather==='after'?'dry':null);
      let exposed=0,outside=0;
      for(let i=0;i<dry.base.length;i++)if(dry.base[i]!==slick.base[i]) {
        if(stone(dry.base[i]))exposed++;else outside++;
      }
      return {weather,exposed,outside,display:changed(slick.rgb,dry.rgb)};
    });
    check(wet.every(m=>!m.outside && (m.weather==='sun'?!m.display && !m.exposed:m.display && m.exposed)),'Wet stone',wet);
    const shower=snap({weather:'rain'}), dry=snap({weather:'rain'},()=>{uniforms.rain.value=0;},'no-rings');
    const ripples={water:0,other:0,formerDeck:0,inside:0,outside:0};
    for(let i=0;i<shower.base.length;i++) {
      const diff=shower.base[i]!==dry.base[i];
      if(!water(shower.base[i])){if(diff)ripples.other++;continue;}
      const p=ground(i), covered=Math.abs(p.z)<1.46;
      if(covered)ripples.formerDeck++;
      if(diff) {
        ripples.water++;
        if(covered)ripples.inside++;else ripples.outside++;
      }
    }
    check(ripples.inside && ripples.outside && !ripples.other,'Open rainfall',ripples);
    const waterMotion=['sun','rain','after','night'].map(motion);
    // Remove the two sources of directional variation. Compare the former
    // bridge strip with adjacent deep water in the same sunlit material pass.
    const open=snap({weather:'sun',reflections:false});
    const strips=[{samples:0,green:0},{samples:0,green:0}];
    for(let i=0;i<open.base.length;i++) {
      if(!water(open.base[i]))continue;
      const p=ground(i);
      if(p.x<6.85 || p.x>8.4 || p.z<.94 || p.z>3.68)continue;
      const strip=strips[p.z<1.55?0:1];
      if(p.z>=1.55 && p.z<2.34)continue;
      strip.samples++;strip.green+=open.base[i]>>8&255;
    }
    for(const strip of strips)strip.green/=strip.samples;
    const noSpan={formerlyCovered:strips[0],open:strips[1],ratio:strips[0].green/strips[1].green};
    check(noSpan.ratio>.8 && noSpan.ratio<1.3 && strips.every(s=>s.samples>100),'Deck shadow',noSpan);
    const worldLock=orbit();
    const attack=snap({frame:98}), stroke=pose(), held=snap({frame:98},null,'held',.5);
    let movingWater=0;
    for(let i=0;i<attack.base.length;i++)if(water(attack.base[i]) && water(held.base[i]) && attack.base[i]!==held.base[i])movingWater++;
    const watch={frame:98,elapsed:.5,movingWater,poseHeld:stroke===pose(),rewind:changed(attack.rgb,snap({frame:98}).rgb)};
    const tall=lamps.findIndex(l=>l.y===1.91);
    const angles=[-.47,-.26,0,.36].map(turn=>trace(tall,turn));
    const lowered=trace(tall,0,true), hand=[trace(lamps.length,0),trace(lamps.length,0,false,91)];
    const blocked=trace(tall,.94);
    const visible=crown.visible;
    let canopy;
    try {
      snap({turn:.36},null,'canopy');
      crown.visible=false;
      const bare=trace(tall,.36);
      canopy={visible:angles[3].visible,withoutTrees:bare.visible,hidden:bare.visible-angles[3].visible};
    } finally {crown.visible=visible;}
    check(canopy.hidden>0,'Tree depth',canopy);
    const entry=snap();
    const input={...shot,x:0,z:1,dt:0,strike:false};
    const actor=ranger.root, start=actor.position.clone();
    free(input);
    const pause=changed(entry.rgb,read()), yaw=world.view.yaw;
    free({...input,turn:.4});
    const turn=world.view.yaw-yaw;
    free({...input,strike:true});
    const tip=new Vector3(), beforeTip=new Vector3();
    ranger.getBladeTip(beforeTip);
    for(let i=0;i<6;i++)free({...input,dt:1/fps});
    ranger.getBladeTip(tip);
    const slash=read(), frozen=actor.position.distanceTo(start);
    free(input);
    const hold=changed(slash,read());
    for(let i=0;i<14;i++)free({...input,turn:-yaw,dt:.075});
    const edge=actor.position.clone();
    for(let i=0;i<5;i++)free({...input,turn:-yaw,dt:.075});
    const stopped=actor.position.distanceTo(edge);
    for(let i=0;i<7;i++)free({...input,turn:-yaw,dt:.075,z:-1});
    const controls={pause,turn,frozen,hold,sweep:tip.distanceTo(beforeTip),stopped,edge:edge.toArray(),
      waterAhead:terrain.heightAt(edge.x,edge.z+.24)<surface.position.y,strides:actor.position.distanceTo(edge),restore:changed(normal.rgb,snap().rgb)};
    check(waterMotion.every(m=>m.moving && m.formerDeck && m.formerWake),'Water motion',waterMotion);
    check(worldLock.paired>100 && worldLock.large<.01*worldLock.paired,'World space drift',worldLock);
    check(watch.poseHeld && watch.movingWater && !watch.rewind,'Held swing',watch);
    // In the fourth view the foreground crown cuts through the centre of the
    // glint. Keep that readback, but measure position only on open water.
    const advance=Math.hypot(lowered.redCenter[0]-angles[2].redCenter[0],lowered.redCenter[1]-angles[2].redCenter[1]);
    check([...angles.slice(0,3),lowered,...hand].every(m=>m.visible && !m.outside && m.redError!==null && m.redError<.5)
      && angles[3].visible && !angles[3].leaks && !angles[3].outside && Math.abs(advance-.46/Math.tan(.85))<.11,'Mirror points',{angles,lowered,hand,advance});
    check(blocked.masked && !blocked.leaks && blocked.visible,'Stone shadow',blocked);
    check(!pause && !hold && !frozen && !stopped && controls.waterAhead && controls.strides>1 && controls.sweep>.8 && turn>.39 && !controls.restore,'Free walk',controls);
    return {level,lampOff,reflection,wet,ripples,waterMotion,noSpan,worldLock,watch,angles,lowered,advance,hand,blocked,canopy,controls,stills};
  } finally {
    scene.onBeforeRender=before;
    scene.onAfterRender=after;
    uniforms.blockRays.value=true;
  }
}
