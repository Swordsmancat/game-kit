import { describe, expect, it } from 'vitest';
import { samplePixelGrass } from '@game-kit/plugin-pixel-world/pure';
import { createPixelGrove, type PixelPlanting } from '@game-kit/plugin-pixel-world';
import { Mesh, ShaderMaterial } from 'three';

const bounds = { minX: -3, maxX: 2, minZ: -2, maxZ: 3 };
const field = { seed: 17, bounds, density: 4, heightAt: (x: number, z: number) => x + z };

function treeGeometry(heightAt: (x: number, z: number) => number | undefined, color?: number, crown?: PixelPlanting['crown']) {
  const grove = createPixelGrove({ ...field, density: 0, heightAt, trees: [{x: 1, z: -1, scale: 2, color}] },
    () => new ShaderMaterial(), crown && { crown, grass: new ShaderMaterial(), root() {} });
  const tree = grove.children[0] as Mesh;
  return tree.geometry;
}

describe('pixel grove trees', () => {
  it('keeps the silhouette, wind and branching when only the foliage colour changes', () => {
    const green = treeGeometry(() => 0), red = treeGeometry(() => 0, 0xcf4025);
    for (const key of ['position', 'normal', 'sway']) {
      expect(red.getAttribute(key).array).toEqual(green.getAttribute(key).array);
    }
    expect(red.getIndex()!.array).toEqual(green.getIndex()!.array);
    expect(red.getAttribute('color').array).not.toEqual(green.getAttribute('color').array);
  });

  it('plants scaled roots into a slope and keeps them off a neighbouring cliff or hole', () => {
    const slope = (x: number) => 3 - .4 * (x - 1);
    const xyz = treeGeometry(slope).getAttribute('position');
    let downhill = false;
    for (let i = 0; i < xyz.count; i++) {
      const x = xyz.getX(i);
      if (x > 1.9 && xyz.getY(i) < slope(x)) downhill = true;
    }
    expect(downhill).toBe(true);
    for (const lower of [undefined, -4]) {
      const cliff = treeGeometry(x => x > 1.9 ? lower : 3);
      cliff.computeBoundingBox();
      expect(cliff.boundingBox!.min.y).toBeGreaterThan(2.5);
      const p = cliff.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 3) expect(p.getX(i)).toBeLessThan(2);
    }
  });

  it('gives a horizontal custom limb a visible thickness from the side', () => {
    const g = treeGeometry(() => 0, undefined, batch => batch.limb(0, 2, 0, .15, 2, 2, 0, .08));
    const p = g.getAttribute('position');
    const tip: number[] = [];
    for (let i = 0; i < p.count; i++) if (p.getX(i) > 4.5) tip.push(p.getY(i));
    expect(Math.max(...tip) - Math.min(...tip)).toBeGreaterThan(.2);
  });
});

describe('pixel grove ground cover', () => {
  it('rebuilds adjacent tiles across a fractional cut without moving, losing or duplicating tufts', () => {
    const patch = { ...field, density: 2.8 };
    const whole = samplePixelGrass(patch);
    const cut = whole[Math.floor(whole.length / 2)]!.x;
    const left = samplePixelGrass({ ...patch, bounds: { ...bounds, maxX: cut } });
    const right = samplePixelGrass({ ...patch, bounds: { ...bounds, minX: cut } });
    expect(left).toEqual(whole.filter(({ x }) => x < cut));
    expect(right).toEqual(whole.filter(({ x }) => x >= cut));
  });

  it('preserves remaining plants and their variation when a path or terrain hole opens', () => {
    const all = samplePixelGrass(field);
    expect(all).toHaveLength(100);
    const edited = samplePixelGrass({
      ...field,
      mask: x => Math.abs(x) < 0.5 ? 0 : 1,
      heightAt: (x, z) => z < 0 ? undefined : field.heightAt(x, z),
    });
    expect(edited).toEqual(all.filter(({ x, z }) => Math.abs(x) >= 0.5 && z >= 0));
    expect(samplePixelGrass({ ...field, density: 0 })).toEqual([]);
  });
});
