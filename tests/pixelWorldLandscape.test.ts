import { Color, ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { createPixelShoreHeight, createPixelTerrain } from '@game-kit/plugin-pixel-world';

describe('landscape ground', () => {
  it('keeps both shores and an island at the chosen elevation and preserves distant hills', () => {
    const heights = createPixelShoreHeight((x,z) => 3+x+z, {
      level: 1, width: 1, depth: .5, distance: (x,z) => Math.abs(Math.hypot(x,z)-2)-1,
    });
    expect(heights(0,0)).toBe(3);
    expect(heights(0,1)).toBe(1);
    expect(heights(-3,0)).toBe(1);
    expect(heights(2,0)).toBe(.5);
    expect(heights(0,2.5)).toBeGreaterThan(.5);
    expect(heights(0,2.5)).toBeLessThan(1);
    expect(heights(3.5,0)).toBeGreaterThan(1);
    expect(heights(4,1)).toBe(8);
    expect(() => createPixelShoreHeight(heights, { level: 0, depth: 1, width: 0, distance: heights })).toThrow(RangeError);
  });

  it('samples offset grids in world metres and reapplies the ground mask after sculpting', () => {
    const terrain = createPixelTerrain({ columns: 3, rows: 2, cellSize: .5, originX: -1, originZ: 2,
      heights: (x,z) => (x+z)*.5, topColor: () => 0xff0000, tint: { grass: 0x0000ff, mask: x => -x },
    }, () => new ShaderMaterial());
    const check = () => {
      const geometry = terrain.mesh.geometry;
      const xyz = geometry.getAttribute('position'), colors = geometry.getAttribute('color');
      const c = new Color();
      for (let i = 0; i < xyz.count; i++) {
        c.fromBufferAttribute(colors,i);
        if (xyz.getX(i) === 0) expect(c.getHex()).toBe(0xff0000);
        else if (xyz.getX(i) === -1) expect(c.b).toBeGreaterThan(.5);
        else expect(c.b).toBeLessThan(.5);
      }
    };
    expect(terrain.heightAt(-.5,2.5)).toBe(1);
    check();
    terrain.setHeight(1,1,.95);
    terrain.rebuild();
    expect(terrain.heightAt(-.5,2.5)).toBeCloseTo(.95);
    check();
  });
});
