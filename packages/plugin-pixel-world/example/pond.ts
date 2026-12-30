import {
  Box3, BoxGeometry, CatmullRomCurve3, Color, CylinderGeometry, DodecahedronGeometry, InstancedBufferAttribute,
  InstancedMesh, Mesh, Object3D, TorusGeometry, Vector3, type BufferGeometry,
} from 'three';
import {
  createPixelCrownCutout, createPixelLocalLights, createPixelPond, createPixelWorld,
  type PixelCrownCutout, type PixelLightFixture, type PixelPlanting, type PixelTerrain, type PixelWorld, type PixelWorldOptions,
} from '@game-kit/plugin-pixel-world';
import { createGroveSet, groveWorldOptions } from './grove';
import { valleyTag, type ValleyShore } from './valley';

export const pondFps = 24;
export const pondFrames = 6 * pondFps;
export const pondCues = [
  {frame:0,name:'日晷'}, {frame:32,name:'林径'}, {frame:72,name:'临水'},
  {frame:98,name:'举灯挥剑'}, {frame:120,name:'回望'}, {frame:143,name:'全塘'},
] as const;

const ease = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t);
const path = new CatmullRomCurve3([
  [-1.72,2.7],[-.47,1.77],[.52,1.44],[1.43,.63],[2.58,-.21],[3.53,-.22],[4.12,-.08],
  [4.78,-.81],[5.92,-.99],[6.84,-1.53],[7.4,-1.79],
].map(([x,z]) => new Vector3(x,0,z)));

// An art study can redress the set without forking the route, cutouts or light rig.
export interface PondArt {
  detail?: PixelWorldOptions['detail'];
  plant(terrain: PixelTerrain, planting: PixelPlanting): PixelPlanting;
  pave(world: PixelWorld, valley: ValleyShore, fixtures: readonly PixelLightFixture[]): void;
}

