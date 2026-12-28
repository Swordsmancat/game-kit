import { mixSeed, Rng } from '@game-kit/core';

export interface PixelGroveTree {
  readonly x: number;
  readonly z: number;
  /** A unit tree is about 4.3 m tall with a 3.5 m crown. */
  readonly scale?: number;
  /** sRGB foliage midtone, e.g. 0xe19436 for amber or 0xc74936 for red. */
  readonly color?: number;
}

export interface PixelGroveOptions {
  readonly seed: number;
  /** Explicit planting sites, independent of the grass bounds and mask. */
  readonly trees: readonly PixelGroveTree[];
  /** Half-open grass bounds in world metres. */
  readonly bounds: { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number };
  /** Grass clumps per square metre before masking. */
  readonly density: number;
  /** Undefined excludes both trees and ground cover at that site. */
  readonly heightAt: (x: number, z: number) => number | undefined;
  /** Ground cover probability, from 0 (clear path) to 1 (full density). */
  readonly mask?: (x: number, z: number) => number;
}

export interface PixelGrassTuft {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly seed: number;
}

/** World-anchored jittered cells keep neighbouring tiles and local edits independent. */
export function samplePixelGrass(options: Omit<PixelGroveOptions, 'trees'>): PixelGrassTuft[] {
  const { bounds: { minX, maxX, minZ, maxZ }, density, seed, heightAt, mask } = options;
  const tufts: PixelGrassTuft[] = [];
  if (density <= 0 || minX >= maxX || minZ >= maxZ) return tufts;
  const frequency = Math.sqrt(density);
  const left = Math.floor(minX * frequency), right = Math.ceil(maxX * frequency);
  const near = Math.floor(minZ * frequency), far = Math.ceil(maxZ * frequency);
  if (![left, right, near, far].every(Number.isSafeInteger)) throw new RangeError('Invalid grass grid extent');
  for (let row = near; row < far; row++) {
    for (let col = left; col < right; col++) {
      const rng = new Rng(mixSeed(seed, col, row));
      const x = (col + rng.nextU32() / 0x100000000) / frequency;
      const z = (row + rng.nextU32() / 0x100000000) / frequency;
      if (x < minX || x >= maxX || z < minZ || z >= maxZ) continue;
      const roll = rng.nextU32() / 0x100000000;
      if (mask && roll >= mask(x, z)) continue;
      const y = heightAt(x, z);
      if (y !== undefined) tufts.push({ x, y, z, seed: rng.nextU32() });
    }
  }
  return tufts;
}
