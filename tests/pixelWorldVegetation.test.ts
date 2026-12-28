import { describe, expect, it } from 'vitest';
import { samplePixelGrass } from '@game-kit/plugin-pixel-world/pure';

const bounds = { minX: -3, maxX: 2, minZ: -2, maxZ: 3 };
const field = { seed: 17, bounds, density: 4, heightAt: (x: number, z: number) => x + z };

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