function shoreline(world: PixelWorld, valley: ValleyShore, fixtures: PixelLightFixture[], art?: PondArt) {
  const { terrain, water, masonry, flame, lamps } = valley;
  const level = water.position.y;
  const { stone, brass } = valleyTag;
  let seed = 4836;
  function random() {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  // Keep the walk on the valley's wet masonry shader. The reeds and lilies have finer grain.
  const pigment = world.paint({surfaceTag:'attribute',grain:.42,ink:.61});
  const transform = new Object3D(), color = new Color();
  const batches: (() => void)[] = [];
  function shape(geometry: BufferGeometry, material = pigment) {
    const matrices: number[] = [], rgb: number[] = [], tags: number[] = [];
    batches.push(() => {
      const mesh = new InstancedMesh(geometry,material,tags.length);
      mesh.instanceMatrix.array.set(matrices);
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(rgb),3);
      geometry.setAttribute('surfaceTag',new InstancedBufferAttribute(new Uint8Array(tags),1));
      world.scene.add(mesh);
    });
    return (tint:number,x:number,y:number,z:number,w:number,h:number,d:number,tag=0,yaw=0,pitch=0) => {
      transform.position.set(x,y,z);
      transform.scale.set(w,h,d);
      transform.rotation.set(pitch,yaw,0,'YXZ');
      transform.updateMatrix();
      matrices.push(...transform.matrix.elements);
      color.setHex(tint);
      rgb.push(color.r,color.g,color.b);
      tags.push(tag);
    };
  }
  const box = shape(new BoxGeometry()), slab = shape(new BoxGeometry(),masonry);
  const drum = shape(new CylinderGeometry(.5,.5,1,8)), bell = shape(new CylinderGeometry(.17,.5,1,8));
  const pebble = shape(new DodecahedronGeometry(.5)), hoop = shape(new TorusGeometry(.45,.052,5,24));
  for (const [x,z] of [[3.7,2.66],[6.5,5.3],[9.91,3.02],[8.98,.21]] as const) {
    for (let j=0;j<9;j++) {
      const a=j*2.4, r=.31*Math.sqrt(j), px=x+r*Math.sin(a), pz=z+.82*r*Math.cos(a);
      if (terrain.heightAt(px,pz)! >= level) continue;
      const w=.31+random()*.39;
      drum(j%2?0x80ad48:0x388a60,px,level+.028,pz,w,.046,.83*w,0,a);
      drum(0xb1cb58,px+.1*w,level+.054,pz+.13*w,.58*w,.015,.23*w,0,a);
      if (j!==0 && j!==6) continue;
      for (let k=0;k<7;k++) {
        const angle=k*2*Math.PI/7;
        pebble(k%2?0xff837d:0xffd7b3,px+.107*Math.sin(angle),level+.148,pz+.107*Math.cos(angle),.123,.238,.196,0,angle,.69);
      }
      bell(0xffbc23,px,level+.194,pz,.119,.176,.12);
    }
  }

  const walk = [[-.36,1.72],[.28,1.55],[.95,1.13],[1.5,.54],[2.04,.035],[2.7,-.24],[3.46,-.31],
    [4.07,-.22],[4.76,-.81],[5.47,-.97],[6.21,-1.13],[6.9,-1.52],[7.55,-1.77]] as const;
  // Sample the same stone variations in both views so the following reeds stay put.
  walk.forEach(([x,z],i) => {
    const next=walk[Math.min(walk.length-1,i+1)]!, prev=walk[Math.max(0,i-1)]!;
    const yaw=Math.atan2(prev[1]-next[1],next[0]-prev[0]);
    for (let j=0;j<2;j++) {
      const shift=(j-.5)*.44, angle=yaw+.11*(random()-.5), w=.58+random()*.08, d=.34+random()*.064;
      const tint=random()<.4?0xb5b392:0x899a94;
      if (!art) slab(tint,x+Math.sin(yaw)*shift,-.013,z+Math.cos(yaw)*shift,w,.073,d,stone,angle);
    }
  });

  const bulb = new DodecahedronGeometry(.237);
  function lantern(id:string,x:number,z:number,h:number) {
    const y=terrain.heightAt(x,z)!;
    drum(0x555669,x,y+.108,z,.79,.25,.79,stone);
    drum(0xa3a188,x,y+.263,z,.62,.14,.62,stone);
    box(0x463845,x,y+h*.5,z,.165,h,.165);
    for (const dy of [.37,h-.38]) drum(0xbc7c42,x,y+dy,z,.272,.115,.272,brass);
    bell(0x99412a,x,y+h-.259,z,.597,.158,.597,0,0,Math.PI);
    const glass = new Mesh(bulb,flame);
    glass.position.set(x,y+h,z);
    glass.scale.y=1.27;
    world.scene.add(glass);
    for (const side of [-1,1]) box(0x883b2e,x+.213*side,y+h,z+.12,.048,.532,.055);
    bell(0x175262,x,y+h+.344,z,.841,.24,.84);
    drum(0xeeb24c,x,y+h+.248,z,.83,.056,.83,brass);
    hoop(0xffcc51,x,y+h+.582,z,.276,.295,.25,brass);
    const light = {x,y:y+h,z,color:0xff9e39,radius:3.77,intensity:1.59,halo:.94};
    lamps.push(light);
    fixtures.push({id,light,emitters:[glass]});
  }
  lantern('pond-west',1.77,2.74,1.37);
  lantern('pond-north',8.31,-1.59,1.91);
  lantern('pond-east',10.48,-.31,1.15);

  // Both meshes and ray tests use the actual extents of the stepped cheek beside the tall lamp.
  const blockers: Box3[] = [];
  function cheek(tint:number,y:number,w:number,h:number,d:number,tag:number) {
    const x=8.96, z=-1.07;
    slab(tint,x,y,z,w,h,d,tag);
    blockers.push(new Box3().setFromCenterAndSize(new Vector3(x,y,z),new Vector3(w,h,d)));
  }
  cheek(0x605968,1.61/2,.48,1.61,.44,stone);
  cheek(0xa39d87,1.61,.53,.115,.5,stone);
  cheek(0x739040,1.696,.52,.092,.47,0);
  for (const [x,z] of [[2.32,1.75],[3.11,4.25],[5.16,6.33],[9.16,5.49],[11.1,2.7],[9.86,-.13],[2.67,.64]] as const) {
    for (let j=0;j<19;j++) {
      const a=j*2.4, r=.124*Math.sqrt(j), h=.39+random()*.74;
      const px=x+Math.sin(a)*r, pz=z+Math.cos(a)*r;
      box(j%3?0x4c9565:0xbac855,px,-.71+h*.52,pz,.07,h+1,.064,0,a,.13+.4*random());
      if (j%5===1) {
        drum(0x94943e,px,-.56+h*.47,pz,.042,h+.9,.042);
        bell(0xb8532c,px,h-.135,pz,.114,.339,.114);
      }
    }
    pebble(0x596973,x,-.57,z,.9,.92,.82,stone);
  }
  for (const build of batches) build();
  art?.pave(world,valley,fixtures);
  return blockers;
}

