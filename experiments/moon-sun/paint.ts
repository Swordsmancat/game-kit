import type { Color, Vector3 } from 'three';
import { createPixelWorld, type PixelTerrain, type PixelWorld } from '@game-kit/plugin-pixel-world';
import { createGrove, groveView } from '../../packages/plugin-pixel-world/example/grove';
import { valleyTag } from '../../packages/plugin-pixel-world/example/valley';
import { crownStudy } from './crowns';
import { makeAir, meadowTag, woodlandRamp } from './daybreak';
import type { Version } from './route';

// The deferred pass already works in display RGB. Leave local lights, outlines,
// occlusion, emission and the final grade to the existing pass after this ramp.
export const studyRamp = /* glsl */ `
vec3 surfaceRamp(int tag, vec3 rgb, vec3 base, vec3 n, float direct, float sky, float crease) {
  if (tag == ${valleyTag.stone}) {
    float value = dot(base,vec3(.3,.58,.12));
    vec3 violet = mix(vec3(.23,.22,.41),vec3(.56,.46,.64),daylight)*skyTint;
    vec3 chalk = mix(vec3(.47,.56,.79),vec3(1.16,1.02,.77),daylight)*sunTint;
    vec3 stone = mix(violet*(.72+.4*sky),chalk,smoothstep(.0,.8,direct));
    return mix(rgb,stone*(.14+.88*value),.83);
  }
  if (tag == ${valleyTag.brass}) {
    vec3 copper = mix(vec3(.25,.11,.15),vec3(.53,.245,.105),daylight)*skyTint;
    vec3 gold = mix(vec3(.52,.38,.27),vec3(1.,.78,.26),daylight)*sunTint;
    vec3 metal = mix(copper,gold,smoothstep(.0,.72,direct)+.18*sky*(1.-direct))*(.64+.4*base.r);
    // A narrow sun reflection across the curved rings, and short lit corners on the caps.
    float glint = smoothstep(.945,.99,dot(n,normalize(sun+toCamera)));
    float flash = max(glint,crease*.65)*step(.38,direct)*daylight;
    return mix(rgb,metal,.88)+vec3(.57,.51,.32)*flash*sunTint;
  }
  if (tag == ${valleyTag.leaf}) {
    // Keep each crown's own value pattern, grouping its shade into two jade planes.
    vec3 deep = mix(vec3(.04,.095,.18),vec3(.065,.235,.255),daylight);
    vec3 jade = mix(vec3(.07,.205,.235),vec3(.12,.45,.355),daylight);
    vec3 canopy = mix(deep,jade,sky)*skyTint;
    vec3 olive = mix(vec3(.125,.275,.31),vec3(.36,.64,.285),daylight);
    vec3 lime = mix(vec3(.235,.385,.36),vec3(.81,.865,.31),daylight);
    vec3 leaf = mix(canopy,mix(olive,lime,smoothstep(.35,1.,direct))*sunTint,smoothstep(.0,.5,direct));
    return mix(rgb,leaf*(.49+.73*base.g),.84);
  }
  return rgb;
}`;

export function studyPlanting(world: PixelWorld, variant: 1 | 2 | 3, air?: ReturnType<typeof makeAir>) {
  return (terrain: PixelTerrain) => {
    const grass = world.paint({wind:.12, grain:.23, ink:.16, doubleSided:true});
    grass.defines.ROOTED_GRASS = 1;
    const hit = {firstVertex:0, u:0, v:0};
    // Use the exact triangle under the grass and indirect-light samples, including
    // on the steep banks. Vertex colours are still linear here.
    function root(x: number, z: number, tint: Color, normal?: Vector3) {
      const height = terrain.heightAt(x,z,hit)!;
      const {firstVertex:i, u, v} = hit, w = 1-u-v;
      const {color, normal:faces} = terrain.mesh.geometry.attributes;
      const c = color!.array, j = i*3;
      tint.setRGB(
        w*c[j]! + u*c[j+3]! + v*c[j+6]!,
        w*c[j+1]! + u*c[j+4]! + v*c[j+7]!,
        w*c[j+2]! + u*c[j+5]! + v*c[j+8]!,
      );
      normal?.fromArray(faces!.array, j);
      return height;
    }
    if (air) {
      grass.defines.SURFACE_TAG = meadowTag;
      terrain.mesh.material.defines.SURFACE_TAG = meadowTag;
      air.bake(root);
      terrain.mesh.material.addEventListener('dispose',air.dispose);
    }
    return {grass, root, leafTag: variant >= 2 ? valleyTag.leaf : undefined,
      ...(variant === 3 ? crownStudy : undefined)};
  };
}

/** The interactive viewer and recording must share the exact same paint and clock. */
export function openStudy(host: HTMLElement, variant: Version) {
  const atmosphere = variant === 3 ? makeAir() : undefined;
  const surfaceRamp = variant === 3 ? woodlandRamp : variant === 2 ? studyRamp : undefined;
  const world = createPixelWorld({host,view:groveView,surfaceRamp,atmosphere});
  try {
    const plant = variant === 0 ? undefined : studyPlanting(world,variant,atmosphere);
    return {world, grove:createGrove(world,plant), variant};
  }
  catch (error) { world.dispose(); throw error; }
}
