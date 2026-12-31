import { Rng } from '@game-kit/core';
import {
  Color, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Raycaster, Vector2, Vector3,
  type Box3, type BufferGeometry, type Intersection, type ShaderMaterial,
} from 'three';
import { PIXEL_LIGHT_LIMIT, pixelLightColor, type PixelLight } from './lighting';
import { validatePixelPondSettings, type PixelPondSettings } from './look';
import { createPondMap } from './pondMap';
import { pondShader, rainFragment, rainVertex } from './pondShader';
import { createRiverFlow, type PixelRiverFlow } from './riverFlow';
import type { PixelTerrain } from './terrainMesh';
import { pixelWeatherDaylight } from './weather';
import type { PixelWorld } from './world';

export type { PixelRiverFlow } from './riverFlow';
export const PIXEL_POND_CONTACT_LIMIT = 6;

export interface PixelPondContact {
  /** World-space point on the water plane, in metres. */
  readonly x: number;
  readonly z: number;
  /** Seconds on the same clock as world.render(). */
  readonly time: number;
  /** Normalized impulse, 0–1. */
  readonly strength: number;
}

/** Invert the submerged quadratic bank used by createPixelShoreHeight. */
export interface PixelPondShoreProfile {
  /** Horizontal span from the high-water line to the flat bed. */
  width: number;
  /** Vertical drop over that span, in metres. */
  depth: number;
  /** World Y at the high-water line. Defaults to the initial surface height. */
  level?: number;
  /** World metres per profile unit along each axis. Both default to 1. */
  scaleX?: number;
  scaleZ?: number;
}

export interface PixelPondOptions {
  /** Horizontal plane in the scene, painted with water:true. */
  surface: Mesh<BufferGeometry,ShaderMaterial>;
  /** Shared paint with surfaceTag:'attribute' in a tagged world. */
  stone: ShaderMaterial;
  stoneTag: number;
  terrain: PixelTerrain;
  /** Rest-pose foliage triangles, optionally filtered by crownMask and coloured by vertex. */
  crown?: Mesh;
  /** World-space sampling and rainfall volume, in metres. */
  bounds: Box3;
  /** Solid volumes on the incident ray, separate from the camera depth test. */
  blockers: readonly Box3[];
  /** Reflect only these fixtures while they are present in lighting.lights. */
  lights: readonly PixelLight[];
  /** Enable local wavefronts on the water only. No extra render pass. */
  ripples?: boolean;
  /** Optional world-space river transport. Omit for still water. */
  flow?: PixelRiverFlow;
  /** Optional bank shape for the original pond's moving shallow band. */
  shoreProfile?: PixelPondShoreProfile;
}

export interface PixelPond {
  /** Current world Y of the horizontal surface. */
  readonly level: number;
  /** Move over a fixed bed without resampling the maps or resetting ripples. */
  setLevel(level: number): void;
  apply(settings: PixelPondSettings): void;
  /** Submit each landing once, in order. Returns true for an accepted water hit. */
  contact(hit: PixelPondContact): boolean;
  /** Clear old wavefronts before replaying or rewinding the presentation clock. */
  clearContacts(): void;
  /** After posing the lights and assigning lighting.lights, before world.render(). */
  update(): void;
  /** Refresh only foliage reflections, preserving active wavefronts. */
  refreshCrown(): void;
  /** Resample velocity and obstacle footprints only, retaining contacts. */
  refreshFlow(): void;
  /** After moving the plane or editing terrain, crowns or blocker geometry. */
  rebuild(): void;
  dispose(): void;
}

const weather = {
  sun:   {water:0x137b93,edge:0x64d6ab,sky:0xfffabb,waves:new Vector3(1.09,.28,.95)},
  rain:  {water:0x1f5674,edge:0x3d918a,sky:0x9dd8dc,waves:new Vector3(1.8,.79,.25)},
  after: {water:0x15668b,edge:0x43c0a6,sky:0xffd381,waves:new Vector3(.91,.21,.74)},
  night: {water:0x132454,edge:0x166781,sky:0x75c5d7,waves:new Vector3(1.46,.54,.17)},
};