/** Paint and geometry needed to prepare the pond before its first draw. */
export interface PondSurfaceScene {
  world: PixelWorld;
  grove: Pick<ValleyShore, 'terrain' | 'water'> & {
    plainWater: ValleyShore['water']['material'];
    ranger: {root: Object3D};
  };
}

function createPondScene(world: PixelWorld, art?: PondArt, ripples = false) {
  let sight!: PixelCrownCutout;
  const fixtures: PixelLightFixture[] = [];
  const { valley, ranger } = createGroveSet(world, terrain => {
    sight = createPixelCrownCutout(world,terrain);
    return art ? art.plant(terrain,sight.planting) : sight.planting;
  },fixtures);
  const { terrain, water, masonry, crown, dial, lamps } = valley;
  valley.setWideRing(true);
  ranger.root.scale.setScalar(1.13);
  Object.assign(ranger.lantern,{intensity:2.18,radius:2.69,halo:.39});
  const blockers = shoreline(world,valley,fixtures,art);
  const locals = createPixelLocalLights(world,fixtures);
  const lights = [...lamps,ranger.lantern];
  // The editor can switch back to the original paint after preparing the pond shader.
  const plainWater = water.material;
  const pond = createPixelPond(world,{
    surface:water, stone:masonry, stoneTag:valleyTag.stone, terrain, crown,
    bounds:new Box3(new Vector3(-4,water.position.y,-10),new Vector3(20,9,14)), blockers, lights, ripples,
  });
  const { view } = world, foot = ranger.root.position, tangent = new Vector3(), bladeTip = new Vector3();
  const focus = [{foot,bladeTip}];
  function stage(f: number) {
    const enter=ease(f/70), turn=ease((f-77)/19), wide=ease((f-106)/37);
    const moving=f>0 && f<70 || f>109 && f<143;
    const lift=1.46*ease((f-64)/14)*(1-ease((f-99)/11));
    const u=Math.min(70,f)*.6/70+Math.max(0,f-109)*.4/34;
    // Sample the curve's heading into the existing vectors before placing the actor.
    path.getPoint(Math.max(0,u-.0001),foot);
    path.getPoint(Math.min(1,u+.0001),tangent).sub(foot);
    path.getPoint(u,foot);
    foot.y=terrain.heightAt(foot.x,foot.z)!;
    const face=ease((f-59)/13)*(1-ease((f-103)/11)), glance=ease((f-132)/11);
    ranger.root.rotation.y=Math.atan2(tangent.x,tangent.z)*(1-face-glance)+(-.35+.61*turn)*face-.54*glance;
    ranger.update(f/pondFps,moving,(f-92)/pondFps,lift);
    view.yaw=.27-.54*enter+.125*turn-.063*wide;
    view.elevation=.51+.34*enter-.23*turn+.41*wide;
    view.pixelsPerMetre=21.2+11.8*enter+10.5*turn-21*wide;
    view.x=foot.x+1.15+.62*enter-.71*turn-3.08*wide;
    view.z=foot.z-1.69+3.35*enter-.42*turn+2.34*wide;
    view.y=2.35-1.54*enter-.16*turn+.51*wide;
  }
  function draw(time: number) {
    dial.rotation.z = Math.floor(time*12)*.012;
    ranger.getBladeTip(bladeTip);
    sight.setFocus(focus);
    world.lighting.lights = lights;
    pond.update();
    world.render(time);
  }
  return { pond, locals, fixtures, terrain, water, plainWater, trees:valley.trees, ranger, stage, draw };
}

export function createPondWorld(host: HTMLElement, brassHighlight = 1, art?: PondArt, density: 1 | 2 | 3 = 1,
  options: {style?: 'ember', ripples?: boolean, brush?: PixelWorldOptions['brush']} = {}) {
  const world = createPixelWorld({
    ...groveWorldOptions(host,'woodland',brassHighlight,options.style), detail:art?.detail,
    width:480*density, height:270*density, brush:options.brush,
  });
  try {
    return { world, grove:createPondScene(world,art,options.ripples) };
  } catch (error) {
    world.dispose();
    throw error;
  }
}
