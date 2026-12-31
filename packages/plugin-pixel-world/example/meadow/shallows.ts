import { createPixelPond, createPixelTerrain } from '@game-kit/plugin-pixel-world';
import {
  Box3, BufferAttribute, BufferGeometry, Float32BufferAttribute, Mesh, PlaneGeometry,
  Raycaster, Vector3, type DataTexture, type ShaderMaterial,
} from 'three';
import { createWorldRenderer } from '../../src/world';
import { air, surfaceRamp } from '../../src/painted/light';
import { grassCover } from '../../src/painted/sprays';
import { makeStamps } from '../../src/painted/stamps';
import { meadowStone } from '../../src/painted/stone';
import { meadowTree } from '../../src/painted/tree';
import { WaterPass, type WaterLook } from '../../src/painted/water';

export const shoreView = {x:-.9,y:.06,z:0,yaw:.09,elevation:.75,pixelsPerMetre:33};

// One grass-covered spit, a sandy shelf, and a deeper channel in front of it.
function bed(x: number, z: number) {
  const island = Math.hypot((x+2.36+.26*z)/1.72,(z+.76)/1.08);
  const shelf = Math.hypot((x-3.25)/2.7,(z+1.76)/1.2);
  const breakUp = .073*Math.sin(3*x+2*z)+.052*Math.cos(5*z-1.57*x)+.03*Math.cos(7*x+2*z);
  const bank = 1.15-island+breakUp;
  return Math.max(-1.48+.14*Math.sin(.69*x+.8*z), Math.min(.32+.08*Math.sin(x-z),bank*.78),
    -.46-.47*shelf+breakUp, -.46-.17*Math.hypot(x+2,z+1.2)+breakUp);
}

// Squared blocks with chipped corners. Separate ledges continue below the waterline.
function pier(material: ShaderMaterial) {
  const vertices: number[] = [];
  const plan = [[-.78,1],[.84,1],[1,.75],[1,-.81],[.75,-1],[-.91,-1],[-1,-.85],[-1,.69]] as const;
  function block(bottom: number, top: number, width: number, bevel: number) {
    const rings = [[bottom,width],[top-bevel,width],[top,width-bevel]] as const;
    for (let i=0;i<plan.length;i++) {
      const [x,z] = plan[i]!, [u,v] = plan[(i+1)%plan.length]!;
      for (let j=1;j<rings.length;j++) {
        const [lo,a] = rings[j-1]!, [hi,b] = rings[j]!;
        vertices.push(x*a,lo,z*a, u*a,lo,v*a, x*b,hi,z*b, x*b,hi,z*b, u*a,lo,v*a, u*b,hi,v*b);
      }
      const w = width-bevel;
      vertices.push(0,top,0, x*w,top,z*w, u*w,top,v*w, 0,bottom,0, u*width,bottom,v*width, x*width,bottom,z*width);
    }
  }
  block(-1.65,-.28,.86,.075);
  block(-.28,.19,.62,.085);
  block(.19,.32,.48,.036);
  block(.32,1.78,.37,.024);
  block(1.78,1.97,.46,.046);
  block(1.97,2.23,.61,.077);
  block(2.23,2.34,.44,.057);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geometry.setAttribute('surfaceTag',new BufferAttribute(new Uint8Array(vertices.length/3).fill(9),1));
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry,material);
  mesh.position.set(3.01,0,-1.24);
  mesh.rotation.y = -.36;
  return mesh;
}

// The stock pond rasterizes rest triangles, while the meadow expands each leaf
// on the GPU. Supply a horizontal footprint per spray for the original estimate.
function crownFootprint(leaves: Mesh, origin: Vector3) {
  const a = leaves.geometry.attributes.anchor!;
  const points = new Float32Array(a.count*12), indices: number[] = [];
  for (let i=0;i<a.count;i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i), r = a.getW(i)*.41, j = 4*i;
    points.set([x-r,y,z, x,y,z+r, x+r,y,z, x,y,z-r],i*12);
    indices.push(j,j+1,j+2,j,j+2,j+3);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position',new BufferAttribute(points,3));
  shape.setIndex(indices);
  const proxy = new Mesh(shape,leaves.material);
  proxy.position.copy(origin);
  return proxy;
}

