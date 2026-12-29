import { mixSeed, Rng } from '@game-kit/core';
import {
  BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, Vector3, Vector4,
  type ShaderMaterial, type Vector3Like,
} from 'three';
import type { PixelPaint } from './material';
import type { PixelTerrain } from './terrainMesh';
import type { PixelWorld } from './world';
import { samplePixelGrass, type PixelGroveOptions, type PixelGroveTree } from './vegetationSeed';

const TAU = 2 * Math.PI;
const random = (rng: Rng) => rng.nextU32() / 0x100000000;
const colors = (...hex: number[]) => hex.map(value => new Color(value));
const bark = colors(0x433345, 0x62454a, 0x735744, 0x8b7646);
const summer = colors(0x33715e, 0x418964, 0x75b458, 0x97c550, 0xb9cf54);
const meadow = colors(0x75b162, 0x88bd59, 0x93bf53, 0xb6cb60);
const blades = colors(0x68a5a9, 0xc5eecc, 0xffffff);
const petals = colors(0xfff5c9, 0xff973c, 0xc1a4ff);
const pollen = new Color(0xffce49);

function crownColors(color?: number): Color[] {
  if (color === undefined) return summer;
  const mid = new Color(color);
  const shade = new Color(0x452943), sun = new Color(0xffdf68);
  return [mid.clone().lerp(shade, 0.78), mid.clone().lerp(shade, 0.46), mid,
    mid.clone().lerp(sun, 0.26), mid.clone().lerp(sun, 0.58)];
}

/** Bake local coordinates into one indexed mesh, retaining the authored normal field. */
class Batch {
  readonly origin = new Vector3();
  scale = 1;
  readonly indices: number[] = [];
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly sway: number[] = [];
  private readonly crownRanges?: number[];

  constructor(private readonly leafTag = 0) {
    if (leafTag) this.crownRanges = [];
  }

  get vertexCount() { return this.sway.length; }

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, color: Color, sway: number): number {
    this.positions.push(this.origin.x + x * this.scale, this.origin.y + y * this.scale, this.origin.z + z * this.scale);
    const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
    this.normals.push(nx / length, ny / length, nz / length);
    this.colors.push(color.r, color.g, color.b);
    return this.sway.push(sway) - 1;
  }

  /** Mark the vertices emitted since first, without a second draw or material. */
  tag(first: number, tag = this.leafTag): void {
    this.crownRanges?.push(first, this.vertexCount, tag);
  }

  limb(x: number, y: number, z: number, radius: number,
    tx: number, ty: number, tz: number, tip: number): void {
    // Horizontal sections join at bends and flatten into spreading buttress roots.
    let first = 0;
    for (let i = 0; i < 7; i++) {
      const dx = Math.cos(i * TAU / 7), dz = Math.sin(i * TAU / 7);
      const color = bark[(i * 3) % bark.length]!;
      const a = this.vertex(x + dx * radius, y, z + dz * radius, dx, 0.08, dz, color, 0);
      this.vertex(tx + dx * tip, ty, tz + dz * tip, dx, 0.08, dz, color, 0);
      if (i === 0) first = a;
      const b = i === 6 ? first : a + 2;
      this.indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }

  geometry(): BufferGeometry {
    const mesh = new BufferGeometry();
    mesh.setIndex(this.indices);
    mesh.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    mesh.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    mesh.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    mesh.setAttribute('sway', new Float32BufferAttribute(this.sway, 1));
    if (this.crownRanges) {
      const tags = new Uint8Array(this.vertexCount);
      for (let i = 0; i < this.crownRanges.length; i += 3) {
        tags.fill(this.crownRanges[i + 2]!, this.crownRanges[i], this.crownRanges[i + 1]);
      }
      mesh.setAttribute('surfaceTag', new BufferAttribute(tags, 1));
    }
    return mesh;
  }
}

