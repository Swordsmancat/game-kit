import { createPixelCrownCutout, type PixelCrownCutout, type PixelWorld } from '@game-kit/plugin-pixel-world';
import { BoxGeometry, Color, DodecahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh,
  PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { createValley, valleyTag } from '../../../../packages/plugin-pixel-world/example/valley';
import { palette, stream } from '../../fourth/river/palette';
import { bankMap } from './bank';

export function grove(world:PixelWorld) {
  const {scene}=world;
  let sight!:PixelCrownCutout;
  const {terrain,trees,lamps,dial,setWideRing}=createValley(world,t=>{
    sight=createPixelCrownCutout(world,t);
    return sight.planting;
  });
  setWideRing(true);
  // The example keeps its mesh handles private. Bind to its water material,
  // crown mask, stone tags and physical light positions before adding props.
  const surface=scene.children.find((m):m is Mesh<PlaneGeometry,ShaderMaterial>=>
    m instanceof Mesh && m.material.defines.WATER)!;
  const level=surface.position.y;
  let crown!:Mesh, shore!:InstancedMesh<DodecahedronGeometry,ShaderMaterial>;
  scene.traverse(m=>{
    if(!(m instanceof Mesh))return;
    if(m.geometry.hasAttribute('crownMask'))crown=m;
    if(m instanceof InstancedMesh && m.geometry instanceof DodecahedronGeometry && m.geometry.hasAttribute('surfaceTag'))shore=m;
  });
  const paving=shore.material;
  const glass=scene.children.find((m):m is Mesh<DodecahedronGeometry,ShaderMaterial>=>
    m instanceof Mesh && lamps.some(l=>m.position.equals(l)))!.material;
  const {box,pebble,bell,drum,hoop,brass,limestone,finish}=palette(world);
  const rng=stream(4836), posts=lamps.slice(0,2).map(l=>[l.x,l.z] as const);
  // Reuse the valley's existing floating leaves. Reposition just the waterline
  // instances, keeping all rocks, lights and terrain at their original heights.
  const pads:number[]=[], tags=shore.geometry.getAttribute('surfaceTag'), matrix=new Matrix4();
  const rocks:Vector3[]=[];
  for(let i=0;i<shore.count;i++) {
    shore.getMatrixAt(i,matrix);
    if(tags.getX(i)===valleyTag.stone)rocks.push(new Vector3().setFromMatrixPosition(matrix));
    else if(Math.abs(matrix.elements[13]!-level)<.04)pads.push(i);
  }
  const flowers=palette(world);
  for(const [x,z] of [[3.7,2.66],[6.5,5.3],[9.91,3.02],[8.98,.21]] as const) {
    for(let j=0;j<9;j++) {
      const a=j*2.4, r=.31*Math.sqrt(j), px=x+r*Math.sin(a), pz=z+.82*r*Math.cos(a);
      if(terrain.heightAt(px,pz)!>=level)continue;
      const w=.31+rng()*.39;
      flowers.drum(j%2?0x80ad48:0x388a60,px,.028,pz,w,.046,.83*w,0,0,a);
      flowers.drum(0xb1cb58,px+.1*w,.054,pz+.13*w,.58*w,.015,.23*w,0,0,a);
      if(j!==0 && j!==6)continue;
      for(let k=0;k<7;k++) {
        const angle=k*2*Math.PI/7;
        flowers.pebble(k%2?0xff837d:0xffd7b3,px+.107*Math.sin(angle),.148,pz+.107*Math.cos(angle),.123,.238,.196,0,0,angle,.69);
      }
      flowers.bell(0xffbc23,px,.194,pz,.119,.176,.12);
    }
  }
  const firstFlower=scene.children.length;
  flowers.finish();
  const floating=scene.children.slice(firstFlower);
  for(const m of floating)m.position.y=level;
  function waterline(low=false) {
    const y=low?-.78:level;
    if(surface.position.y===y)return;
    surface.position.y=y;
    for(const m of floating)m.position.y=y;
    for(const i of pads)shore.instanceMatrix.array[i*16+13]=y+.02;
    shore.instanceMatrix.needsUpdate=true;
  }

  // The slate walk turns with the north rim. Its tops share the example's
  // tagged stone material, including the rain glaze on the original rocks.
  const path=[[-.36,1.72],[.28,1.55],[.95,1.13],[1.5,.54],[2.04,.035],[2.7,-.24],[3.46,-.31],
    [4.07,-.22],[4.76,-.81],[5.47,-.97],[6.21,-1.13],[6.9,-1.52],[7.55,-1.77]] as const;
  const stones=new InstancedMesh(new BoxGeometry(),paving,path.length*2);
  stones.geometry.setAttribute('surfaceTag',new InstancedBufferAttribute(new Uint8Array(stones.count).fill(valleyTag.stone),1));
  const tint=new Color();
  path.forEach(([x,z],i)=>{
    const next=path[Math.min(path.length-1,i+1)]!, prev=path[Math.max(0,i-1)]!;
    const yaw=Math.atan2(prev[1]-next[1],next[0]-prev[0]);
    for(let j=0;j<2;j++) {
      const shift=(j-.5)*.44;
      matrix.makeRotationY(yaw+.11*(rng()-.5)).scale(new Vector3(.58+rng()*.08,.073,.34+rng()*.064));
      matrix.setPosition(x+Math.sin(yaw)*shift,-.013,z+Math.cos(yaw)*shift);
      stones.setMatrixAt(2*i+j,matrix);
      stones.setColorAt(2*i+j,tint.setHex(rng()<.4?0xb5b392:0x899a94));
    }
  });
  scene.add(stones);

  // Brass finials pick up the suspended sun dial. The tall lamp casts its
  // reflection between the reeds, with a stone cheek on the eastern side.
  const bulb=new DodecahedronGeometry(.237);
  function lantern(x:number,z:number,h:number) {
    const y=terrain.heightAt(x,z)!;
    posts.push([x,z]);
    drum(0x555669,x,y+.108,z,.79,.25,.79,limestone);
    drum(0xa3a188,x,y+.263,z,.62,.14,.62,limestone);
    box(0x463845,x,y+h*.5,z,.165,h,.165);
    for(const dy of [.37,h-.38])drum(0xbc7c42,x,y+dy,z,.272,.115,.272,brass);
    bell(0x99412a,x,y+h-.259,z,.597,.158,.597,0,0,0,Math.PI);
    const flame=new Mesh(bulb,glass);
    flame.position.set(x,y+h,z); flame.scale.y=1.27;
    scene.add(flame);
    for(const side of [-1,1])box(0x883b2e,x+.213*side,y+h,z+.12,.048,.532,.055);
    bell(0x175262,x,y+h+.344,z,.841,.24,.84);
    drum(0xeeb24c,x,y+h+.248,z,.83,.056,.83,brass);
    hoop(0xffcc51,x,y+h+.582,z,.276,.295,.25,brass);
    lamps.push({x,y:y+h,z,color:0xff9e39,radius:3.77,intensity:1.59,halo:.94});
  }
  lantern(1.77,2.74,1.37);
  lantern(8.31,-1.59,1.91);
  lantern(10.48,-.31,1.15);
  const cheek=new Vector3(8.96,0,-1.07);
  const size=new Vector3(.48,1.61,.44);
  box(0x605968,cheek.x,size.y/2,cheek.z,size.x,size.y,size.z,limestone);
  box(0xa39d87,cheek.x,size.y,cheek.z,.53,.115,.5,limestone);
  box(0x739040,cheek.x,size.y+.086,cheek.z,.52,.092,.47);
  posts.push([cheek.x,cheek.z]);
  for(const [x,z] of [[2.32,1.75],[3.11,4.25],[5.16,6.33],[9.16,5.49],[11.1,2.7],[9.86,-.13],[2.67,.64]] as const) {
    for(let j=0;j<19;j++) {
      const a=j*2.4, r=.124*Math.sqrt(j), h=.39+rng()*.74;
      const px=x+Math.sin(a)*r,pz=z+Math.cos(a)*r;
      box(j%3?0x4c9565:0xbac855,px,-.71+h*.52,pz,.07,h+1,.064,0,0,a,.13+.4*rng());
      if(j%5===1){
        drum(0x94943e,px,-.56+h*.47,pz,.042,h+.9,.042);
        bell(0xb8532c,px,h-.135,pz,.114,.339,.114);
      }
    }
    pebble(0x596973,x,-.57,z,.9,.92,.82,limestone);
  }
  finish();
  const map=bankMap(terrain,crown,level);
  surface.material.addEventListener('dispose',()=>map.banks.value.dispose());
  const half=size.multiplyScalar(.5);
  const bounds={lo:{value:cheek.clone().sub(half).setY(0)},hi:{value:cheek.clone().add(half).setY(half.y*2)}};
  return {terrain,trees,dial,lamps,posts,rocks,sight,surface,paving,glass,waterline,uniforms:{...map,...bounds}};
}
