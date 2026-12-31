import { mixSeed, Rng } from '@game-kit/core';
import {
  BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, Vector3,
  type ShaderMaterial,
} from 'three';
import { bindLeafFocus, createPixelFocus, type PixelCrownFocus, type PixelFocus } from './focus';
import { bindFoliage } from './foliage';
import { woodPath } from './timber';
import { woodlandCrown } from './woodlandCrown';
import type { PixelPaint } from './material';
import type { PixelTerrain } from './terrainMesh';
import type { PixelWorld } from './world';
import { samplePixelGrass, type PixelGroveOptions, type PixelGroveTree } from './vegetationSeed';

const TAU = 2 * Math.PI;
const random = (rng: Rng) => rng.nextU32() / 0x100000000;
const colors = (...hex: number[]) => hex.map(value => new Color(value));
const summer = colors(0x193943, 0x246052, 0x468d53, 0x86b64b, 0xbcd760);
const meadow = colors(0x75b162, 0x88bd59, 0x93bf53, 0xb6cb60);
const blades = colors(0x68a5a9, 0xc5eecc, 0xffffff);
const petals = colors(0xfff5c9, 0xff973c, 0xc1a4ff);
const pollen = new Color(0xffce49);

function crownColors(color?: number): Color[] {
  if (color === undefined) return summer;
  const mid = new Color(color);
  const shade = new Color(0x382640), sun = new Color(0xffdf68);
  return [mid.clone().lerp(shade, .87), mid.clone().lerp(shade, .53), mid,
    mid.clone().lerp(sun, .19), mid.clone().lerp(sun, .53)];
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
    woodPath(this, [[x, y, z, radius], [tx, ty, tz, tip]], 6, .16);
  }

  geometry(treeEnd?: number): BufferGeometry {
    const mesh = new BufferGeometry();
    mesh.setIndex(this.indices);
    mesh.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    mesh.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    mesh.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    mesh.setAttribute('sway', new Float32BufferAttribute(this.sway, 1));
    if (treeEnd !== undefined) {
      const parts = new Int8Array(this.vertexCount);
      for (let i = 0; i < treeEnd; i++) parts[i] = this.sway[i]! > 0 ? 1 : -1;
      mesh.setAttribute('plantPart', new BufferAttribute(parts, 1));
    }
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

function tree(batch: Batch, rng: Rng, site: PixelGroveTree, heightAt: PixelGroveOptions['heightAt'],
  drawCrown = woodlandCrown, mask?: number[]): void {
  const yaw = random(rng) * TAU, x = Math.cos(yaw) * .16, z = Math.sin(yaw) * .16;
  const { origin, scale } = batch;
  // Sample away from the centre in world metres, then return to tree-local space.
  function ground(dx: number, dz: number) {
    const y = heightAt(origin.x + dx * scale, origin.z + dz * scale);
    return y === undefined ? undefined : (y - origin.y) / scale;
  }
  for (let i = 0; i < 5; i++) {
    const angle = yaw + i * TAU / 5, reach = .49 + random(rng) * .36;
    const dx = Math.cos(angle), dz = Math.sin(angle), side = i % 2 ? .1 : -.08;
    const tx = dx * reach, tz = dz * reach;
    const end = ground(tx, tz);
    if (end === undefined || Math.abs(end) > reach * .78) continue;
    const mx = .57 * tx - dz * side, mz = .57 * tz + dx * side;
    const mid = ground(mx, mz);
    if (mid === undefined || Math.abs(mid) > reach * .45 || Math.abs(end - mid) > reach * .42) continue;
    woodPath(batch, [[0, .48 + .07 * (i % 3), 0, .15], [dx * .24, .24 + mid * .4, dz * .24, .14],
      [mx, mid + .09, mz, .088], [tx, end - .08, tz, .036]], 6, -.32);
  }
  const forkY = 1.42;
  woodPath(batch, [[0, -.11, 0, .34], [-x * .62, .46, -z * .62, .235],
    [-x * .37 + z * .45, .84, -z * .37 - x * .45, .199], [x, forkY, z, .168],
    [x * .72 - z * .62, 2.08, z * .72 + x * .62, .125], [0, 2.86, 0, .075]], 9, .31);
  // Two buttresses twist up opposite faces, merging below the first branches.
  for (let side = -1; side <= 1; side += 2) {
    woodPath(batch, [[side * z * 2, -.09, -side * x * 2, .135],
      [side * z * 1.35 - .6 * x, .35, -side * x * 1.35 - .6 * z, .102],
      [side * (z + .32 * x) - .37 * x, .87, side * (-x + .32 * z) - .37 * z, .059],
      [x, forkY, z, .04]], 5, -.18);
  }
  const first = batch.vertexCount;
  drawCrown(batch, rng, site, crownColors(site.color), x, forkY, z);
  mask?.push(first, batch.vertexCount);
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
  const material = paint({ vertexColors: true, wind: 0.12, grain: 0.23, ink: 0.16, doubleSided: true,
    surfaceTag: tagged ? 'attribute' : undefined });
  bindFoliage(material);
  return material;
}

export { createPixelFocus, PIXEL_CROWN_FOCUS_LIMIT, type PixelCrownFocus, type PixelFocus } from './focus';

export interface PixelCrownCutout extends PixelFocus {
  readonly planting: PixelPlanting;
  /** Only for early release after removing all tiles; world.dispose also owns the material. */
  dispose(): void;
}

/** Opt in per set of woodland tiles. Share this planting across replants, not across worlds. */
export function createPixelCrownCutout(world: PixelWorld, terrain: PixelTerrain): PixelCrownCutout {
  if (!world.woodland) throw new Error('Crown cutout requires woodland');
  const base = world.woodland.planting(terrain);
  const material = treeMaterial(world.paint, true);
  const planting: PixelPlanting = { ...base, cutoutMaterial: material };
  const focus = createPixelFocus();
  bindLeafFocus(material, focus);
  let disposed = false;
  material.addEventListener('dispose', () => { disposed = true; focus.clear(); });
  function setFocus(actors: readonly PixelCrownFocus[]) {
    if (disposed) throw new Error('Crown cutout has been disposed');
    focus.setFocus(actors);
  }
  function dispose() { if (!disposed) material.dispose(); }
  return { ...focus, planting, setFocus, dispose };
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
    tree(batch, new Rng(mixSeed(seed, Math.round(x * 1000), Math.round(z * 1000))), site, heightAt, planting?.crown, mask);
  }
  const treeEnd = batch.vertexCount;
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
    const mesh = new Mesh(batch.geometry(mask ? undefined : treeEnd), material);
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
