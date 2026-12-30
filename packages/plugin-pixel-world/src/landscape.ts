import { Box3, Mesh, PlaneGeometry, Vector3, type ShaderMaterial } from 'three';
import { PIXEL_LIGHT_LIMIT } from './lighting';
import { createPixelLocalLights, type PixelLightFixture } from './localLights';
import { validatePixelPondLook, type PixelPondWeather } from './look';
import { createPixelPond } from './pond';
import { createPixelTerrain, type PixelTerrain, type PixelTerrainField, type PixelTerrainOptions } from './terrainMesh';
import { createPixelCrownCutout, createPixelGrove, type PixelPlanting } from './vegetation';
import type { PixelGroveOptions } from './vegetationSeed';
import { applyPixelWeather, createPixelWeather, type PixelWeather } from './weather';
import { woodlandTag } from './woodlandRamp';
import type { PixelWorld } from './world';

export interface PixelLandscapeSite {
  readonly terrain: PixelTerrain;
  /** Shared by tagged stone meshes so they receive the same wet highlights. */
  readonly masonry: ShaderMaterial;
}

export interface PixelLandscapeOptions {
  terrain: PixelTerrainOptions | PixelTerrainField;
  vegetation?: Omit<PixelGroveOptions, 'heightAt' | 'bounds'> & {
    bounds?: PixelGroveOptions['bounds'];
    crown?: PixelPlanting['crown'];
  };
  /** One horizontal water table. The rendered terrain defines every exposed shore. */
  water?: { level: number; ripples?: boolean; rainHeight?: number };
  weather?: PixelPondWeather | PixelWeather;
  /** Place project scenery after sampling the terrain and before binding lights and reflections. */
  build?(site: PixelLandscapeSite): { fixtures?: readonly PixelLightFixture[]; blockers?: readonly Box3[] } | void;
}

/** One static layout per fresh woodland world. The world owns the scene and all GPU resources. */
export function createPixelLandscape(world: PixelWorld, options: PixelLandscapeOptions) {
  const { woodland, scene, paint, lighting } = world;
  if (!woodland) throw new Error('Pixel landscape requires woodland');
  if (lighting.localLights || lighting.lights.length) throw new Error('Bind landscape lights through build()');
  const { vegetation, water, weather = 'sun' } = options;
  if (water && !Number.isFinite(water.level)) throw new RangeError('Invalid water level');
  const terrain = createPixelTerrain(options.terrain, paint);
  scene.add(terrain.mesh);
  const { min, max } = terrain.mesh.geometry.boundingBox!;
  const bounds = { minX: min.x, maxX: max.x, minZ: min.z, maxZ: max.z };
  const cutout = vegetation && createPixelCrownCutout(world, terrain);
  const planting = cutout?.planting ?? woodland.planting(terrain);
  let crown: Mesh | undefined;
  if (vegetation) {
    const grove = createPixelGrove({ ...vegetation, bounds: vegetation.bounds ?? bounds,
      heightAt(x,z) {
        const y = terrain.heightAt(x,z);
        return water && y !== undefined && y <= water.level ? undefined : y;
      },
    }, paint, vegetation.crown ? { ...planting, crown: vegetation.crown } : planting);
    scene.add(grove);
    crown = grove.children.find((node): node is Mesh => node instanceof Mesh && node.geometry.hasAttribute('crownMask'));
  }
  const masonry = paint({ vertexColors: true, surfaceTag: 'attribute', grain: .42, ink: .61 });
  const { fixtures = [], blockers = [] } = options.build?.({ terrain, masonry }) ?? {};
  if (fixtures.length > PIXEL_LIGHT_LIMIT) throw new RangeError(`At most ${PIXEL_LIGHT_LIMIT} landscape lights`);
  const locals = createPixelLocalLights(world, fixtures);
  const lights = fixtures.map(fixture => fixture.light);
  lighting.lights = lights;

  function bindWater({ level, ripples, rainHeight = 9 }: NonNullable<PixelLandscapeOptions['water']>) {
    const surface = new Mesh(new PlaneGeometry(max.x-min.x, max.z-min.z).rotateX(-Math.PI/2),
      paint({ color: 0x339798, water: true, ink: .35, surfaceTag: woodlandTag.water }));
    surface.position.set((min.x+max.x)/2, level, (min.z+max.z)/2);
    scene.add(surface);
    return createPixelPond(world, { terrain, crown, surface, stone: masonry, stoneTag: woodlandTag.stone,
      lights, blockers, ripples, bounds: new Box3(new Vector3(min.x,level,min.z), new Vector3(max.x,level+rainHeight,max.z)) });
  }
  const pond = water && bindWater(water);
  function setWeather(value: PixelPondWeather | PixelWeather) {
    applyPixelWeather(world, typeof value === 'string' ? createPixelWeather(value) : value, pond);
  }
  setWeather(weather);

  // Only transfer the look. The project's geometry, density, lamp IDs and camera stay local.
  function applyLook(input: unknown) {
    validatePixelPondLook(input);
    const { lighting, pond: settings, style, brassHighlight } = input;
    const { wind } = createPixelWeather(settings.weather);
    applyPixelWeather(world, { lighting, pond: settings, wind }, pond);
    woodland!.setStyle(style);
    woodland!.setBrassHighlight(brassHighlight);
  }
  function render(time: number) {
    pond?.update();
    world.render(time);
  }
  return { terrain, masonry, cutout, pond, fixtures, locals, setWeather, applyLook, render };
}
