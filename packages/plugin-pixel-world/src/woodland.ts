import { Color, DataTexture, LinearFilter, Vector4, type Vector3 } from 'three';
import { validateBrassHighlight, validateWoodlandStyle } from './look';
import type { PixelPaint } from './material';
import type { PixelTerrain } from './terrainMesh';
import type { PixelPlanting } from './vegetation';
import { woodlandCrown } from './woodlandCrown';
import { woodlandAir, woodlandTag } from './woodlandRamp';

export interface PixelWoodland {
  readonly style?: 'ember';
  /** Change material response and grading on the next draw. Lighting stays under caller control. */
  setStyle(style: 'ember' | undefined): void;
  /** Only the extra reflections on surfaces marked woodlandTag.brassRing, from 0 to 1. */
  readonly brassHighlight: number;
  setBrassHighlight(value: number): void;
  /** Bind one terrain for grass roots and reflected light. Reuse for all its vegetation tiles. */
  planting(terrain: PixelTerrain): PixelPlanting;
}

// One half-metre texel per patch in the 44 m example. Store linear albedo and
// height (-2 to 6 m), not sunlight: direction, clouds and occlusion remain live.
const size = 88;

export function createWoodland(paint: PixelPaint, initialHighlight: number, style?: 'ember') {
  const brassHighlight = { value: initialHighlight };
  const meadow = { value: null as DataTexture | null };
  const bounds = new Vector4();
  let terrain: PixelTerrain | undefined;
  let planting: PixelPlanting | undefined;
  let bakedGeometry: number | undefined;
  const hit = { firstVertex: 0, u: 0, v: 0 };
  const tint = new Color();

  // Sample the exact top triangle even on a split bank. Never cache vertex
  // arrays: rebuilding a terrain replaces both the surface and its geometry.
  function root(x: number, z: number, color: Color, normal?: Vector3) {
    const height = terrain!.heightAt(x, z, hit);
    if (height === undefined) throw new RangeError('Woodland sample outside the planted terrain');
    const { firstVertex, u, v } = hit, w = 1 - u - v, j = firstVertex * 3;
    const attributes = terrain!.mesh.geometry.attributes, c = attributes.color!.array;
    color.setRGB(
      w*c[j]! + u*c[j+3]! + v*c[j+6]!,
      w*c[j+1]! + u*c[j+4]! + v*c[j+7]!,
      w*c[j+2]! + u*c[j+5]! + v*c[j+8]!,
    );
    normal?.fromArray(attributes.normal!.array, j);
    return height;
  }

  function update() {
    if (!terrain || bakedGeometry === terrain.mesh.geometry.id) return;
    const texture = meadow.value!, pixels = texture.image.data as Uint8Array;
    const { min, max } = terrain.mesh.geometry.boundingBox!;
    const width = max.x - min.x, depth = max.z - min.z;
    bounds.set((min.x + max.x) / 2, (min.z + max.z) / 2, width, depth);
    let i = 0;
    for (let row = 0; row < size; row++) {
      const z = min.z + (row + .5) * depth / size;
      for (let col = 0; col < size; col++) {
        const height = root(min.x + (col + .5) * width / size, z, tint);
        pixels[i++] = Math.round(255 * tint.r);
        pixels[i++] = Math.round(255 * tint.g);
        pixels[i++] = Math.round(255 * tint.b);
        pixels[i++] = Math.round(255 * Math.max(0, Math.min(1, (height + 2) / 8)));
      }
    }
    texture.needsUpdate = true;
    bakedGeometry = terrain.mesh.geometry.id;
  }

  const controller: PixelWoodland = {
    get style() { return style; },
    setStyle(value) {
      validateWoodlandStyle(value);
      style = value;
    },
    get brassHighlight() { return brassHighlight.value; },
    setBrassHighlight(value) {
      validateBrassHighlight(value);
      brassHighlight.value = value;
    },
    planting(ground) {
      if (planting) {
        if (terrain !== ground) throw new Error('Only one woodland terrain per world is supported');
        return planting;
      }
      terrain = ground;
      const texture = new DataTexture(new Uint8Array(size * size * 4), size, size);
      texture.magFilter = texture.minFilter = LinearFilter;
      meadow.value = texture;
      const grass = paint({ wind: .12, grain: .23, ink: .16, doubleSided: true, surfaceTag: woodlandTag.meadow });
      grass.defines.ROOTED_GRASS = 1;
      ground.mesh.material.defines.SURFACE_TAG = woodlandTag.meadow;
      ground.mesh.material.needsUpdate = true;
      planting = { grass, root, leafTag: woodlandTag.leaf, crown: woodlandCrown };
      return planting;
    },
  };
  return {
    controller, update,
    atmosphere: { glsl: woodlandAir, uniforms: { meadow, meadowBounds: { value: bounds }, brassHighlight } },
    dispose() {
      meadow.value?.dispose();
      meadow.value = null;
      terrain = undefined;
      planting = undefined;
    },
  };
}
