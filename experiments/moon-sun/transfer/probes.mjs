// These probes run only in a dedicated capture context, outside the timed route.
export function examine() {
  const { active, pass } = window;
  const { world, ridge, meadow, draw } = active;
  const { terrain } = ridge;
  const {x,z} = pass.editSite;
  const gl = world.canvas.getContext('webgl2');
  const {width,height} = world.canvas;
  const pixels = new Uint8Array(width*height*4);
  function render(shot) {
    draw(shot);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  }
  function delta(a,b) {
    let n=0;
    for (let j=0;j<a.length;j+=4) if (a[j]!==b[j] || a[j+1]!==b[j+1] || a[j+2]!==b[j+2] || a[j+3]!==b[j+3]) n++;
    return n;
  }
  function check(ok,what) { if (!ok) throw Error(what); }
  const shot={...pass.opening,close:true,frame:30};
  render(shot);
  const original=pixels.slice(), originalPatch=meadow?.image.data.slice(), originalY=terrain.heightAt(x,z);
  const locations=new Map();
  const trials=[];
  for (const offset of [0,1,-1,0]) {
    shot.height=offset;
    render(shot);
    const changed=delta(original,pixels);
    const level=terrain.heightAt(x,z);
    check(Math.abs(level-originalY-offset)<.00001 && !!changed===!!offset,'bank displacement or recovery');
    const hit={};
    let roots=0,moved=0,peak=0,batches=0;
    world.scene.traverse(mesh=>{
      if (!mesh.isInstancedMesh || !mesh.geometry.attributes.rootSlope) return;
      batches++;
      const matrices=mesh.instanceMatrix.array;
      const slope=mesh.geometry.attributes.rootSlope;
      const ground=terrain.mesh.geometry.attributes;
      for (let j=0;j<mesh.count;j++) {
        const p=j*16;
        const x=matrices[p+12], y=matrices[p+13], z=matrices[p+14];
        const h=terrain.heightAt(x,z,hit);
        const error=Math.abs(y-h);
        peak=Math.max(peak,error);
        check(error<.0001,`grass off ground at ${x} ${z}: ${error}`);
        const {firstVertex:v,u,v:b}=hit;
        for (let c=0;c<3;c++) {
          const i=v*3+c;
          const colors=ground.color.array;
          const tint=(1-u-b)*colors[i]+u*colors[i+3]+b*colors[i+6];
          check(Math.abs(tint-mesh.instanceColor.array[j*3+c])<.0001,'stale grass tint');
          check(Math.abs(slope.getComponent(j,c)-ground.normal.array[i])<.0041,'stale root normal');
        }
        const key=`${x}:${z}`;
        if (!trials.length) {
          check(!locations.has(key),'overlapping grass patches');locations.set(key,y);
        } else {
          check(locations.has(key),'planting moved horizontally');
          if (y!==locations.get(key)) moved++;
        }
        roots++;
      }
    });
    check(batches===2 && locations.size===roots && !!offset===!!moved,'planting changed outside height edits');
    const record={offset,level,changed,roots,moved,maxRootError:peak};
    // Check every receiver against a separate lookup on the rebuilt geometry.
    if (meadow) {
      const {data,width:n}=meadow.image;
      const before=delta(data,originalPatch);
      check(!!before===!!offset,'ground texture did not follow the edit');
      for (let i=0;i<data.length;i+=4) {
        const j=i/4;
        const h=terrain.heightAt((j%n+.5)*44/n-22,(Math.floor(j/n)+.5)*44/n-22,hit);
        check(Math.abs((data[i+3]/255*8-2)-h)<=4/255+1e-6,'stale height texel');
        for (let c=0;c<3;c++) {
          const k=hit.firstVertex*3+c, a=terrain.mesh.geometry.attributes.color.array;
          const expected=a[k]*(1-hit.u-hit.v)+a[k+3]*hit.u+a[k+6]*hit.v;
          check(Math.abs(expected-data[i+c]/255)<=.5/255+1e-6,'stale ground colour');
        }
      }
      record.changedTexels=before;
      // Counterexample: keep the updated geometry but feed the old indirect-light map.
      if (offset) {
        const fresh=pixels.slice(), updated=data.slice();
        data.set(originalPatch);meadow.needsUpdate=true;render(shot);
        record.staleBouncePixels=delta(fresh,pixels);
        data.set(updated);meadow.needsUpdate=true;render(shot);
        check(record.staleBouncePixels>0 && !delta(pixels,fresh),'ground texture had no effect or did not recover');
      }
    }
    const backlit=pixels.slice();
    render({...shot,side:true});record.relit=delta(backlit,pixels);
    render(shot);
    check(record.relit>0 && !delta(backlit,pixels),'light direction failed to change or restore');
    // Omit only the small tree/flower batch from solar rendering. Its surfaces
    // stay visible in the camera, so this difference comes from cast shadows.
    const bank=world.scene.children.findLast(group=>group.children.some(m=>m.isInstancedMesh && m.geometry.attributes.rootSlope));
    const tree=bank.children.find(m=>m.isMesh && !m.isInstancedMesh);
    const before=world.scene.onBeforeRender;
    world.scene.onBeforeRender=()=>{tree.visible=!tree.material.uniforms.solarPass.value;};
    try { render(shot); record.casterPixels=delta(backlit,pixels); }
    finally { world.scene.onBeforeRender=before; tree.visible=true; }
    render(shot);
    check(record.casterPixels>0 && !delta(backlit,pixels),'tree shadow missing or could not be restored');
    trials.push(record);
  }
  return trials;
}
