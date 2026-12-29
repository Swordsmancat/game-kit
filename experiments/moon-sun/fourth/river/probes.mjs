import { Matrix4, Ray, Vector3 } from 'three';
import {eaves, pier} from './bridge';

function check(ok,message) {
  if (!ok) throw new Error(message);
}
function changed(a,b) {
  let n=0;
  for(let i=0;i<a.length;i++) if(a[i]!==b[i]) n++;
  return n;
}

// Read the actual pre-light buffer as well as the delivered display. The fourth
// channel stores the material's ink weight. Neither pass draws diagnostic colour.
export function examine(active) {
  const {world,draw,free,ranger,materials,lamps}=active;
  const {scene,canvas}=world, gl=canvas.getContext('webgl2');
  const {surface,uniforms}=materials;
  const view={weather:'night',frame:72,turn:0,zoom:1,lamps:true,reflections:true,wet:true};
  const solar=surface.material.uniforms.solarPass;
  const savedBefore=scene.onBeforeRender, savedAfter=scene.onAfterRender;
  let base, plate, cam, adjust;
  const stills={};
  function read(width,height) {
    const data=new Uint8Array(width*height*4);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data);
    return new Uint32Array(data.buffer);
  }
  scene.onBeforeRender=()=>{if(!solar.value && adjust) adjust();};
  scene.onAfterRender=(renderer,_s,camera)=>{
    if(solar.value) return;
    const {width:w,height:h}=renderer.getRenderTarget();
    base=read(w,h);
    cam=camera;
    plate={w,h};
  };
  function snap(shot={},modify,save) {
    adjust=modify;
    draw({...view,...shot});
    adjust=null;
    if(save) stills[save]=canvas.toDataURL();
    return {base,rgb:read(canvas.width,canvas.height)};
  }
  const origin=new Vector3(),direction=new Vector3();
  function ground(i,y=0) {
    const {w,h}=plate;
    origin.set(((i%w)+.5)*2/w-1,(Math.floor(i/w)+.5)*2/h-1,-1).unproject(cam);
    cam.getWorldDirection(direction);
    return origin.addScaledVector(direction,(y-origin.y)/direction.y);
  }
  function onlyLight(index) {
    uniforms.sources.value.forEach((lamp,i)=>{if(i!==index)lamp.w=0;});
  }
  const isWater=v=>(v>>>24)===Math.round(.13*255);
  const isSlab=v=>(v>>>24)===Math.round(.71*255);
  const edge=new Vector3(), ray=new Ray(), lampPoint=new Vector3();
  // Recover both solid volumes from the actual instanced pier meshes, not a
  // shader hit counter. The segment/box test below is Three's CPU implementation.
  const piers=[];
  const matrix=new Matrix4();
  scene.traverse(m=>{
    if (!m.isInstancedMesh || m.geometry.type!=='BoxGeometry') return;
    m.geometry.computeBoundingBox();
    for(let j=0;j<m.count;j++) {
      m.getMatrixAt(j,matrix);
      const box=m.geometry.boundingBox.clone().applyMatrix4(matrix);
      const v=box.getSize(edge);
      if (Math.abs(v.x-pier.width)<.001 && Math.abs(v.z-pier.length)<.001) piers.push(box);
    }
  });
  check(piers.length===2,'Missing paired bridge abutments');
  function hitsPier(p,lamp) {
    lampPoint.set(lamp.x,lamp.y,lamp.z);
    ray.origin.copy(p);ray.direction.subVectors(lampPoint,p).normalize();
    for(const box of piers) {
      if(ray.intersectBox(box,edge) && edge.distanceToSquared(p)<lampPoint.distanceToSquared(p)) return true;
    }
    return false;
  }
  function trace(index,turn,frame=72) {
    const shot={frame,turn,wet:false};
    const none=snap(shot,()=>onlyLight(-1));
    const open=snap(shot,()=>{onlyLight(index);uniforms.blockRays.value=false;});
    uniforms.blockRays.value=true;
    const solid=snap(shot,()=>onlyLight(index));
    let masked=0,leaks=0,visible=0,blocked=0,x=0,z=0,offWater=0;
    const bulb=lamps[index];
    // Intersect the reflected-eye ray with y=0 without using shader samples.
    cam.getWorldDirection(direction);
    const target=[bulb.x+bulb.y*direction.x/direction.y,bulb.z+bulb.y*direction.z/direction.y];
    let energy=0,wx=0,wz=0;
    for(let i=0;i<open.base.length;i++) {
      if(open.base[i]===none.base[i]) continue;
      if(!isWater(open.base[i])) {offWater++;continue;}
      const p=ground(i);
      const seen=solid.base[i]!==none.base[i];
      if(seen) {
        visible++; x+=p.x;z+=p.z;
        const red=(solid.base[i]&255)-(none.base[i]&255);
        energy+=red;wx+=red*p.x;wz+=red*p.z;
      } else blocked++;
      if(hitsPier(p,lamps[index])) {masked++; if(seen)leaks++;}
    }
    return {index,frame,turn,source:[lamps[index].x,lamps[index].y,lamps[index].z],masked,leaks,blocked,visible,offWater,
      centroid:visible?[x/visible,z/visible]:null,target,redCenter:energy?[wx/energy,wz/energy]:null,
      redError:energy?Math.hypot(wx/energy-target[0],wz/energy-target[1]):null};
  }
  function invariants(weather) {
    const original=snap({weather,first:true}), current=snap({weather});
    let water=0,outside=0;
    for(let i=0;i<current.base.length;i++) if(original.base[i]!==current.base[i]) {
      if(isWater(current.base[i]) && isWater(original.base[i])) water++; else outside++;
    }
    check(water>0 && outside===0,`Water revision affected ${outside} other samples in ${weather}`);
    // Keep the pose, view and lights fixed, advance only the environment clock.
    const bare=snap({weather,reflections:false});
    world.render(view.frame/24+.5);
    let moving=0,edge=0,wake=0,open=0;
    for(let i=0;i<base.length;i++) {
      if(!isWater(bare.base[i])||!isWater(base[i]))continue;
      const p=ground(i);
      if(bare.base[i]===base[i]) continue;
      moving++;
      if(Math.abs(p.x)>5.5) edge++;
      if(Math.abs(Math.abs(p.x)-pier.offset)<1.2 && p.z>pier.length/2 && p.z<5.8) wake++;
      if(Math.abs(p.x)<2 && p.z>2.5) open++;
    }
    check(edge && wake && open,`Missing current in ${weather}: ${edge} / ${wake} / ${open}`);
    return {weather,water,outside,moving,edge,wake,open};
  }
  function orbit() {
    // A half-turn reverses both axes of the snapped orthographic lattice.
    // Reproject common water texels and exclude samples hidden in either view.
    const shot={weather:'sun',reflections:false};
    const a=snap(shot), matrix=cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse);
    const b=snap({...shot,turn:Math.PI});
    const {w,h}=plate;
    let paired=0,changed=0,large=0;
    for(let i=0;i<b.base.length;i++) {
      if(!isWater(b.base[i]))continue;
      const p=ground(i).applyMatrix4(matrix);
      const x=(p.x+1)*w/2-.5,y=(p.y+1)*h/2-.5;
      if(x<-.01||x>w-.99||y<-.01||y>h-.99||Math.abs(x-Math.round(x))+Math.abs(y-Math.round(y))>.01)continue;
      const j=Math.round(x)+Math.round(y)*w;
      if(!isWater(a.base[j]))continue;
      paired++;
      if(a.base[j]!==b.base[i])changed++;
      for(const bit of [0,8,16]) if(Math.abs((a.base[j]>>bit&255)-(b.base[i]>>bit&255))>3) {large++;break;}
    }
    check(paired>100 && large/paired<.01,`World-space water drift: ${large}/${paired}`);
    return {paired,changed,large};
  }
  try {
    const first=snap();
    const handBefore=JSON.stringify(ranger.lantern);
    const out=snap({lamps:false},null,'lamps-off');
    const lampOff={changed:changed(first.rgb,out.rgb),fixed:lamps.length,
      remaining:world.lighting.lights.length,handHeld:world.lighting.lights[0]===ranger.lantern && JSON.stringify(ranger.lantern)===handBefore,
      reflectedFixed:uniforms.sources.value.filter((s,i)=>i<lamps.length && s.w>0).length,
      glassEmission:active.glass.uniforms.glow.value};
    check(lampOff.changed>0 && lampOff.remaining===1 && lampOff.handHeld && !lampOff.reflectedFixed && !lampOff.glassEmission,'Lamp isolation');
    const matte=snap({reflections:false},null,'reflections-off');
    const reflection={changed:changed(first.rgb,matte.rgb),water:0,stone:0,outside:0};
    for(let i=0;i<first.base.length;i++) if(first.base[i]!==matte.base[i]) {
      if(isWater(first.base[i])) reflection.water++;
      else if(isSlab(first.base[i])) reflection.stone++;
      else reflection.outside++;
    }
    check(reflection.water>0 && reflection.outside===0,'Water reflection coverage');
    const day=snap({weather:'sun'});
    const wet={sun:changed(day.rgb,snap({weather:'sun',wet:false}).rgb),exposed:0,dry:0,leaks:0,outside:0};
    const porch={weather:'after',frame:0};
    const slick=snap(porch),dry=snap({...porch,wet:false},null,'porch-dry');
    wet.display=changed(slick.rgb,dry.rgb);
    for(let i=0;i<dry.base.length;i++) {
      const differs=slick.base[i]!==dry.base[i];
      if(!isSlab(dry.base[i])) {if(differs)wet.outside++;continue;}
      const p=ground(i,.84);
      if(Math.abs(p.x-eaves.x)<eaves.z-.14 && Math.abs(p.z-eaves.y)<eaves.w-.14) {
        wet.dry++; if(differs)wet.leaks++;
      } else if(differs)wet.exposed++;
    }
    check(wet.dry>0 && wet.exposed>0 && wet.leaks+wet.outside+wet.sun===0,'Wet stone under cover '+JSON.stringify(wet));
    const keystone=lamps.findIndex(l=>l.x===0 && l.z>0);
    const angles=[-.39,0,.62].map(turn=>trace(keystone,turn));
    const distance=Math.hypot(angles[0].centroid[0]-angles[2].centroid[0],angles[0].centroid[1]-angles[2].centroid[1]);
    check(distance>1 && angles.every(a=>!a.offWater && a.visible>0),'No world-space movement');
    check(angles.every(a=>a.redError!==null && a.redError<.5),'Glint lost its mirror point: '+JSON.stringify(angles));
    const pierLamp=lamps.findIndex(l=>l.x<0 && l.z>0);
    const blocked=trace(pierLamp,.16);
    check(blocked.masked>0 && blocked.visible>0 && !blocked.leaks && !blocked.offWater,'Pier visibility '+JSON.stringify(blocked));
    const rear=trace(lamps.findIndex(l=>l.x===0 && l.z<0),.16);
    check(rear.blocked>0,'Back of bridge did not occlude reflected light');
    const shower=snap({weather:'rain'}), noRings=snap({weather:'rain'},()=>{uniforms.rain.value=0;});
    const ripples={water:0,other:0,covered:0,leaks:0};
    for(let i=0;i<shower.base.length;i++) {
      const diff=shower.base[i]!==noRings.base[i];
      if(!isWater(shower.base[i])) {if(diff)ripples.other++;continue;}
      if(diff)ripples.water++;
      if(Math.abs(ground(i).z)<1.46) {ripples.covered++; if(diff)ripples.leaks++;}
    }
    check(ripples.water && !ripples.other && !ripples.leaks,'Rain coverage');
    const waterMotion=['sun','rain','after','night'].map(invariants);
    const heldPose=()=>JSON.stringify([world.view,ranger.root.position,ranger.lantern,
      ranger.root.children.filter(m=>m.isSkinnedMesh).map(m=>Array.from(m.skeleton.boneMatrices))]);
    const attack={...view,frame:98};
    draw(attack);
    const pose=heldPose(), beforeFlow=base;
    draw(attack,.5);
    let movingWater=0;
    for(let i=0;i<base.length;i++) if(isWater(beforeFlow[i]) && isWater(base[i]) && beforeFlow[i]!==base[i])movingWater++;
    check(heldPose()===pose && movingWater>0,'Environment clock disturbed held swing or stopped water');
    draw(attack);
    const rewind=changed(beforeFlow,base);
    check(!rewind,'Fixed view did not restore');
    const watch={frame:98,elapsed:.5,movingWater,rewind};
    const worldLock=orbit();
    const actor=ranger.root, input={...view,x:1,z:0,dt:0,strike:false};
    const start=snap();
    free(input);
    const pause=changed(start.rgb,read(canvas.width,canvas.height));
    const old=actor.position.clone();
    free({...input,strike:true});
    for(let i=0;i<6;i++)free({...input,dt:1/24});
    const slash=read(canvas.width,canvas.height);
    const frozen=actor.position.distanceTo(old);
    free(input);
    const held=changed(slash,read(canvas.width,canvas.height));
    for(let i=0;i<23;i++)free({...input,dt:1/24});
    const strides=actor.position.distanceTo(old);
    check(!pause && !held && !frozen && strides>1,'Pause or strike input failed');
    const restore=changed(first.rgb,snap().rgb);
    check(restore===0,'Restore changed frame');
    return {lampOff,reflection,wet,angles,distance,blocked,rear,ripples,waterMotion,worldLock,watch,controls:{pause,held,frozen,strides,restore},stills};
  } finally {
    scene.onAfterRender=savedAfter;
    scene.onBeforeRender=savedBefore;
    uniforms.blockRays.value=true;
  }
}
