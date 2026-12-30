import { ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { createPixelMasonry, woodlandTag, type PixelMasonryPath } from '@game-kit/plugin-pixel-world';

const material = new ShaderMaterial({ vertexColors: true });
const road: PixelMasonryPath = {
  points: [[0, 0], [5, 0]], heightAt: (x, z) => .25 * x - .125 * z,
  width: .8, spacing: 1, lift: .06, thickness: .25, seed: 73, chips: 0,
};

function pave(options: Partial<PixelMasonryPath> = {}) {
  const batch = createPixelMasonry();
  batch.path({ ...road, ...options });
  return batch.mesh(material).geometry;
}

describe('pixel masonry', () => {
  it('cuts and rotates the same corners as a hand-laid flag, keeping the submerged course untagged', () => {
    const batch = createPixelMasonry(), byHand = createPixelMasonry();
    batch.block({ x: 1, z: 2, y: .8, width: 2, depth: 1, angle: Math.PI / 2, thickness: .25, variant: 1, color: 0xff0000 });
    byHand.flag([[1.5, 1.09], [1.5, 2.536], [1.31672, 3], [.64, 3], [.51, 2.76], [.5, 1.42], [.732, 1], [1.34, 1]], .8, 0xff0000, .25);
    const actual = batch.mesh(material).geometry, expected = byHand.mesh(material).geometry;
    for (const key of ['position', 'normal', 'color', 'surfaceTag']) {
      expect(actual.getAttribute(key).array).toEqual(expected.getAttribute(key).array);
    }
    const p = actual.getAttribute('position'), tag = actual.getAttribute('surfaceTag');
    expect(p.getY(0)).toBeCloseTo(.55);
    expect(p.getY(1)).toBeCloseTo(.758);
    expect(p.getY(p.count - 1)).toBeCloseTo(.8);
    expect(tag.array.slice(0, 48)).toEqual(new Uint8Array(48));
    expect(tag.array.slice(48)).toEqual(new Uint8Array(66).fill(woodlandTag.stone));
    expect(actual.getAttribute('normal').getY(p.count - 1)).toBe(1);
    expect([...actual.getAttribute('color').array.slice(-3)]).toEqual([1, 0, 0]);
  });

  it('preserves sloping inlays, winding and separate edge tags in submission order', () => {
    const batch = createPixelMasonry();
    const rim = [[0, 0], [1, 0], [1, 1]] as const;
    batch.plate(rim, (x, z) => x + 2 * z, .5, 0xffffff, woodlandTag.brass, 0x000000);
    batch.face(rim, () => 4, 0xffffff, woodlandTag.stone);
    const geo = batch.mesh(material).geometry, p = geo.getAttribute('position'), tag = geo.getAttribute('surfaceTag');
    expect([...p.array.slice(0, 9)]).toEqual([0, 0, 0, 1, 3, 1, 1, 1, 0]);
    expect(p.getY(3)).toBe(-.5);
    expect([...tag.array.slice(0, 3)]).toEqual(Array(3).fill(woodlandTag.brass));
    expect(tag.array.slice(3, -3)).toEqual(new Uint8Array(18));
    expect([...tag.array.slice(-3)]).toEqual(Array(3).fill(woodlandTag.stone));
    expect(p.getY(p.count - 1)).toBe(4);
  });

  it('carries seeded joints around bends without restarting at duplicate or collinear points', () => {
    const bend = { points: [[0, 0], [2.25, 0], [2.25, 3]] as const, width: 1.6, chips: 1 };
    const original = pave(bend);
    const split = pave({ ...bend, points: [[0, 0], [0, 0], [.75, 0], [2.25, 0], [2.25, 0], [2.25, .5], [2.25, 3]] });
    for (const key of ['position', 'color', 'surfaceTag', 'normal']) {
      expect(split.getAttribute(key).array).toEqual(original.getAttribute(key).array);
    }
    const p = original.getAttribute('position'), paved = pave({ ...bend, chips: 0 }).getAttribute('position');
    expect(p.array.slice(0, paved.array.length)).toEqual(paved.array);
    expect(paved.getZ(paved.count - 1)).toBeGreaterThan(1.5);
    const verge = p.array.slice(paved.array.length);
    expect(verge.some((v, i) => i % 3 === 2 && v < -.8)).toBe(true);
    expect(verge.some((v, i) => i % 3 === 0 && v < 1.45)).toBe(true);
    expect(pave({ ...bend, seed: 74 }).getAttribute('position').array).not.toEqual(p.array);
  });

  it('samples both sides of a slope and removes whole stones at holes without reseeding downstream', () => {
    const complete = pave(), cut = pave({ heightAt: (x, z) => x < 1.6 ? undefined : road.heightAt(x, z) });
    const p = cut.getAttribute('position');
    expect(p.count).toBeGreaterThan(0);
    for (const key of ['position', 'color', 'surfaceTag', 'normal']) {
      const rest = cut.getAttribute(key).array;
      expect(rest).toEqual(complete.getAttribute(key).array.slice(-rest.length));
    }
    const offsets = new Set<number>();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      expect(x).toBeGreaterThanOrEqual(1.6);
      offsets.add(Math.round((p.getY(i) - road.heightAt(x, z)!) * 1000));
    }
    expect(offsets).toEqual(new Set([-190, 18, 60]));
    const clipped = pave({ points: [[0, 0], [1, 0]], heightAt: x => x > .75 ? undefined : 0 });
    expect(clipped.getAttribute('position').count).toBe(0);
  });

  it('honours dry palette overrides and rejects unusable spacing without emitting degenerate roads', () => {
    const dry = pave({ wet: false, palette: [0x00ff00] });
    expect(dry.getAttribute('surfaceTag').array.every(tag => tag === 0)).toBe(true);
    expect([...dry.getAttribute('color').array.slice(-3)]).toEqual([0, 1, 0]);
    expect(pave({ points: [[2, 3], [2, 3]] }).getAttribute('position').count).toBe(0);
    expect(() => pave({ spacing: 0 })).toThrow(RangeError);
    expect(() => pave({ width: Infinity })).toThrow(RangeError);
  });
});
