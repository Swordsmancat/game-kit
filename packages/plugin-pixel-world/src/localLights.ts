import { Color, type BufferGeometry, type Mesh, type ShaderMaterial } from 'three';
import type { PixelLight } from './lighting';
import {
  validatePixelPondLook, validatePixelWoodlandLook, validatePixelWoodlandLookV2, validatePixelWorldLook,
  type PixelPondLook, type PixelWoodlandLook, type PixelWoodlandLookV2, type PixelWorldLook,
} from './look';
import type { PixelWorld } from './world';

export interface PixelLightFixture {
  id: string;
  /** Keep the same live source in lighting.lights. Its pose, flicker and radius stay game-owned. */
  light: PixelLight;
  /** Entire meshes painted by this world. Separate unrelated parts of a batch before binding. */
  emitters?: readonly Mesh<BufferGeometry, ShaderMaterial>[];
}

export interface PixelLocalLight {
  id: string;
  power: boolean;
  /** Multiplier in display RGB. White preserves the authored colour. */
  tint: string;
  intensity: number;
}

export interface PixelLocalLightLook {
  kind: 'pixel-world/local-lights-v1';
  base: PixelWorldLook | PixelWoodlandLook | PixelWoodlandLookV2 | PixelPondLook;
  lights: PixelLocalLight[];
  /** Editor locks preserve the current local settings, including an already edited fixture. */
  protect: string[];
}

const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
function validateIds(ids: readonly string[]) {
  const seen = new Set<string>();
  for (const id of ids) {
    if (typeof id !== 'string' || !idPattern.test(id)) throw new TypeError('Invalid fixture id');
    if (seen.has(id)) throw new Error(`Duplicate fixture id: ${id}`);
    seen.add(id);
  }
  return seen;
}

