import {
  GLSL3, Mesh, OrthographicCamera, PlaneGeometry, Raycaster, ShaderMaterial,
  TorusGeometry, WebGLRenderTarget,
} from 'three';

function check(pass, message) {
  if (!pass) throw new Error(message);
}

function difference(a,b) {
  let count=0, left=a.width, top=a.height, right=-1, bottom=-1;
  for (let i=0;i<a.pixels.length;i++) {
    if (a.pixels[i]===b.pixels[i]) continue;
    count++;
    const x=i%a.width, y=a.height-1-Math.floor(i/a.width);
    left=Math.min(left,x); right=Math.max(right,x); top=Math.min(top,y); bottom=Math.max(bottom,y);
  }
  return {count, bounds:count ? [left,top,right+1,bottom+1] : null};
}

// Run after rendering, never during measurements. Read back the actual depth
// texture as bytes, without rerunning geometry or modifying the render path.
function solarProbe() {
  const material=new ShaderMaterial({glslVersion:GLSL3, uniforms:{caster:{value:null}},
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform highp sampler2D caster;
      out vec4 packedDepth;
      void main(){
        uint d=floatBitsToUint(texelFetch(caster,ivec2(gl_FragCoord.xy),0).r);
        packedDepth=vec4(uvec4(d,d>>8u,d>>16u,d>>24u)&255u)/255.;
      }`,
  });
  const quad=new Mesh(new PlaneGeometry(2,2),material);
  quad.frustumCulled=false;
  const camera=new OrthographicCamera();
  const out=new WebGLRenderTarget(1,1,{depthBuffer:false});
  function read(renderer,map) {
    const {width,height}=map;
    const bytes=new Uint8Array(width*height*4);
    out.setSize(width,height);
    material.uniforms.caster.value=map.depthTexture;
    renderer.setRenderTarget(out);
    renderer.render(quad,camera);
    renderer.readRenderTargetPixels(out,0,0,width,height,bytes);
    renderer.setRenderTarget(null);
    const pixels=new Uint32Array(bytes.buffer);
    check(pixels.some(v=>v!==pixels[0]), 'Empty solar readback');
    return {width,height,pixels};
  }
  return {read,dispose(){quad.geometry.dispose();material.dispose();out.dispose();}};
}

function components(a,b) {
  const changed=new Set();
  for (let i=0;i<a.pixels.length;i++) if (a.pixels[i]!==b.pixels[i]) changed.add(i);
  const {width:w}=a;
  const neighbours=[1,-1,w,-w,w+1,w-1,-w+1,-w-1];
  const sizes=[];
  while(changed.size) {
    const queue=[changed.values().next().value];
    changed.delete(queue[0]);
    for(let j=0;j<queue.length;j++) {
      for (const d of neighbours) if (changed.delete(queue[j]+d)) queue.push(queue[j]+d);
    }
    sizes.push(queue.length);
  }
  return sizes.sort((x,y)=>y-x);
}

export function examine(active,night) {
  const {world,ranger,draw,free}=active;
  const {canvas,scene}=world, gl=canvas.getContext('webgl2');
  const wood=[], rings=[], buildings=[];
  scene.traverse(m=>{
    if (m.geometry?.attributes.bough) wood.push(m);
    if (m.geometry?.type==='TorusGeometry') rings.push(m);
    if (m.isInstancedMesh && m.geometry.attributes.surfaceTag && m.geometry.type==='BoxGeometry') buildings.push(m);
  });
  const ring=rings.reduce((a,b)=>a.geometry.parameters.tube<b.geometry.parameters.tube?a:b);
  const blade=ranger.root.children.find(m=>m.isSkinnedMesh && m.material.uniforms.glow.value>.5);
  const {position,skinIndex}=blade.geometry.attributes;
  let tip=0;
  for (let i=1;i<position.count;i++) if (position.getY(i)>position.getY(tip)) tip=i;
  const swordBone=skinIndex.getX(tip);
  let hiltEnd=0;
  while (hiltEnd<position.count && skinIndex.getX(hiltEnd)===swordBone) hiltEnd++;
  check(hiltEnd>0 && hiltEnd<position.count && buildings.length>=1,'Missing blade or stone gate');
  const original=ring.geometry;
  const {radius,radialSegments,tubularSegments}=original.parameters;
  const trial=new TorusGeometry(radius,.037,radialSegments,tubularSegments);
  const solar=solarProbe();
  const stills={};
  const before=scene.onBeforeRender, after=scene.onAfterRender;
  let renderer, map, surface, hide='', testLine=false, readSurface=false;
  function read(width,height) {
    const buf=new Uint8Array(width*height*4);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,buf);
    return {width,height,pixels:new Uint32Array(buf.buffer)};
  }
  scene.onBeforeRender=(r)=>{
    const sun=ring.material.uniforms.solarPass.value;
    if(sun) {renderer=r;map=r.getRenderTarget();}
    const omit=sun?'':hide;
    ranger.root.visible=!omit.includes('actor');
    for(const m of wood) m.visible=!(sun?hide==='shadow':omit.includes('trees'));
    for(const m of buildings) m.visible=!omit.includes('walls');
    ring.visible=omit!=='ring';
    ring.geometry=!sun&&testLine ? trial : original;
    blade.geometry.setDrawRange(omit==='sword'?hiltEnd:0,Infinity);
  };
  scene.onAfterRender=r=>{
    if (readSurface && !ring.material.uniforms.solarPass.value) {
      const {width,height}=r.getRenderTarget();
      surface=read(width,height);
    }
  };
  function render(frame,clear,turn=0,omit='') {
    hide=omit;
    draw({frame,clear,night,turn,zoom:1});
    return readSurface ? surface : read(canvas.width,canvas.height);
  }
  function pose() {
    const bones=ranger.root.children.filter(m=>m.isSkinnedMesh).map(m=>m.skeleton.boneMatrices);
    return JSON.stringify([ranger.root.matrixWorld.elements,bones,world.view,world.lighting]);
  }
  try {
    const cues=[];
    const sunRay=new Raycaster();
    const outside=scene.children.filter(m=>m!==ranger.root);
    for(const frame of [0,28,46,72,98,143]) {
      const base=render(frame,false), state=pose();
      const p=ranger.root.position;
      sunRay.ray.origin.copy(p); sunRay.ray.origin.y+=.08;
      sunRay.ray.direction.copy(world.lighting.sun).normalize();
      const shade=sunRay.intersectObjects(outside)[0];
      const withLeaves=render(frame,true);
      check(pose()===state,'Pose, camera or lights changed on toggle');
      const delta=difference(base,withLeaves);
      if(frame===0 || frame===143) check(!delta.count,`Unblocked frame ${frame} changed`);
      const originalActor=difference(base,render(frame,false,0,'actor')).count;
      const treatedActor=difference(withLeaves,render(frame,true,0,'actor')).count;
      const withoutTrees=difference(render(frame,false,0,'trees'),render(frame,false,0,'trees actor')).count;
      if(frame===46) {
        check(originalActor<.1*withoutTrees && treatedActor>.96*withoutTrees && delta.count<.06*base.pixels.length,'No local rescue');
      }
      const record={frame,position:p.toArray(),samePose:true,sunRayBlockMetres:shade?.distance??null,
        changed:delta,actorFootprint:{base:originalActor,clear:treatedActor,noTreeBatch:withoutTrees}};
      cues.push(record);
    }
    if (!night) check(cues[0].sunRayBlockMetres===null && cues[1].sunRayBlockMetres>0,'Missing bright to shaded crossing');
    const base=render(46,false), baseDepth=solar.read(renderer,map);
    const clear=render(46,true), clearDepth=solar.read(renderer,map);
    const drift=difference(baseDepth,clearDepth).count;
    const noCaster=render(46,true,0,'shadow');
    const casterTexels=difference(clearDepth,solar.read(renderer,map)).count;
    const castPixels=difference(clear,noCaster).count;
    check(!drift && castPixels && casterTexels,'Sun depth drift or empty shadow control');
    world.lighting.wind=0;
    const noWind=difference(clear,render(46,true)).count;
    world.lighting.wind=1;
    check(noWind>0,'Frozen wind control did not change the picture');
    render(98,true,.43);
    const undo=difference(base,render(46,false)).count;
    const back=difference(clear,render(46,true)).count;
    check(!undo && !back,'Toggle or return failed');
    const solid={frame:72,turn:-1.99};
    function pier(omit) { return render(solid.frame,true,solid.turn,omit); }
    const stone=pier('');
    stills.solid=canvas.toDataURL();
    const behind=difference(stone,pier('actor')).count;
    const exposed=difference(pier('walls'),pier('walls actor')).count;
    const noTrees=difference(pier('trees'),pier('trees actor')).count;
    check(behind>0 && behind<exposed*.3 && Math.abs(noTrees-behind)<40,'Pier lost occlusion');
    // With all animation clocks held, rotate through the distant shot. Measure
    // each detail before deferred edges; the companion crops are the lit view.
    const turn=[], sheet=document.createElement('canvas');
    sheet.width=5*228; sheet.height=3*168;
    const ctx=sheet.getContext('2d');
    readSurface=true;
    for(let j=-12;j<=12;j++) {
      const angle=j*.013;
      function sample(omit='') {return render(143,false,angle,omit);}
      function crop(row,data,absent) {
        if(j%6) return;
        const [l,t,r,b]=difference(data,absent).bounds;
        const x=Math.round(l+r)-2-114,y=Math.round(t+b)-2-84;
        ctx.drawImage(canvas,x,y,228,168,(j/6+2)*228,row*168,228,168);
      }
      testLine=false;
      const none=sample('ring'), plain=sample();
      crop(0,plain,none);
      testLine=true;
      const thick=sample();
      crop(1,thick,none);
      testLine=false;
      const sheath=sample('sword');
      if(!(j%6)){sample();crop(2,plain,sheath);}
      turn.push({angle,ring:components(plain,none),trial:components(thick,none),blade:components(plain,sheath)});
    }
    stills.turn=sheet.toDataURL();
    check(turn.every(row=>row.blade[0]>0 && row.ring[0]>0 && row.trial[0]>0),'Lost fine detail');
    readSurface=false;
    const live={night,clear:true,turn:0,zoom:1,x:0,z:0,dt:0,strike:false};
    const swing=render(98,true);
    free({...live,clear:false,night:!night,turn:.33});
    free(live);
    const still=difference(swing,read(canvas.width,canvas.height)).count;
    render(0,true);
    const start=ranger.root.position.clone();
    for(let i=0;i<10;i++) free({...live,dt:1/24,x:1});
    const distance=start.distanceTo(ranger.root.position);
    free({...live,strike:true});
    for(let i=0;i<6;i++) free({...live,dt:1/24});
    const trail=ranger.root.children.some(m=>m.visible && !m.isSkinnedMesh && m.geometry.drawRange.count>0);
    check(!still && trail && distance>1,'Free move, freeze or strike failed');
    return {night,stills,cues,turn,undo,back,noWind,solid:{...solid,behind,exposed,noTrees},
      shadow:{size:baseDepth.width,drift,casterTexels,castPixels},free:{still,distance,trail}};
  } finally {
    scene.onBeforeRender=before; scene.onAfterRender=after;
    world.lighting.wind=1;
    for (const m of [...wood,...buildings,ring,ranger.root]) m.visible=true;
    blade.geometry.setDrawRange(0,Infinity);
    ring.geometry=original;trial.dispose(); solar.dispose();
  }
}