// A single instanced quad batch, with no per-drop matrices or CPU animation.
function rainGeometry(count: number) {
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex([0,1,2,2,1,3]);
  geometry.setAttribute('position',new Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,-.5,.5,0,.5,.5,0],3));
  const rng = new Rng(3124), seeds = new Float32Array(count*4);
  for (let i=0; i<seeds.length; i++) seeds[i] = rng.nextU32()/0x100000000;
  geometry.setAttribute('dropSeed',new InstancedBufferAttribute(seeds,4));
  return geometry;
}

// A disabled pond swaps back to its original paint. The optional water pass
// still needs the live uniforms, and must belong to the same scene.
const bindings = new WeakMap<PixelPond,{
  scene: PixelWorld['scene']; surface: PixelPondOptions['surface'];
  material: ShaderMaterial; uniforms: ShaderMaterial['uniforms'];
  lightCount: number; blockerCount: number;
}>();

export function getPondBinding(pond: PixelPond, scene: PixelWorld['scene']) {
  const binding = bindings.get(pond);
  if (!binding || binding.scene!==scene) throw new Error('Expected a live pond in this scene');
  return binding;
}

/** Bind once per stone paint. Calling apply changes the weather without rebuilding the bank. */
export function createPixelPond(world: Pick<PixelWorld,'paint'|'scene'|'lighting'>, options: PixelPondOptions): PixelPond {
  const {surface,stone,stoneTag,terrain,crown,bounds,blockers,shoreProfile} = options;
  const original = surface.material;
  if (!original.defines.WATER || !stone.defines.TAG_ATTRIBUTE || stone.defines.WATER) {
    throw new TypeError('Expected painted water and a stone material with a surfaceTag attribute');
  }
  if (stone.uniforms.pondEnabled || original.uniforms.pondEnabled) throw new Error('Pond already bound');
  if (!Number.isInteger(stoneTag) || stoneTag<0 || stoneTag>255) throw new RangeError('Invalid pond stone tag');
  if (options.ripples !== undefined && typeof options.ripples !== 'boolean') throw new TypeError('Invalid pond ripples');
  if (shoreProfile) {
    const {width,depth,level=0,scaleX=1,scaleZ=1} = shoreProfile;
    if (![width,depth,scaleX,scaleZ].every(n=>n>0 && Number.isFinite(n)) || !Number.isFinite(level)) {
      throw new RangeError('Invalid pond shore profile');
    }
  }
  const span = bounds.getSize(new Vector3());
  if (!(span.x>0 && span.y>0 && span.z>0 && Number.isFinite(span.lengthSq()))) throw new RangeError('Invalid pond bounds');
  const lights = Array.from(new Set(options.lights));
  if (lights.length>PIXEL_LIGHT_LIMIT) throw new RangeError(`At most ${PIXEL_LIGHT_LIMIT} pond lights`);
  const slots = Math.max(1,lights.length);
  const map = createPondMap(bounds,terrain,crown);
  const river = options.flow && createRiverFlow(options.flow,map.texture,map.region);
  const region = {
    pondMap:{value:map.texture}, pondRegion:{value:map.region}, pondLevel:{value:0},
  };
  const uniforms = {
    ...region, pondEnabled:{value:false}, pondStone:{value:stoneTag}, pondDay:{value:0},
    pondWet:{value:0}, pondRain:{value:0}, pondReflection:{value:0},
    deepWater:{value:new Color()}, shoals:{value:new Color()}, pondSky:{value:new Color()}, waves:{value:new Vector3()},
    sourceCount:{value:0}, sourcePos:{value:Array.from({length:slots},()=>new Vector3())},
    sourceRGB:{value:Array.from({length:slots},()=>new Color())},
    boxMin:{value:blockers.map(box=>box.min)}, boxMax:{value:blockers.map(box=>box.max)},
  };
  const ripples = options.ripples && {
    ray: new Raycaster(new Vector3(),new Vector3(0,-1,0)), intersections: [] as Intersection[],
    pondContactCount:{value:0}, pondContacts:{value:new Float32Array(PIXEL_POND_CONTACT_LIMIT*4)}, next:0,
  };
  function clearContacts() {
    if (ripples) ripples.next = ripples.pondContactCount.value = 0;
  }
  function contact({x,z,time,strength}: PixelPondContact) {
    if (!ripples || disposed || !uniforms.pondEnabled.value) return false;
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(time) || !Number.isFinite(Math.fround(time))
      || !Number.isFinite(strength) || strength<0 || strength>1) throw new RangeError('Invalid pond contact');
    const level = region.pondLevel.value;
    if (!strength || (terrain.heightAt(x,z) ?? Infinity)>=level) return false;
    // Terrain can extend beyond, or underneath holes in, this particular water mesh.
    const {ray,intersections,pondContactCount,pondContacts,next} = ripples;
    ray.ray.origin.set(x,level+1,z);
    surface.raycast(ray,intersections);
    if (!intersections.length) return false;
    intersections.length = 0;
    const data = pondContacts.value, i = next*4;
    data[i] = x; data[i+1] = z; data[i+2] = time; data[i+3] = strength;
    ripples.next = (next+1)%PIXEL_POND_CONTACT_LIMIT;
    if (pondContactCount.value<PIXEL_POND_CONTACT_LIMIT) pondContactCount.value++;
    return true;
  }
  const rainRange = {value:new Vector2()};
  const origin = new Vector3(), lift = new Vector3();
  function publishLevel(level: number) {
    region.pondLevel.value = level;
    rainRange.value.set(Math.max(bounds.min.y,level),bounds.max.y);
  }
  function setLevel(level: number) {
    if (disposed) throw new Error('Pond has been disposed');
    if (!Number.isFinite(level) || !Number.isFinite(Math.fround(level))) throw new RangeError('Invalid pond level');
    if (level===region.pondLevel.value) return;
    surface.position.copy(origin).addScaledVector(lift,level-map.level.value);
    if (!surface.matrixAutoUpdate) surface.matrix.setPosition(surface.position);
    if (!surface.matrixWorldAutoUpdate) surface.matrixWorld.elements[13] += level-region.pondLevel.value;
    surface.updateWorldMatrix(false,false);
    publishLevel(level);
  }
  function refreshFlow() {
    if (disposed) throw new Error('Pond has been disposed');
    river?.rebuild(Math.max(map.level.value,region.pondLevel.value));
  }
  function rebuild() {
    surface.updateWorldMatrix(true,false);
    const pos = surface.geometry.getAttribute('position');
    let low = Infinity, high = -Infinity;
    for (let i=0; i<pos.count; i++) {
      lift.fromBufferAttribute(pos,i).applyMatrix4(surface.matrixWorld);
      low = Math.min(low,lift.y);
      high = Math.max(high,lift.y);
    }
    const level = (low+high)/2;
    if (!Number.isFinite(level) || high-low>.0001) throw new RangeError('Pond surface must be horizontal');
    // Cache a world metre of vertical travel in parent space. Measure from
    // the plane itself, since a mesh's local origin may be off its surface.
    origin.setFromMatrixPosition(surface.matrix);
    lift.set(0,1,0);
    if (surface.parent) {
      lift.setFromMatrixPosition(surface.matrixWorld);
      lift.y++;
      surface.parent.worldToLocal(lift).sub(origin);
    }
    publishLevel(level);
    map.rebuild(level);
    river?.rebuild(level);
    clearContacts();
  }
  rebuild();

  // The original paint can still be used by other water meshes. Share its live
  // clock, maps and ink, keeping the new shader local to this plane.
  const water = world.paint({water:true,vertexColors:original.vertexColors});
  water.side = original.side;
  water.defines = river ? {...original.defines,RIVER:1} : original.defines;
  if (shoreProfile) water.defines = {...water.defines,QUADRATIC_SHORE:1};
  water.vertexShader = original.vertexShader;
  water.fragmentShader = pondShader(original.fragmentShader,slots,blockers.length,ripples ? PIXEL_POND_CONTACT_LIMIT : 0);
  water.uniforms = {...original.uniforms,...uniforms,pondShoreLevel:map.level};
  if (shoreProfile) {
    const {width,depth,level=map.level.value,scaleX=1,scaleZ=1} = shoreProfile;
    water.uniforms.shoreProfile = {value:new Vector3(width,depth,level)};
    water.uniforms.shoreScale = {value:new Vector2(scaleX,scaleZ)};
  }
  if (river && options.flow) {
    const flow = options.flow;
    water.uniforms.riverMap = {value:river.texture};
    water.uniforms.riverDepth = {get value() { return flow.enabled===false ? 0 : flow.depth; }};
  }
  if (ripples) {
    water.uniforms.pondContactCount = ripples.pondContactCount;
    water.uniforms.pondContacts = ripples.pondContacts;
  }
  const stoneShader = stone.fragmentShader, stoneUniforms = stone.uniforms;
  stone.fragmentShader = pondShader(stoneShader,slots,blockers.length);
  stone.uniforms = {...stoneUniforms,...uniforms};
  stone.needsUpdate = true;

  const drops = Math.min(16384,Math.ceil(span.x*span.z*1.4));
  const shower = world.paint({ink:0,doubleSided:true});
  shower.vertexShader = rainVertex;
  shower.fragmentShader = rainFragment;
  Object.assign(shower.uniforms,region,{rainRange});
  const rain = new Mesh(rainGeometry(2*drops),shower);
  rain.frustumCulled = false;
  rain.visible = false;
  world.scene.add(rain);

  let disposed = false;
  function apply(settings: PixelPondSettings) {
    if (disposed) throw new Error('Pond has been disposed');
    validatePixelPondSettings(settings);
    const {enabled,weather:key} = settings, palette = weather[key];
    surface.material = enabled ? water : original;
    uniforms.pondEnabled.value = enabled;
    if (!enabled) clearContacts();
    uniforms.pondReflection.value = enabled ? settings.reflection : 0;
    uniforms.pondWet.value = enabled && key!=='sun' ? settings.wetness : 0;
    uniforms.pondRain.value = enabled && (key==='rain' || key==='night') ? settings.rain : 0;
    uniforms.pondDay.value = pixelWeatherDaylight[key];
    uniforms.deepWater.value.setHex(palette.water).convertLinearToSRGB();
    uniforms.shoals.value.setHex(palette.edge).convertLinearToSRGB();
    uniforms.pondSky.value.setHex(palette.sky).convertLinearToSRGB();
    uniforms.waves.value.copy(palette.waves);
    rain.geometry.instanceCount = Math.round(drops*uniforms.pondRain.value);
    rain.visible = rain.geometry.instanceCount>0;
  }
  function update() {
    const {lighting} = world;
    let count = 0;
    if (uniforms.pondReflection.value>0 || uniforms.pondWet.value>0) {
      for (let i=0; i<lights.length; i++) {
        const light = lights[i]!;
        if (!lighting.lights.includes(light)) continue;
        const rgb = pixelLightColor(lighting,light,uniforms.sourceRGB.value[count]!);
        if (!(rgb.r || rgb.g || rgb.b)) continue;
        uniforms.sourcePos.value[count++]!.set(light.x,light.y,light.z);
      }
    }
    uniforms.sourceCount.value = count;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    bindings.delete(pond);
    original.removeEventListener('dispose',dispose);
    stone.removeEventListener('dispose',dispose);
    if (surface.material===water) surface.material = original;
    stone.fragmentShader = stoneShader;
    stone.uniforms = stoneUniforms;
    stone.needsUpdate = true;
    // world.dispose clears the scene and releases its geometry before paints.
    if (rain.parent) {
      rain.removeFromParent();
      rain.geometry.dispose();
    }
    shower.dispose();
    water.dispose();
    map.texture.dispose();
    river?.texture.dispose();
  }
  original.addEventListener('dispose',dispose);
  stone.addEventListener('dispose',dispose);
  const pond: PixelPond = {
    get level() { return region.pondLevel.value; },
    setLevel,apply,contact,clearContacts,update,rebuild,refreshCrown:map.refreshCrown,refreshFlow,dispose,
  };
  bindings.set(pond,{scene:world.scene,surface,material:water,uniforms:water.uniforms,lightCount:slots,blockerCount:blockers.length});
  return pond;
}