function validateLights(input: unknown, ids: ReadonlySet<string>): asserts input is PixelLocalLight[] {
  if (!Array.isArray(input)) throw new TypeError('Expected a lights array');
  const seen = new Set<string>();
  for (const item of input) {
    if (!ids.has(item?.id)) throw new Error(`Unknown fixture id: ${item?.id}`);
    const { id, power, tint, intensity } = item;
    if (seen.has(id)) throw new Error(`Duplicate fixture id: ${id}`);
    seen.add(id);
    if (Object.keys(item).some(key => key !== 'id' && key !== 'power' && key !== 'tint' && key !== 'intensity')) {
      throw new TypeError(`Unknown local light property: ${id}`);
    }
    if (typeof power !== 'boolean') throw new TypeError(`Invalid power: ${id}`);
    if (typeof tint !== 'string' || !/^#[a-f0-9]{6}$/i.test(tint)) throw new TypeError(`Invalid tint: ${id}`);
    if (!Number.isFinite(intensity) || intensity < 0 || intensity > 2) throw new RangeError(`Invalid intensity: ${id}`);
  }
}

/** Supplying the previous look also guards locked fixtures when accepting an edited file. */
export function validatePixelLocalLightLook(input: unknown, fixtureIds: readonly string[], previous?: PixelLocalLightLook): asserts input is PixelLocalLightLook {
  const look = input as PixelLocalLightLook;
  if (look?.kind !== 'pixel-world/local-lights-v1') throw new TypeError('Expected a pixel-world/local-lights-v1 look');
  for (const key of Object.keys(look)) {
    if (key !== 'kind' && key !== 'base' && key !== 'lights' && key !== 'protect') throw new TypeError(`Unknown local look property: ${key}`);
  }
  if (look.base?.kind === 'pixel-world/pond-v1') validatePixelPondLook(look.base);
  else if (look.base?.kind === 'pixel-world/woodland-v2') validatePixelWoodlandLookV2(look.base);
  else if (look.base?.kind === 'pixel-world/woodland-v1') validatePixelWoodlandLook(look.base);
  else validatePixelWorldLook(look.base);
  const ids = validateIds(fixtureIds);
  validateLights(look.lights, ids);
  if (!Array.isArray(look.protect)) throw new TypeError('Expected a protect array');
  const locks = validateIds(look.protect);
  for (const id of locks) if (!ids.has(id)) throw new Error(`Unknown protected fixture: ${id}`);
  if (!previous) return;
  for (const id of previous.protect) {
    const a = previous.lights.find(light => light.id === id), b = look.lights.find(light => light.id === id);
    if (!locks.has(id) || (a?.power ?? true) !== (b?.power ?? true) || (a?.intensity ?? 1) !== (b?.intensity ?? 1) ||
        (a?.tint ?? '#ffffff').toLowerCase() !== (b?.tint ?? '#ffffff').toLowerCase()) throw new Error(`Protected fixture: ${id}`);
  }
}

/** Bind once, then replace the sparse list when the look changes. No animation state is copied. */
export function createPixelLocalLights(world: Pick<PixelWorld, 'lighting' | 'paint'>, fixtures: readonly PixelLightFixture[]) {
  const { lighting, paint } = world;
  if (lighting.localLights) throw new Error('Local lights already bound');
  const ids = validateIds(fixtures.map(fixture => fixture.id));
  const sources = new Set<PixelLight>(), meshes = new Set<Mesh>();
  for (const { id, light, emitters } of fixtures) {
    if (sources.has(light)) throw new Error(`Duplicate light source: ${id}`);
    sources.add(light);
    for (const mesh of emitters ?? []) {
      if (meshes.has(mesh)) throw new Error(`Duplicate emitter: ${id}`);
      if (!mesh.material.uniforms?.tint?.value?.isColor || !mesh.material.uniforms.glow) throw new TypeError(`Expected a painted emitter: ${id}`);
      meshes.add(mesh);
    }
  }
  const gains = new Map<PixelLight, Color>();
  const materials = new Map<ShaderMaterial, string>();
  const bindings = fixtures.map(({ id, light, emitters = [] }) => {
    // Reuse the geometry, textures and live clock uniforms. Only tint and glow belong to this fixture.
    const copies = new Map<ShaderMaterial, ShaderMaterial>();
    const parts = emitters.map(mesh => {
      const source = mesh.material;
      let material = copies.get(source);
      if (!material) {
        material = paint({ vertexColors:source.vertexColors });
        material.side = source.side;
        material.defines = source.defines;
        material.uniforms = { ...source.uniforms, tint:{ value:source.uniforms.tint!.value.clone() }, glow:{ value:source.uniforms.glow!.value } };
        copies.set(source, material);
        materials.set(material, id);
      }
      mesh.material = material;
      return { mesh, source };
    });
    return { id, light, copies, parts, gain:new Color() };
  });
  const localLights = { gains, emitters:materials };
  lighting.localLights = localLights;
  const filter = new Color();
  function apply(input: unknown) {
    if (lighting.localLights !== localLights) throw new Error('Local lights have been disposed');
    validateLights(input, ids);
    for (const { id, light, copies, gain } of bindings) {
      const edit = input.find(item => item.id === id);
      const strength = edit?.power === false ? 0 : edit?.intensity ?? 1;
      const hex = edit ? parseInt(edit.tint.slice(1), 16) : 0xffffff;
      if (strength === 1 && hex === 0xffffff) {
        if (!gains.delete(light)) continue;
      } else {
        gain.setRGB((hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255).multiplyScalar(strength);
        gains.set(light, gain);
      }
      // Extinguished glass still receives scene lighting. Above unity, brighten the glass as well as the spill.
      const brightness = .16 + .84 * strength;
      filter.setHex(hex).multiplyScalar(brightness * brightness);
      for (const [source, material] of copies) {
        material.uniforms.tint!.value.copy(source.uniforms.tint!.value).multiply(filter);
        material.uniforms.glow!.value = Math.min(1, source.uniforms.glow!.value * strength);
      }
    }
  }
  function dispose() {
    if (lighting.localLights !== localLights) return;
    delete lighting.localLights;
    for (const { parts } of bindings) for (const { mesh, source } of parts) mesh.material = source;
    for (const material of materials.keys()) material.dispose();
    materials.clear();
  }
  return { apply, dispose };
}