function spray(batch: Batch, rng: Rng, x: number, y: number, z: number, yaw: number,
  rise: number, color: Color, sway: number): void {
  for (let i = -1; i <= 1; i++) {
    const angle = yaw + i * 0.94 + random(rng) * 0.32;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const length = 0.13 + random(rng) * 0.14, width = length * 0.32;
    const lift = length * (rise + random(rng) * 0.65 - 0.25);
    const mx = x + dx * length * 0.5, mz = z + dz * length * 0.5, my = y + lift * 0.62 + 0.02;
    const ny = 0.85 + rise;
    const a = batch.vertex(x, y, z, dx, ny, dz, color, sway);
    batch.vertex(mx - dz * width, my, mz + dx * width, dx, ny, dz, color, sway + 0.08);
    batch.vertex(x + dx * length, y + lift, z + dz * length, dx, ny, dz, color, sway + 0.16);
    batch.vertex(mx + dz * width, my, mz - dx * width, dx, ny, dz, color, sway + 0.08);
    batch.indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
  }
}

function crown(batch: Batch, rng: Rng, palette: Color[], x: number, y: number, z: number,
  radius: number, height: number): void {
  const level = y > 3.1 ? 1 : 0;
  const yaw = random(rng) * TAU, depth = radius * (0.83 + 0.3 * random(rng));
  const sway = y * 0.18;
  const bottom = batch.vertex(x, y - height, z, 0, -1, 0, palette[level]!, sway - 0.12);
  const top = batch.vertex(x, y + height, z, 0, 1, 0, palette[level + 3]!, sway + 0.12);
  const shell: number[] = [];
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 8; i++) {
      const angle = yaw + (i + row * 0.35 + random(rng) * 0.26) * TAU / 8;
      const dx = Math.cos(angle), dz = Math.sin(angle);
      const rise = (row - 1) * 0.61 + (random(rng) - 0.5) * 0.3;
      const reach = Math.sqrt(1 - rise * rise) * (0.85 + random(rng) * 0.27);
      const px = x + dx * radius * reach, py = y + rise * height, pz = z + dz * depth * reach;
      // Bias the field upward so a whole lobe catches light together across its facets.
      const weight = sway + rise * 0.12;
      shell.push(batch.vertex(px, py, pz, dx, rise * 1.65 + 0.35, dz, palette[level + row]!, weight));
      if (random(rng) < (row === 0 ? 0.29 : 0.68)) {
        const tint = Math.min(4, level + row + (rng.chance(22) ? 2 : 1));
        spray(batch, rng, px, py, pz, angle, rise * 0.65, palette[tint]!, weight);
      }
    }
  }
  // Custom-colour trees, bark, and flowers keep the original lighting.
  if (palette === summer) batch.tag(bottom);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    batch.indices.push(bottom, shell[i]!, shell[j]!, top, shell[j + 16]!, shell[i + 16]!);
    for (let row = 0; row < 16; row += 8) {
      const a = shell[i + row]!, b = shell[j + row]!, c = shell[i + row + 8]!, d = shell[j + row + 8]!;
      batch.indices.push(a, c, b, b, c, d);
    }
  }
}

