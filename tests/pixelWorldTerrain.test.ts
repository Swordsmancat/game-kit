import { describe, expect, it } from 'vitest';
import { buildPixelTerrain } from '@game-kit/plugin-pixel-world/pure';

const cell = { columns: 2, rows: 2, cellSize: 1 };

describe('pixel terrain', () => {
  it('samples a non-planar ramp on the rendered diagonal, including the last row and column', () => {
    const { heightAt } = buildPixelTerrain({
      ...cell, cellSize: 2, originX: -1, originZ: -2, heights: [0, 0, 0, 1], rampThreshold: 1,
    });
    expect(heightAt(0, -1)).toBe(0);
    expect(heightAt(0.5, -0.5)).toBe(0.5);
    expect(heightAt(1, -0.5)).toBe(0.75);
    expect(heightAt(1, 0)).toBe(1);
    expect(heightAt(1.000000001, 0)).toBeUndefined();
    expect(heightAt(-1, -2.01)).toBeUndefined();
  });

  it('includes decimal world bounds even when Float32 rounds them inwards', () => {
    const { heightAt } = buildPixelTerrain({ ...cell, originX: 0.1, originZ: 0.1, cellSize: 0.6, heights: [2, 1, 1, 0] });
    expect(heightAt(0.1, 0.1)).toBe(2);
    expect(heightAt(0.7, 0.7)).toBe(0);
  });

  it('keeps a sharp diagonal lip and faces its wall towards the lower terrace', () => {
    const { positions: p, topVertexCount, heightAt } = buildPixelTerrain({ ...cell, heights: [2, 0, 0, 0] });
    expect(heightAt(0.25, 0.25)).toBe(2);
    expect(heightAt(0.25, 0.250000001)).toBe(0);
    expect(heightAt(0, 0.49)).toBe(2);
    expect(p.length).toBeGreaterThan(topVertexCount * 3);
    for (let i = topVertexCount * 3; i < p.length; i += 9) {
      const dy = p[i + 4]! - p[i + 1]!, dz = p[i + 5]! - p[i + 2]!;
      const nx = dy * (p[i + 8]! - p[i + 2]!) - dz * (p[i + 7]! - p[i + 1]!);
      expect(nx).toBeGreaterThan(0);
    }
  });

  it('leaves a low passage between opposite peaks in both saddle orientations', () => {
    for (const heights of [[2, -1, -1, 2], [-1, 2, 2, -1]]) {
      const { heightAt } = buildPixelTerrain({ ...cell, heights });
      expect(heightAt(0.5, 0.5)).toBe(-1);
      expect(heightAt(0.3, 0.5)).toBe(-1);
      expect(heightAt(0.1, 0.1)).toBe(heights[0]);
      expect(heightAt(0.9, 0.1)).toBe(heights[1]);
    }
  });

  it('covers each marching case and multi-height join with upward triangles sampled on their planes', () => {
    const binary = Array.from({ length: 16 }, (_, mask) => [1, 2, 4, 8].map(bit => Number(Boolean(mask & bit))));
    for (const heights of [...binary, [0, 0.5, 0.125, 0.25], [0, 1, 0.25, 2], [0, 1, 2, 3]]) {
      const { positions: p, topVertexCount, heightAt } = buildPixelTerrain({ ...cell, heights });
      let doubleArea = 0;
      for (let i = 0; i < topVertexCount * 3; i += 9) {
        const area = (p[i + 5]! - p[i + 2]!) * (p[i + 6]! - p[i]!) - (p[i + 3]! - p[i]!) * (p[i + 8]! - p[i + 2]!);
        expect(area).toBeGreaterThan(0);
        doubleArea += area;
        const mean = (j: number) => (p[j]! + p[j + 3]! + p[j + 6]!) / 3;
        expect(heightAt(mean(i), mean(i + 2))).toBeCloseTo(mean(i + 1), 10);
      }
      expect(doubleArea).toBe(2);
    }
  });

  it('matches shared cuts, rock strata and sloped edges between independent chunks', () => {
    const left = buildPixelTerrain({ ...cell, rows: 3, originX: -1, heights: [-2, 0, 1, 2, 1.8, 2.25] });
    const right = buildPixelTerrain({ ...cell, rows: 3, heights: [0, 0, 2, 0, 2.25, 0.25] });
    const seam = (p: Float32Array) => {
      const vertices = new Set<string>();
      for (let i = 0; i < p.length; i += 3) {
        if (p[i] === 0) vertices.add(`${p[i + 1]},${p[i + 2]}`);
      }
      return vertices;
    };
    expect(seam(left.positions)).toEqual(seam(right.positions));
    for (const surface of [left, right]) {
      expect(surface.heightAt(0, 0.49)).toBe(0);
      expect(surface.heightAt(0, 0.5)).toBe(2);
      expect(surface.heightAt(0, 1.25)).toBe(2.0625);
    }
  });
});
