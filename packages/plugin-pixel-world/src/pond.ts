import { Rng } from '@game-kit/core';
import {
  Color, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector2, Vector3,
  type Box3, type BufferGeometry, type ShaderMaterial,
} from 'three';
import { PIXEL_LIGHT_LIMIT, pixelLightColor, type PixelLight } from './lighting';
import { validatePixelPondSettings, type PixelPondSettings } from './look';
import { createPondMap } from './pondMap';
import { pondShader, rainFragment, rainVertex } from './pondShader';
import type { PixelTerrain } from './terrainMesh';
import type { PixelWorld } from './world';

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
}

export interface PixelPond {
  apply(settings: PixelPondSettings): void;
  /** After posing the lights and assigning lighting.lights, before world.render(). */
  update(): void;
  /** After moving the plane or editing terrain, crowns or blocker geometry. */
  rebuild(): void;
  dispose(): void;
}

const weather = {
  sun:   {day:.97,water:0x137b93,edge:0x64d6ab,sky:0xfffabb,waves:new Vector3(1.09,.28,.95)},
  rain:  {day:.36,water:0x1f5674,edge:0x3d918a,sky:0x9dd8dc,waves:new Vector3(1.8,.79,.25)},
  after: {day:.73,water:0x15668b,edge:0x43c0a6,sky:0xffd381,waves:new Vector3(.91,.21,.74)},
  night: {day:0,water:0x132454,edge:0x166781,sky:0x75c5d7,waves:new Vector3(1.46,.54,.17)},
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

/** Bind once per stone paint. Calling apply changes the weather without rebuilding the bank. */
export function createPixelPond(world: Pick<PixelWorld,'paint'|'scene'|'lighting'>, options: PixelPondOptions): PixelPond {
  const {surface,stone,stoneTag,terrain,crown,bounds,blockers} = options;
  const original = surface.material;
  if (!original.defines.WATER || !stone.defines.TAG_ATTRIBUTE || stone.defines.WATER) {
    throw new TypeError('Expected painted water and a stone material with a surfaceTag attribute');
  }
  if (stone.uniforms.pondEnabled || original.uniforms.pondEnabled) throw new Error('Pond already bound');
  if (!Number.isInteger(stoneTag) || stoneTag<0 || stoneTag>255) throw new RangeError('Invalid pond stone tag');
  const span = bounds.getSize(new Vector3());
  if (!(span.x>0 && span.y>0 && span.z>0 && Number.isFinite(span.lengthSq()))) throw new RangeError('Invalid pond bounds');
  const lights = Array.from(new Set(options.lights));
  if (lights.length>PIXEL_LIGHT_LIMIT) throw new RangeError(`At most ${PIXEL_LIGHT_LIMIT} pond lights`);
  const slots = Math.max(1,lights.length);
  const map = createPondMap(bounds,terrain,crown);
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
  const rainRange = {value:new Vector2()};
  function rebuild() {
    surface.updateWorldMatrix(true,false);
    const pos = surface.geometry.getAttribute('position');
    const point = new Vector3().fromBufferAttribute(pos,0).applyMatrix4(surface.matrixWorld);
    const level = point.y;
    for (let i=1; i<pos.count; i++) {
      point.fromBufferAttribute(pos,i).applyMatrix4(surface.matrixWorld);
      if (Math.abs(point.y-level)>.0001) throw new RangeError('Pond surface must be horizontal');
    }
    region.pondLevel.value = level;
    rainRange.value.set(Math.max(bounds.min.y,level),bounds.max.y);
    map.rebuild(level);
  }
  rebuild();

  // The original paint can still be used by other water meshes. Share its live
  // clock, maps and ink, keeping the new shader local to this plane.
  const water = world.paint({water:true,vertexColors:original.vertexColors});
  water.side = original.side;
  water.defines = original.defines;
  water.vertexShader = original.vertexShader;
  water.fragmentShader = pondShader(original.fragmentShader,slots,blockers.length);
  water.uniforms = {...original.uniforms,...uniforms};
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
    uniforms.pondReflection.value = enabled ? settings.reflection : 0;
    uniforms.pondWet.value = enabled && key!=='sun' ? settings.wetness : 0;
    uniforms.pondRain.value = enabled && (key==='rain' || key==='night') ? settings.rain : 0;
    uniforms.pondDay.value = palette.day;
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
  }
  original.addEventListener('dispose',dispose);
  stone.addEventListener('dispose',dispose);
  return {apply,update,rebuild,dispose};
}