function tree(batch: Batch, rng: Rng, site: PixelGroveTree, drawCrown?: PixelPlanting['crown'], mask?: number[]): void {
  const palette = crownColors(site.color);
  const yaw = random(rng) * TAU, x = Math.cos(yaw) * 0.16, z = Math.sin(yaw) * 0.16;
  for (let i = 0; i < 5; i++) {
    const angle = yaw + i * TAU / 5, reach = 0.42 + random(rng) * 0.26;
    batch.limb(Math.cos(angle) * reach, -0.06, Math.sin(angle) * reach, 0.08, 0, 0.36, 0, 0.17);
  }
  const forkY = 1.42;
  batch.limb(0, -0.08, 0, 0.31, -x * 0.5, 0.64, -z * 0.5, 0.19);
  batch.limb(-x * 0.5, 0.64, -z * 0.5, 0.19, x, forkY, z, 0.16);
  batch.limb(x, forkY, z, 0.16, 0, 2.86, 0, 0.075);
  if (drawCrown) {
    const first = batch.vertexCount;
    drawCrown(batch, rng, site, palette, x, forkY, z);
    mask?.push(first, batch.vertexCount);
    return;
  }
  crown(batch, rng, palette, 0, 2.88, 0, 0.93, 0.75);
  const forks = rng.range(5, 6);
  for (let i = 0; i < forks; i++) {
    const angle = yaw + (i + random(rng) * 0.33) * TAU / forks;
    const dx = Math.cos(angle), dz = Math.sin(angle), reach = 0.85 + random(rng) * 0.21;
    const elbow = 1.65 + random(rng) * 0.47, y = elbow + 0.76 + random(rng) * 0.26;
    batch.limb(x, forkY, z, 0.115, dx * 0.67, elbow, dz * 0.67, 0.083);
    batch.limb(dx * 0.67, elbow, dz * 0.67, 0.083, dx * reach, y, dz * reach, 0.037);
    crown(batch, rng, palette, dx * reach, y, dz * reach, 0.59 + random(rng) * 0.18, 0.47 + random(rng) * 0.15);
    if (rng.chance(64)) crown(batch, rng, palette, dx * 1.33 - dz * 0.23, y - 0.14, dz * 1.33 + dx * 0.23, 0.37, 0.3);
  }
  for (let i = 0; i < 4; i++) {
    const angle = yaw + (i + 0.36) * TAU / 4, reach = 0.53 + random(rng) * 0.28;
    crown(batch, rng, palette, Math.cos(angle) * reach, 3.2 + random(rng) * 0.33,
      Math.sin(angle) * reach, 0.64 + random(rng) * 0.16, 0.53);
  }
  crown(batch, rng, palette, x, 3.67, z, 0.79, 0.61);
}

function grassShape(): BufferGeometry {
  const batch = new Batch();
  for (let i = 0; i < 7; i++) {
    const dx = Math.cos(i * 2.4), dz = Math.sin(i * 2.4);
    const height = 0.26 - i * 0.019, reach = 0.035 + i * 0.024;
    const a = batch.vertex(dx * 0.03 - dz * 0.039, -0.018, dz * 0.03 + dx * 0.039, dx, 2, dz, blades[0]!, 0);
    batch.vertex(dx * 0.03 + dz * 0.039, -0.018, dz * 0.03 - dx * 0.039, dx, 2, dz, blades[0]!, 0);
    const mid = reach * 0.37;
    batch.vertex(dx * mid - dz * 0.031, height * 0.55, dz * mid + dx * 0.031, dx, 3, dz, blades[1]!, 0.21);
    batch.vertex(dx * mid + dz * 0.031, height * 0.55, dz * mid - dx * 0.031, dx, 3, dz, blades[1]!, 0.21);
    batch.vertex(dx * reach, height, dz * reach, dx, 4, dz, blades[2]!, height * 2.8);
    batch.indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3, a + 2, a + 4, a + 3);
  }
  return batch.geometry();
}

