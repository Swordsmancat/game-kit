import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createPoseTrack } from '@game-kit/plugin-pixel-world/pure';
import { createBladeTrail } from '@game-kit/plugin-pixel-world';
import { pixelPainter } from '../packages/plugin-pixel-world/src/material';

const paint = pixelPainter({ value: 0 }, { value: 1 }, { value: false }, new Set());

describe('authored pose timing', () => {
  it('steps from the end of a hold and honors off-grid cuts and the final drawing', () => {
    const clip = createPoseTrack([
      { at: 0, pose: 'windup', hold: 0.15 },
      { at: 0.55, pose: 'cut', interpolation: 'step' },
      { at: 0.61, pose: 'recover' },
    ], { fps: 10 });
    const frame = clip.sample(0.24);
    expect(frame.alpha).toBe(0);
    clip.sample(0.25, frame);
    expect(frame.alpha).toBeCloseTo(0.25);
    expect(clip.sample(0.55).from).toBe('cut');
    expect(clip.sample(0.609).alpha).toBe(0);
    expect(clip.sample(0.61)).toMatchObject({ from: 'recover', to: 'recover', alpha: 0 });
    expect(clip.sample(8).from).toBe('recover');
    expect(clip.sample(-1).from).toBe('windup');
  });

  it('loops through the last hold and seeks across decimal boundaries in both directions', () => {
    const clip = createPoseTrack([{ at: 0, pose: 1 }, { at: 0.2, pose: 2, hold: 0.8 }], { loop: true });
    expect(clip.sample(1.2).from).toBe(2);
    expect(clip.sample(-0.1).from).toBe(2);
    expect(clip.sample(-1).from).toBe(1);
    expect(clip.sample(2.1).alpha).toBeCloseTo(0.5);
    expect(() => createPoseTrack([{ at: 0, pose: 1 }], { loop: true })).toThrow(RangeError);
    expect(() => createPoseTrack([{ at: 0, pose: 1, hold: 0.3 }, { at: 0.2, pose: 2 }])).toThrow(RangeError);
  });
});

describe('blade sweeps', () => {
  it('follows a rotating hand around a pivot while translating out of the swing plane', () => {
    const trail = createBladeTrail(paint, { lifetime: 1, subdivisions: 4 });
    const base = new Vector3(1, 0, 0);
    const tip = new Vector3(2, 0, 0);
    trail.add(0, base, tip);
    trail.add(0.1, base.set(0, 1, 1), tip.set(0, 1, 2));
    trail.update(0.1);
    const positions = trail.mesh.geometry.getAttribute('position');
    // A straight chord would only reach x + z = 2.
    let peak = 0;
    let height = 0;
    for (let i = 0; i < positions.count; i++) {
      const distance = positions.getX(i) + positions.getZ(i);
      if (distance > peak) {
        peak = distance;
        height = positions.getY(i);
      }
    }
    expect(peak).toBeCloseTo(2 * Math.SQRT2);
    expect(height).toBeCloseTo(0.5);
  });

  it('does not connect separate swings after pauses, rewind, expiry or interruption', () => {
    const trail = createBladeTrail(paint, { lifetime: 0.25, capacity: 2 });
    const base = new Vector3();
    const x = new Vector3(1, 0, 0);
    const z = new Vector3(0, 0, 1);
    trail.add(0, base, x);
    trail.add(0, base, z);
    trail.update(0);
    expect(trail.mesh.visible).toBe(false);
    trail.add(0.125, base, x);
    trail.update(0.125);
    expect(trail.mesh.visible).toBe(true);
    trail.update(0.375);
    expect(trail.mesh.visible).toBe(false);
    trail.add(1, base, x);
    trail.add(1.125, base, z);
    trail.update(1.125);
    trail.add(1.0625, base, x);
    trail.update(1.0625);
    expect(trail.mesh.visible).toBe(false);
    trail.clear();
    trail.add(1.125, base, z);
    trail.update(1.125);
    expect(trail.mesh.visible).toBe(false);
  });
});