export function createShallows(host: HTMLElement) {
  const rootTable = {value:null as DataTexture | null}, leafTable = {value:null as DataTexture | null};
  const treeFoot = {value:new Vector3(-2.17,0,-.34)}, stoneFoot = {value:new Vector3()};
  const world = createWorldRenderer({host,width:640,height:360,view:shoreView,shadowSize:1536,
    lighting:{sun:new Vector3(.91,1,-.48),rays:.135,bands:6,mistCeiling:5.3},
    atmosphere:{glsl:air,uniforms:{rootTable,leafTable,treeFoot,stoneFoot,rootLight:{value:true}}},surfaceRamp},
    frame => surface.visible ? frame.lit.texture : water.draw(frame));
  const bounds = new Box3(new Vector3(-16,-2,-16),new Vector3(16,6,16));
  const terrain = createPixelTerrain({columns:129,rows:129,cellSize:.25,originX:-16,originZ:-16,
    heights:bed,rampThreshold:1},world.paint);
  terrain.mesh.material = world.paint({surfaceTag:5,ink:0});
  const atlas = makeStamps(), seed = 1927;
  const p = treeFoot.value;
  p.y = terrain.heightAt(p.x,p.z)!;
  const tree = meadowTree(world,atlas,seed,p.x,p.y,p.z);
  const grass = grassCover(world,atlas,{seed,trees:[],density:23,bounds:{minX:-6,maxX:1,minZ:-4,maxZ:2},
    heightAt(x,z) { const y = terrain.heightAt(x,z)!; return y>.062 ? y : undefined; }});
  rootTable.value = grass.table;
  leafTable.value = tree.table;
  const column = pier(world.paint({surfaceTag:'attribute',ink:0}));
  const stone = meadowStone(world);
  stone.setCarved(true);
  const boulders = [
    [1.54,-.57,2.94,.84,.94,.77,.72], [2.79,-.48,2.48,.42,.46,.42,-.72],
    [.56,-.56,3.84,.42,.25,.48,-1.26], [4.58,-.59,-.91,.62,.54,.68,2.65],
    [5.18,-.71,-.3,.45,.35,.49,1.08], [-4.61,-.56,-.33,.57,.61,.63,.34],
    [-4.09,-.46,.36,.42,.43,.33,.79], [-.12,-.32,-.92,.49,.53,.51,-.57],
    [-.62,-.36,-.29,.31,.26,.25,.88], [-1.1,-.38,.25,.19,.16,.18,1.36],
    [-5.96,-.41,2.8,.52,.43,.36,.12], [-6.58,-.33,2.41,.25,.22,.27,2.4],
  ] as const;
  const rocks = boulders.map(([x,y,z,w,h,d,yaw],i) => {
    const mesh = i===0 ? stone.mesh : new Mesh(stone.mesh.geometry,stone.mesh.material);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    mesh.rotation.y = yaw;
    return mesh;
  });
  stoneFoot.value = stone.mesh.position;
  const surface = new Mesh(new PlaneGeometry(32,32).rotateX(-Math.PI/2),world.paint({water:true,ink:0}));
  world.scene.add(terrain.mesh,tree.tree,grass.mesh,column,...rocks,surface);
  const crown = crownFootprint(tree.leaves,p);
  const pond = createPixelPond(world,{surface,stone:column.material,stoneTag:9,terrain,crown,
    bounds,blockers:[],lights:[],ripples:true});
  pond.apply({enabled:true,weather:'sun',reflection:1,wetness:0,rain:0});
  const water = new WaterPass(surface.material.uniforms);
  const ray = new Raycaster();
  const solids = [terrain.mesh,column,...rocks,tree.tree.children[0]!];
  function touch(x: number,y: number,time: number) {
    world.ray(x,y,ray.ray);
    ray.far = -ray.ray.origin.y/ray.ray.direction.y;
    if (ray.intersectObjects(solids,false).length) return;
    const point = ray.ray.at(ray.far,new Vector3());
    pond.contact({x:point.x,z:point.z,time,strength:.94});
  }
  function render(time: number, look: WaterLook, original: boolean) {
    surface.visible = original;
    water.look = look;
    world.render(time);
  }
  function dispose() {
    water.dispose();
    pond.dispose();
    crown.geometry.dispose();
    atlas.dispose();
    world.dispose();
  }
  return {world,render,dispose,touch,reset:pond.clearContacts};
}