function flower(batch: Batch, x: number, y: number, z: number, tint: Color): void {
  const stem = meadow[0]!;
  for (let axis = 0; axis < 2; axis++) {
    const dx = (1 - axis) * 0.017, dz = axis * 0.017;
    const a = batch.vertex(-dx, -0.01, -dz, 0, 1, 0, stem, 0);
    batch.vertex(dx, -0.01, dz, 0, 1, 0, stem, 0);
    batch.vertex(x - dx, y, z - dz, 0, 1, 0, stem, 0.76);
    batch.vertex(x + dx, y, z + dz, 0, 1, 0, stem, 0.76);
    batch.indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const center = batch.vertex(x, y + 0.026, z, 0, 1, 0, pollen, 0.76);
  for (let i = 0; i < 10; i++) {
    const angle = i * TAU / 10, dx = Math.cos(angle), dz = Math.sin(angle);
    const radius = i % 2 ? 0.048 : 0.092;
    const b = batch.vertex(x + dx * radius, y + radius * 0.38, z + dz * radius, dx, 2, dz, tint, 0.76);
    batch.indices.push(center, i === 9 ? center + 1 : b + 1, b);
  }
}

const materials = new WeakMap<PixelPaint, ShaderMaterial>();
const taggedMaterials = new WeakMap<PixelPaint, ShaderMaterial>();

export interface PixelPlanting {
  readonly grass: ShaderMaterial;
  /** Merged tree material requiring the separate above-fork crownMask attribute. */
  readonly cutoutMaterial?: ShaderMaterial;
  readonly leafTag?: number;
  /** Replace branches and leaves above the fork in unscaled tree-local metres.
   * Palette runs shade to sun. With leafTag enabled, tag(first) marks a vertex range. */
  crown?(batch: Pick<Batch, 'vertex' | 'indices' | 'vertexCount' | 'limb' | 'tag'>, rng: Rng,
    site: PixelGroveTree, palette: readonly Color[], forkX: number, forkY: number, forkZ: number): void;
  root(x: number, z: number, color: Color, normal: Vector3): void;
}

function treeMaterial(paint: PixelPaint, tagged: boolean) {
  return paint({ vertexColors: true, wind: 0.12, grain: 0.23, ink: 0.16, doubleSided: true,
    surfaceTag: tagged ? 'attribute' : undefined });
}

export const PIXEL_CROWN_FOCUS_LIMIT = 4;

export interface PixelCrownFocus {
  /** Actor's ground anchor and optional posed weapon endpoint, both in world metres. */
  readonly foot: Vector3Like;
  readonly bladeTip?: Vector3Like;
}

export interface PixelCrownCutout {
  readonly planting: PixelPlanting;
  /** Replace all foci by value after posing the actors and before rendering. */
  setFocus(actors: readonly PixelCrownFocus[]): void;
  clear(): void;
  /** Only for early release after removing all tiles; world.dispose also owns the material. */
  dispose(): void;
}

/** Opt in per set of woodland tiles. Share this planting across replants, not across worlds. */
export function createPixelCrownCutout(world: PixelWorld, terrain: PixelTerrain): PixelCrownCutout {
  if (!world.woodland) throw new Error('Crown cutout requires woodland');
  const base = world.woodland.planting(terrain);
  const material = treeMaterial(world.paint, true);
  const planting: PixelPlanting = { ...base, cutoutMaterial: material };
  const feet = Array.from({ length: PIXEL_CROWN_FOCUS_LIMIT }, () => new Vector4());
  const tips = Array.from({ length: PIXEL_CROWN_FOCUS_LIMIT }, () => new Vector3());
  const count = { value: 0 };
  material.defines.CROWN_FOCUS_LIMIT = PIXEL_CROWN_FOCUS_LIMIT;
  Object.assign(material.uniforms, { focusFoot: { value: feet }, focusTip: { value: tips }, focusCount: count });
  let disposed = false;
  function clear() { count.value = 0; }
  material.addEventListener('dispose', () => { disposed = true; clear(); });
  function setFocus(actors: readonly PixelCrownFocus[]) {
    if (disposed) throw new Error('Crown cutout has been disposed');
    if (actors.length > PIXEL_CROWN_FOCUS_LIMIT) throw new RangeError('Too many crown foci');
    for (let i = 0; i < actors.length; i++) {
      const { foot, bladeTip } = actors[i]!;
      feet[i]!.set(foot.x, foot.y, foot.z, bladeTip ? 1 : 0);
      if (bladeTip) tips[i]!.copy(bladeTip);
    }
    count.value = actors.length;
  }
  // The world owns paint materials; early release is for permanently removed tiles.
  function dispose() { if (!disposed) material.dispose(); }
  return { planting, setFocus, clear, dispose };
}

/** One instanced grass draw and one merged tree/flower draw, with wind entirely on the GPU. */
export function createPixelGrove(options: PixelGroveOptions, paint: PixelPaint, planting?: PixelPlanting): Group {
  const group = new Group(), batch = new Batch(planting?.leafTag);
  const mask: number[] | undefined = planting?.cutoutMaterial ? [] : undefined;
  const { seed, trees, heightAt } = options;
  for (const site of trees) {
    const { x, z, scale = 1 } = site;
    const y = heightAt(x, z);
    if (y === undefined || scale <= 0) continue;
    batch.origin.set(x, y, z);
    batch.scale = scale;
    tree(batch, new Rng(mixSeed(seed, Math.round(x * 1000), Math.round(z * 1000))), site, planting?.crown, mask);
  }
  const tufts = samplePixelGrass(options);
  if (!tufts.length && !batch.indices.length) return group;
  // Plain and tagged trees can coexist; their vertex layouts are not interchangeable.
  const cache = planting?.leafTag ? taggedMaterials : materials;
  let material = planting?.cutoutMaterial ?? cache.get(paint);
  if (!material) {
    material = treeMaterial(paint, !!planting?.leafTag);
    cache.set(paint, material);
  }
  if (tufts.length) {
    const grass = new InstancedMesh(grassShape(), planting?.grass ?? material, tufts.length);
    const roots = planting && {
      slope: new InstancedBufferAttribute(new Int8Array(tufts.length * 4), 4, true),
      tint: new Color(), normal: new Vector3(), planting,
    };
    if (roots) grass.geometry.setAttribute('rootSlope', roots.slope);
    const matrix = new Matrix4(), scale = new Vector3();
    for (let i = 0; i < tufts.length; i++) {
      const { x, y, z, seed: tuftSeed } = tufts[i]!, rng = new Rng(tuftSeed);
      const size = 0.69 + random(rng) * 0.64;
      matrix.makeRotationY(random(rng) * TAU).scale(scale.setScalar(size)).setPosition(x, y, z);
      grass.setMatrixAt(i, matrix);
      // Patch centres, colour and flower species remain fixed across tile boundaries.
      const col = Math.floor(x / 1.6), row = Math.floor(z / 1.6);
      const patch = new Rng(mixSeed(seed, col, row, 1));
      const dx = x - col * 1.6 - 0.45 - random(patch) * 0.7;
      const dz = z - row * 1.6 - 0.45 - random(patch) * 0.7;
      const distance2 = dx * dx + dz * dz;
      const tone = (distance2 < 0.48 ? patch.int(3) : 1) + rng.int(2);
      if (roots) {
        const { tint, normal, slope } = roots;
        roots.planting.root(x, z, tint, normal);
        grass.setColorAt(i, tint);
        slope.setXYZW(i, normal.x, normal.y, normal.z, tone / 3);
      } else grass.setColorAt(i, meadow[tone]!);
      if (distance2 > 0.25 || !patch.chance(36)) continue;
      batch.origin.set(x, y, z);
      batch.scale = size;
      const tint = patch.pick(petals), angle = random(rng) * TAU;
      flower(batch, Math.cos(angle) * 0.065, 0.34, Math.sin(angle) * 0.065, tint);
      if (rng.chance(64)) flower(batch, -Math.cos(angle) * 0.13, 0.25, -Math.sin(angle) * 0.13, tint);
    }
    grass.castShadow = grass.receiveShadow = true;
    group.add(grass);
  }
  if (batch.indices.length) {
    const mesh = new Mesh(batch.geometry(), material);
    // Not a colour tag: include fork branches and custom-colour crowns without
    // changing their ramp. Trunks, roots, flowers and grass are never eligible.
    if (mask) {
      const values = new Uint8Array(batch.vertexCount);
      for (let i = 0; i < mask.length; i += 2) values.fill(1, mask[i], mask[i + 1]);
      mesh.geometry.setAttribute('crownMask', new BufferAttribute(values, 1));
    }
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
